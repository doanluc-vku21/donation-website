// Optional donor phone number entered on the donation form.
//
// The number is stored as the donor typed it, reduced to digits with a leading
// "+" when they gave an international prefix ("+" or "00"). A country code is
// never guessed: Meta CAPI only hashes numbers that already carry one (see
// lib/meta/server.ts), and local numbers are still kept for the donor record.
export const DONOR_PHONE_MAX_LENGTH = 32;

export function normalizeDonorPhone(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value || value.length > DONOR_PHONE_MAX_LENGTH) return "";
  // Digits plus the separators people commonly type.
  if (!/^\+?[\d\s().-]+$/.test(value)) return "";
  const plus = value.startsWith("+");
  const doubleZero = !plus && value.startsWith("00");
  const international = plus || doubleZero;
  let digits = value.replace(/\D/g, "");
  if (doubleZero) digits = digits.slice(2);
  if (digits.length < 7 || digits.length > 15) return "";
  return international ? `+${digits}` : digits;
}

export function isValidOptionalDonorPhone(raw: string | null | undefined): boolean {
  return !(raw ?? "").trim() || normalizeDonorPhone(raw) !== "";
}
