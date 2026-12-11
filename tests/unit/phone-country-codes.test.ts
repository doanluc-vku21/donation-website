import { describe, expect, it } from "vitest";
import { normalizeDonorPhone } from "@/lib/donor-phone";
import { buildInternationalPhone, isPhoneCountry, phoneCountryFlag } from "@/lib/phone-country-codes";

describe("phone country codes", () => {
  it.each([
    ["BD", "01712-345678", "+8801712345678"],
    ["US", "202 555 0123", "+12025550123"],
    ["GB", "07700 900123", "+447700900123"],
    ["IT", "06 1234 5678", "+390612345678"],
  ])("adds the %s calling code and drops the local trunk zero: %s", (country, local, expected) => {
    expect(normalizeDonorPhone(buildInternationalPhone(country, local))).toBe(expected);
  });

  it("keeps a number that already has its own country code", () => {
    expect(buildInternationalPhone("BD", "+44 7700 900123")).toBe("+44 7700 900123");
    expect(buildInternationalPhone("BD", "0044 7700 900123")).toBe("0044 7700 900123");
  });

  it("leaves an empty phone empty", () => {
    expect(buildInternationalPhone("BD", "   ")).toBe("");
  });

  it("recognizes supported countries and draws their flag", () => {
    expect(isPhoneCountry("BD")).toBe(true);
    expect(isPhoneCountry("XX")).toBe(false);
    expect(isPhoneCountry(null)).toBe(false);
    expect(phoneCountryFlag("BD")).toBe("🇧🇩");
  });
});
