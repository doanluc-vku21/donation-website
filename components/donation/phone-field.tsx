"use client";

import { useMemo } from "react";
import type { Locale } from "@/lib/i18n";
import { DONOR_PHONE_MAX_LENGTH } from "@/lib/donor-phone";
import { PHONE_COUNTRY_CODES, phoneCountryFlag } from "@/lib/phone-country-codes";

type PhoneFieldProps = {
  label: string;
  countryLabel: string;
  placeholder: string;
  locale: Locale;
  country: string;
  onCountryChange: (country: string) => void;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

function countryNames(locale: Locale) {
  try {
    const names = new Intl.DisplayNames([locale, "en"], { type: "region" });
    return (code: string) => names.of(code) ?? code;
  } catch {
    return (code: string) => code;
  }
}

// Optional phone number with a country-code picker. The country starts from
// the visitor's location (see /api/geo); the donor can change it at any time.
export function PhoneField({
  label, countryLabel, placeholder, locale, country, onCountryChange, value, onChange, disabled = false,
}: PhoneFieldProps) {
  const options = useMemo(() => {
    const nameOf = countryNames(locale);
    return Object.keys(PHONE_COUNTRY_CODES)
      .map((code) => ({ code, name: nameOf(code), dial: PHONE_COUNTRY_CODES[code] }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);
  const dial = PHONE_COUNTRY_CODES[country];

  return (
    <div className="block min-w-0">
      <span className="block truncate text-[12px] font-medium text-[#252525]">{label}</span>
      <span
        dir="ltr"
        className="
          mt-1.5 flex h-[44px] w-full items-stretch overflow-hidden rounded-[11px] border border-[#d4d9d4]
          bg-white transition focus-within:border-[#1f6a47] focus-within:ring-1 focus-within:ring-[#1f6a47]
        "
      >
        <span className="relative flex shrink-0 items-center gap-1 border-r border-[#e3e7e3] bg-[#f6f8f5] pl-3 pr-2 text-[14px]">
          <span aria-hidden="true">{phoneCountryFlag(country)}</span>
          <span aria-hidden="true" className="text-[#252525]">{dial ? `+${dial}` : "+"}</span>
          <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 text-[#778079]">
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <select
            aria-label={countryLabel}
            name="phone_country"
            value={country}
            disabled={disabled}
            onChange={(event) => onCountryChange(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          >
            {options.map((option) => (
              <option key={option.code} value={option.code}>
                {`${phoneCountryFlag(option.code)} ${option.name} +${option.dial}`}
              </option>
            ))}
          </select>
        </span>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          aria-label={label}
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          maxLength={DONOR_PHONE_MAX_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 bg-white px-3 text-[14px] outline-none disabled:bg-[#f1f2f1] disabled:opacity-70"
        />
      </span>
    </div>
  );
}
