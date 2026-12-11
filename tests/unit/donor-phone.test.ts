import { describe, expect, it } from "vitest";
import { isValidOptionalDonorPhone, normalizeDonorPhone } from "@/lib/donor-phone";

describe("donor phone numbers", () => {
  it.each([
    ["+1 (202) 555-0123", "+12025550123"],
    ["  +44 7700 900123 ", "+447700900123"],
    ["0044 7700 900123", "+447700900123"],
    ["+880 1712-345678", "+8801712345678"],
  ])("keeps an international number with its country code: %s", (raw, expected) => {
    expect(normalizeDonorPhone(raw)).toBe(expected);
  });

  it("keeps a local number without guessing a country code", () => {
    expect(normalizeDonorPhone("01712 345678")).toBe("01712345678");
  });

  it.each(["", "   ", "abc", "+1 555", "12345", "+1234567890123456", "call me", "+44 7700 900123 ext 5"])(
    "rejects empty or invalid input: %j",
    (raw) => {
      expect(normalizeDonorPhone(raw)).toBe("");
    },
  );

  it("treats an empty phone as valid because the field is optional", () => {
    expect(isValidOptionalDonorPhone("")).toBe(true);
    expect(isValidOptionalDonorPhone("  ")).toBe(true);
    expect(isValidOptionalDonorPhone(undefined)).toBe(true);
    expect(isValidOptionalDonorPhone("+1 202 555 0123")).toBe(true);
    expect(isValidOptionalDonorPhone("not a number")).toBe(false);
  });
});
