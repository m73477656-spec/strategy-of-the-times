const MASK_64 = (1n << 64n) - 1n;
const FNV_PRIME = 0x100000001b3n;
const FNV_OFFSET_A = 0xcbf29ce484222325n;
const FNV_OFFSET_B = 0x84222325cbf29ce4n;

function compareStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function encodeCanonical(value: unknown, ancestors: Set<object>): string {
  if (value === null) return "null;";
  if (value === undefined) return "undefined;";

  switch (typeof value) {
    case "string":
      return `string:${value.length}:${value};`;
    case "boolean":
      return value ? "boolean:1;" : "boolean:0;";
    case "bigint":
      return `bigint:${value.toString()};`;
    case "number": {
      if (!Number.isFinite(value)) {
        throw new TypeError("World state hash does not support non-finite numbers.");
      }
      const normalized = Object.is(value, -0) ? "0" : value.toString();
      return `number:${normalized};`;
    }
    case "function":
    case "symbol":
      throw new TypeError(`World state hash does not support values of type ${typeof value}.`);
    case "object":
      break;
    default:
      throw new TypeError("World state contains an unsupported value.");
  }

  const objectValue = value as object;
  if (ancestors.has(objectValue)) {
    throw new TypeError("World state hash cannot serialize cyclic references.");
  }

  ancestors.add(objectValue);
  try {
    if (Array.isArray(value)) {
      return `array:${value.length}:[${value
        .map((item) => encodeCanonical(item, ancestors))
        .join("")}]`;
    }

    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) {
        throw new TypeError("World state contains an invalid date.");
      }
      return `date:${value.toISOString()};`;
    }

    if (value instanceof Map) {
      const entries = Array.from(value.entries()).map(([key, entryValue]) => ({
        key: encodeCanonical(key, ancestors),
        value: encodeCanonical(entryValue, ancestors)
      }));
      entries.sort((left, right) => compareStrings(left.key, right.key));
      return `map:${entries.length}:{${entries
        .map((entry) => `${entry.key}${entry.value}`)
        .join("")}}`;
    }

    if (value instanceof Set) {
      const entries = Array.from(value, (entry) =>
        encodeCanonical(entry, ancestors)
      ).sort(compareStrings);
      return `set:${entries.length}:{${entries.join("")}}`;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("World state hash only supports plain objects, arrays, maps, sets and dates.");
    }

    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort(compareStrings);
    return `object:${keys.length}:{${keys
      .map((key) => `${encodeCanonical(key, ancestors)}${encodeCanonical(record[key], ancestors)}`)
      .join("")}}`;
  } finally {
    ancestors.delete(objectValue);
  }
}

function fnv1a64(text: string, initial: bigint): bigint {
  let hash = initial;

  // Hash UTF-16 code units explicitly. This is stable in every JS runtime and
  // avoids locale-dependent ordering or platform-specific encodings.
  for (let index = 0; index < text.length; index += 1) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = (hash * FNV_PRIME) & MASK_64;
  }

  return hash;
}

/**
 * Stable, non-cryptographic state fingerprint for deterministic replay checks.
 * The v1 format uses two independent FNV-1a 64-bit lanes over canonical data.
 * It is not suitable for signatures, save-file authentication or anti-cheat.
 */
export function hashWorldState(state: unknown): string {
  const canonical = encodeCanonical(state, new Set<object>());
  const first = fnv1a64(canonical, FNV_OFFSET_A);
  const second = fnv1a64(canonical, FNV_OFFSET_B);

  return `state-v1-${first.toString(16).padStart(16, "0")}${second
    .toString(16)
    .padStart(16, "0")}`;
}
