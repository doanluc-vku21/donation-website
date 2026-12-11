import { NextResponse } from "next/server";
import { isPhoneCountry } from "@/lib/phone-country-codes";

// The visitor's country from Vercel's edge, used only to preselect the phone
// country code. Nothing is stored and no personal data is returned.
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const country = request.headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  return NextResponse.json(
    { country: isPhoneCountry(country) ? country : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
