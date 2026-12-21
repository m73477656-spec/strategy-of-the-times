import { describe, expect, it } from "vitest";

import {
  createRng,
  deserializeRngState,
  forkRng,
  nextUint64,
  serializeRngState
} from "../../../../src/simulation/core/rng";

describe("deterministic RNG streams", () => {
  it("produces the same sequence from the same seed", () => {
    let first = createRng(2025n);
    let second = createRng(2025n);

    for (let index = 0; index < 128; index += 1) {
      const [firstValue, nextFirst] = nextUint64(first);
      const [secondValue, nextSecond] = nextUint64(second);

      expect(firstValue).toBe(secondValue);

      first = nextFirst;
      second = nextSecond;
    }
  });

  it("matches the versioned xoshiro256** golden sequence", () => {
    let state = createRng(2025n);
    const expected = [
      0xc9fcbf65c046112fn,
      0x7b7b3399e150a198n,
      0x68f6f146f11e19c1n
    ];

    for (const value of expected) {
      const [actual, nextState] = nextUint64(state);
      expect(actual).toBe(value);
      state = nextState;
    }
  });

  it("keeps forked streams independent and does not mutate the root", () => {
    const root = createRng(77n);
    const economy = forkRng(root, "economy");
    const combat = forkRng(root, "combat");

    const [economyValue, economyNext] = nextUint64(economy);
    const [combatValue] = nextUint64(combat);
    const [combatAgain] = nextUint64(forkRng(root, "combat"));

    expect(economyValue).toBeTypeOf("bigint");
    expect(economyNext).not.toEqual(economy);
    expect(combatValue).toBe(combatAgain);
    expect(economy).toEqual(forkRng(root, "economy"));
    expect(root).toEqual(createRng(77n));
  });

  it("preserves the next value through JSON-safe state serialization", () => {
    const initial = createRng(-9_876_543_210n);
    const [, advanced] = nextUint64(initial);
    const serialized = serializeRngState(advanced);
    const restored = deserializeRngState(
      JSON.parse(JSON.stringify(serialized)) as unknown
    );

    expect(nextUint64(restored)[0]).toBe(nextUint64(advanced)[0]);
  });

  it("rejects empty stream keys and malformed serialized states", () => {
    const root = createRng(1n);

    expect(() => forkRng(root, "")).toThrow(TypeError);
    expect(() => deserializeRngState({ algorithm: "unknown", words: [] })).toThrow(
      TypeError
    );
  });
});
