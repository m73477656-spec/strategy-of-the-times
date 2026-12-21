import type { RngStreamState } from "../domain/world-state";

export const RNG_ALGORITHM = "xoshiro256**" as const;
export const RNG_SEED_EXPANSION = "splitmix64-v1" as const;
export const RNG_FORK_ALGORITHM = "fnv1a64-stream-v1" as const;

const MASK_64 = (1n << 64n) - 1n;
const ZERO = 0n;
const ONE = 1n;

const SPLITMIX_INCREMENT = 0x9e3779b97f4a7c15n;
const SPLITMIX_MULTIPLIER_1 = 0xbf58476d1ce4e5b9n;
const SPLITMIX_MULTIPLIER_2 = 0x94d049bb133111ebn;

const FNV_OFFSET_BASIS = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;

export type RngState = RngStreamState;

export interface SerializedRngState {
  readonly algorithm: typeof RNG_ALGORITHM;
  readonly seedExpansion: typeof RNG_SEED_EXPANSION;
  readonly forkAlgorithm: typeof RNG_FORK_ALGORITHM;
  readonly words: readonly [string, string, string, string];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function freezeState(
  words: readonly [bigint, bigint, bigint, bigint]
): RngState {
  return Object.freeze({
    algorithm: RNG_ALGORITHM,
    seedExpansion: RNG_SEED_EXPANSION,
    forkAlgorithm: RNG_FORK_ALGORITHM,
    words: Object.freeze([...words]) as unknown as readonly [
      bigint,
      bigint,
      bigint,
      bigint
    ]
  });
}

function assertValidState(value: unknown): asserts value is RngState {
  if (!isRecord(value)) {
    throw new TypeError("RNG state must be an object.");
  }

  if (
    value.algorithm !== RNG_ALGORITHM ||
    value.seedExpansion !== RNG_SEED_EXPANSION ||
    value.forkAlgorithm !== RNG_FORK_ALGORITHM
  ) {
    throw new TypeError("RNG state uses an unsupported algorithm version.");
  }

  if (!Array.isArray(value.words) || value.words.length !== 4) {
    throw new TypeError("RNG state must contain exactly four 64-bit words.");
  }

  let hasNonZeroWord = false;

  for (const word of value.words) {
    if (
      typeof word !== "bigint" ||
      word < ZERO ||
      word > MASK_64
    ) {
      throw new TypeError("RNG state words must be unsigned 64-bit bigints.");
    }

    hasNonZeroWord ||= word !== ZERO;
  }

  if (!hasNonZeroWord) {
    throw new TypeError("The all-zero xoshiro256** state is invalid.");
  }
}

function rotateLeft(value: bigint, shift: bigint): bigint {
  return ((value << shift) | (value >> (64n - shift))) & MASK_64;
}

function splitMix64Next(seed: bigint): readonly [bigint, bigint] {
  const nextSeed = (seed + SPLITMIX_INCREMENT) & MASK_64;
  let value = nextSeed;

  value = ((value ^ (value >> 30n)) * SPLITMIX_MULTIPLIER_1) & MASK_64;
  value = ((value ^ (value >> 27n)) * SPLITMIX_MULTIPLIER_2) & MASK_64;
  value = (value ^ (value >> 31n)) & MASK_64;

  return [value, nextSeed];
}

/**
 * Creates an immutable xoshiro256** state from any signed bigint seed.
 * Seed expansion is versioned as SplitMix64 v1; changing it changes replays.
 */
export function createRng(seed: bigint): RngState {
  if (typeof seed !== "bigint") {
    throw new TypeError("RNG seed must be a bigint.");
  }

  let expandedSeed = BigInt.asUintN(64, seed);
  const words: bigint[] = [];

  for (let index = 0; index < 4; index += 1) {
    const [word, nextSeed] = splitMix64Next(expandedSeed);
    words.push(word);
    expandedSeed = nextSeed;
  }

  if (words.every((word) => word === ZERO)) {
    words[0] = ONE;
  }

  return freezeState(words as [bigint, bigint, bigint, bigint]);
}

/**
 * Advances xoshiro256** without mutating its input and returns [value, state].
 * Every state word and output is an unsigned 64-bit bigint.
 */
export function nextUint64(state: RngState): readonly [bigint, RngState] {
  assertValidState(state);

  const [s0, s1, s2, s3] = state.words;

  const result = (rotateLeft((s1 * 5n) & MASK_64, 7n) * 9n) & MASK_64;
  const temporary = (s1 << 17n) & MASK_64;

  const nextS2 = s2 ^ s0;
  const nextS3 = s3 ^ s1;
  const nextS1 = s1 ^ nextS2;
  const nextS0 = s0 ^ nextS3;
  const nextS2Final = nextS2 ^ temporary;
  const nextS3Final = rotateLeft(nextS3, 45n);

  const nextState = freezeState([
    nextS0 & MASK_64,
    nextS1 & MASK_64,
    nextS2Final & MASK_64,
    nextS3Final
  ]);

  return [result, nextState];
}

/**
 * Derives a deterministic, non-advancing child stream from a parent state.
 *
 * FNV-1a 64 is used as a stable stream-key mixer, not as a cryptographic hash.
 * Parent words are fed bytewise (least-significant byte first); Unicode stream
 * keys are fed as 32-bit code points. The resulting 64-bit value is expanded
 * with the versioned SplitMix64 seed expander.
 */
export function forkRng(root: RngState, streamKey: string): RngState {
  assertValidState(root);

  if (
    typeof streamKey !== "string" ||
    streamKey.length === 0 ||
    streamKey.length > 256
  ) {
    throw new TypeError("RNG stream key must contain 1–256 UTF-16 code units.");
  }

  let hash = FNV_OFFSET_BASIS;

  const addByte = (byte: bigint): void => {
    hash = ((hash ^ byte) * FNV_PRIME) & MASK_64;
  };

  for (const word of root.words) {
    for (let byteIndex = 0; byteIndex < 8; byteIndex += 1) {
      addByte((word >> BigInt(byteIndex * 8)) & 0xffn);
    }
  }

  for (const character of streamKey) {
    const codePoint = character.codePointAt(0);

    if (codePoint === undefined) {
      throw new TypeError("RNG stream key contains an invalid code point.");
    }

    const value = BigInt(codePoint);

    for (let byteIndex = 0; byteIndex < 4; byteIndex += 1) {
      addByte((value >> BigInt(byteIndex * 8)) & 0xffn);
    }
  }

  const keyLength = BigInt(streamKey.length);

  for (let byteIndex = 0; byteIndex < 4; byteIndex += 1) {
    addByte((keyLength >> BigInt(byteIndex * 8)) & 0xffn);
  }

  return createRng(hash);
}

/** Serializes all RNG algorithm versions and words without lossy JSON numbers. */
export function serializeRngState(state: RngState): SerializedRngState {
  assertValidState(state);

  const words = state.words.map((word) =>
    word.toString(16).padStart(16, "0")
  ) as [string, string, string, string];

  return Object.freeze({
    algorithm: RNG_ALGORITHM,
    seedExpansion: RNG_SEED_EXPANSION,
    forkAlgorithm: RNG_FORK_ALGORITHM,
    words: Object.freeze(words)
  });
}

/** Restores a validated state from an untrusted JSON-parsed value. */
export function deserializeRngState(value: unknown): RngState {
  if (!isRecord(value)) {
    throw new TypeError("Serialized RNG state must be an object.");
  }

  if (
    value.algorithm !== RNG_ALGORITHM ||
    value.seedExpansion !== RNG_SEED_EXPANSION ||
    value.forkAlgorithm !== RNG_FORK_ALGORITHM
  ) {
    throw new TypeError("Serialized RNG state uses an unsupported algorithm version.");
  }

  if (
    !Array.isArray(value.words) ||
    value.words.length !== 4 ||
    !value.words.every(
      (word) => typeof word === "string" && /^[0-9a-f]{16}$/i.test(word)
    )
  ) {
    throw new TypeError("Serialized RNG words must be four 16-digit hex strings.");
  }

  const words = value.words.map((word) => BigInt(`0x${word as string}`)) as [
    bigint,
    bigint,
    bigint,
    bigint
  ];

  const state = freezeState(words);
  assertValidState(state);

  return state;
}
