import { describe, expect, it } from "vitest";

import {
  toCampaignId,
  toCountryId,
  toProvinceId
} from "../../../../src/simulation/domain/ids";

describe("branded domain IDs", () => {
  it("accepts canonical campaign, country and province identifiers", () => {
    expect(toCampaignId("campaign-2025")).toBe("campaign-2025");
    expect(toCountryId("DEU")).toBe("DEU");
    expect(toProvinceId("DEU-001")).toBe("DEU-001");
  });

  it("rejects empty or whitespace-padded identifiers", () => {
    expect(() => toCampaignId("")).toThrow(TypeError);
    expect(() => toCountryId(" DEU")).toThrow(TypeError);
    expect(() => toProvinceId("DEU-001 ")).toThrow(TypeError);
  });

  it("rejects path separators and identifiers longer than 128 characters", () => {
    expect(() => toProvinceId("DEU/001")).toThrow(TypeError);
    expect(() => toCountryId("C".repeat(129))).toThrow(TypeError);
  });
});
