import { describe, expect, it } from "vitest";

import {
  FIXED_MAX_RAW,
  Fixed,
  FixedPointOverflowError
} from "../../../../src/simulation/math/fixed-point";

describe("Fixed", () => {
  it("adds and multiplies ratios without floating-point drift", () => {
    const tenth = Fixed.fromRatio(1n, 10n);
    let sum = Fixed.zero();

    for (let index = 0; index < 10; index += 1) {
      sum = sum.add(tenth);
    }

    const product = Fixed.fromRatio(5n, 4n).multiply(
      Fixed.fromRatio(4n, 5n)
    );

    expect(sum.toRaw()).toBe(Fixed.SCALE);
    expect(product.toRaw()).toBe(Fixed.SCALE);
  });

  it("rejects signed 64-bit overflow instead of wrapping", () => {
    const maximum = Fixed.fromRaw(FIXED_MAX_RAW);
    const oneRawUnit = Fixed.fromRaw(1n);

    expect(() => maximum.add(oneRawUnit)).toThrow(FixedPointOverflowError);
  });

  it("rounds exact half values away from zero", () => {
    expect(Fixed.fromRatio(1n, 20_000n).toRaw()).toBe(1n);
    expect(Fixed.fromRatio(-1n, 20_000n).toRaw()).toBe(-1n);
  });

  it("rejects division by zero", () => {
    expect(() => Fixed.fromInteger(1n).divide(Fixed.zero())).toThrow(
      RangeError
    );
  });

  it("rejects a zero denominator when constructing a ratio", () => {
    expect(() => Fixed.fromRatio(1n, 0n)).toThrow(RangeError);
  });

  it("accepts both signed 64-bit boundaries", () => {
    expect(Fixed.fromRaw(FIXED_MAX_RAW).toRaw()).toBe(FIXED_MAX_RAW);
  });
});
