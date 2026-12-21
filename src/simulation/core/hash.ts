const MASK_64 = (1n << 64n) - 1n;
const FNV_OFFSET_BASIS = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isMapLike(value: object): value is ReadonlyMap<unknown, unknown> {
  const candidate = value as Partial<ReadonlyMap<unknown, unknown>>;

  return (
    typeof candidate.get === "function" &&
    typeof candidate.has === "function" &&
    typeof candidate.entries === "function" &&
    typeof candidate.size === "number"
  );
}

function isSetLike(value: object): value is ReadonlySet<unknown> {
  const candidate = value as Partial<ReadonlySet<unknown>>;

  return (
    typeof candidate.has === "function" &&
    typeof candidate.values === "function" &&
    typeof candidate.size === "number" &&
    typeof candidate.add !== "function"
  );
}

function stableSerialize(value: unknown, ancestors: WeakSet<object>): string {
  if (value === null) {
    return "null";
  }

  switch (typeof value) {
    case "undefined":
      return "undefined";
    case "boolean":
      return value ? "boolean:true" : "boolean:false";
    case "string":
      return `string:${JSON.stringify(value)}`;
    case "bigint":
      return `bigint:${value.toString()}`;
    case "number":
      if (!Number.isFinite(value)) {
        throw new TypeError("World state hash does not accept non-finite numbers.");
      }
      return Object.is(value, -0) ? "number:0" : `number:${value.toString()}`;
    case "symbol":
    case "function":
      throw new TypeError(`World state hash does not support ${typeof value} values.`);
    case "object":
      break;
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }

  const objectValue = value as object;
  if (ancestors.has(objectValue)) {
    throw new TypeError("World state hash does not accept cyclic values.");
  }

  ancestors.add(objectValue);

  let serialized: string;

  if (Array.isArray(value)) {
    serialized = `array:[${value
      .map((item) => stableSerialize(item, ancestors))
      .join(",")}]`;
  } else if (isMapLike(objectValue)) {
    const entries = [...objectValue.entries()].map(([key, entryValue]) => ({
      key: stableSerialize(key, ancestors),
      value: stableSerialize(entryValue, ancestors)
    }));

    entries.sort((left, right) => compareAscii(left.key, right.key));

    serialized = `map:{${entries
      .map((entry) => `${entry.key}=>${entry.value}`)
      .join(",")}}`;
  } else if (isSetLike(objectValue)) {
    const values = [...objectValue.values()]
      .map((entry) => stableSerialize(entry, ancestors))
      .sort(compareAscii);

    serialized = `set:{${values.join(",")}}`;
  } else {
    if (objectValue instanceof Date) {
      throw new TypeError("Date objects are not allowed in authoritative world state.");
    }

    if (Object.getOwnPropertySymbols(objectValue).length > 0) {
      throw new TypeError("World state hash does not support symbol-keyed properties.");
    }

    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort(compareAscii);

    serialized = `object:{${keys
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(record[key], ancestors)}`
      )
      .join(",")}}`;
  }

  ancestors.delete(objectValue);
  return serialized;
}

function addUtf8(hash: bigint, value: string): bigint {
  let result = hash;

  const addByte = (byte: bigint): void => {
    result = ((result ^ byte) * FNV_PRIME) & MASK_64;
  };

  for (const character of value) {
    const codePoint = character.codePointAt(0);

    if (codePoint === undefined) {
      throw new TypeError("Cannot encode invalid Unicode in world state hash.");
    }

    if (codePoint <= 0x7f) {
      addByte(BigInt(codePoint));
    } else if (codePoint <= 0x7ff) {
      addByte(BigInt(0xc0 | (codePoint >> 6)));
      addByte(BigInt(0x80 | (codePoint & 0x3f)));
    } else if (codePoint <= 0xffff) {
      addByte(BigInt(0xe0 | (codePoint >> 12)));
      addByte(BigInt(0x80 | ((codePoint >> 6) & 0x3f)));
      addByte(BigInt(0x80 | (codePoint & 0x3f)));
    } else {
      addByte(BigInt(0xf0 | (codePoint >> 18)));
      addByte(BigInt(0x80 | ((codePoint >> 12) & 0x3f)));
      addByte(BigInt(0x80 | ((codePoint >> 6) & 0x3f)));
      addByte(BigInt(0x80 | (codePoint & 0x3f)));
    }
  }

  return result;
}

/** Deterministic integrity fingerprint, not a cryptographic digest. */
export function hashWorldState(state: unknown): string {
  const canonical = stableSerialize(state, new WeakSet<object>());
  const digest = addUtf8(FNV_OFFSET_BASIS, canonical);

  return `fnv1a64-canonical-v1:${digest.toString(16).padStart(16, "0")}`;
}
