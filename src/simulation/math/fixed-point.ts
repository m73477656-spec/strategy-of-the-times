export const FIXED_SCALE = 10_000n;
export const FIXED_MAX_RAW = (1n << 63n) - 1n;
export const FIXED_MIN_RAW = -(1n << 63n);

export class FixedPointOverflowError extends RangeError {
  constructor(value: bigint) {
    super(`Fixed-point value is outside the signed 64-bit range: ${value}`);
    this.name = "FixedPointOverflowError";
  }
}

function assertRawRange(value: bigint): bigint {
  if (value < FIXED_MIN_RAW || value > FIXED_MAX_RAW) {
    throw new FixedPointOverflowError(value);
  }

  return value;
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/**
 * Integer division rounded to nearest, with exact half values away from zero.
 * The denominator may be negative; zero is always rejected.
 */
function divideRoundedAwayFromZero(
  numerator: bigint,
  denominator: bigint
): bigint {
  if (denominator === 0n) {
    throw new RangeError("Fixed-point division by zero.");
  }

  const negative = (numerator < 0n) !== (denominator < 0n);
  const absoluteNumerator = absolute(numerator);
  const absoluteDenominator = absolute(denominator);

  const quotient = absoluteNumerator / absoluteDenominator;
  const remainder = absoluteNumerator % absoluteDenominator;
  const rounded =
    remainder * 2n >= absoluteDenominator ? quotient + 1n : quotient;

  return negative ? -rounded : rounded;
}

/**
 * Signed 64-bit fixed-point number.
 *
 * One unit is represented by 10,000 raw integer units. Arithmetic is performed
 * with bigint and checked after scaling. Multiplication and division round
 * exact half values away from zero.
 */
export class Fixed {
  static readonly SCALE = FIXED_SCALE;

  private constructor(private readonly rawValue: bigint) {}

  static zero(): Fixed {
    return new Fixed(0n);
  }

  static one(): Fixed {
    return Fixed.fromInteger(1n);
  }

  static fromRaw(rawValue: bigint): Fixed {
    if (typeof rawValue !== "bigint") {
      throw new TypeError("Fixed-point raw values must be bigint.");
    }

    return new Fixed(assertRawRange(rawValue));
  }

  static fromInteger(value: bigint): Fixed {
    if (typeof value !== "bigint") {
      throw new TypeError("Fixed-point integer inputs must be bigint.");
    }

    return Fixed.fromRaw(value * FIXED_SCALE);
  }

  static fromRatio(numerator: bigint, denominator: bigint): Fixed {
    if (typeof numerator !== "bigint" || typeof denominator !== "bigint") {
      throw new TypeError("Fixed-point ratio inputs must be bigint.");
    }

    if (denominator === 0n) {
      throw new RangeError("Cannot construct a fixed-point value from a zero denominator.");
    }

    const rawValue = divideRoundedAwayFromZero(
      numerator * FIXED_SCALE,
      denominator
    );

    return Fixed.fromRaw(rawValue);
  }

  toRaw(): bigint {
    return this.rawValue;
  }

  add(other: Fixed): Fixed {
    return Fixed.fromRaw(this.rawValue + other.rawValue);
  }

  subtract(other: Fixed): Fixed {
    return Fixed.fromRaw(this.rawValue - other.rawValue);
  }

  negate(): Fixed {
    return Fixed.fromRaw(-this.rawValue);
  }

  absolute(): Fixed {
    return this.rawValue < 0n ? this.negate() : this;
  }

  multiply(other: Fixed): Fixed {
    const rawValue = divideRoundedAwayFromZero(
      this.rawValue * other.rawValue,
      FIXED_SCALE
    );

    return Fixed.fromRaw(rawValue);
  }

  divide(other: Fixed): Fixed {
    if (other.rawValue === 0n) {
      throw new RangeError("Fixed-point division by zero.");
    }

    const rawValue = divideRoundedAwayFromZero(
      this.rawValue * FIXED_SCALE,
      other.rawValue
    );

    return Fixed.fromRaw(rawValue);
  }

  compare(other: Fixed): -1 | 0 | 1 {
    if (this.rawValue < other.rawValue) {
      return -1;
    }

    if (this.rawValue > other.rawValue) {
      return 1;
    }

    return 0;
  }

  equals(other: Fixed): boolean {
    return this.rawValue === other.rawValue;
  }
}
