import { hiddenPaymentMethodReuseAgreement } from "@/lib/monthly-authorization";
import { getDonationPageMinimumUsdCents, isStandardUpsellDonationPage } from "@/lib/donation-page-policy";
import { convertUsdMinimumToWholeCurrencyMinor as pageMinimumMinor } from "@/lib/money";
import {
  NextResponse,
} from "next/server";
import { captureMetaCheckoutRequest } from "@/lib/meta/server";
import { normalizeDonorPhone } from "@/lib/donor-phone";
import { isMonthlyOnlyDonationPage } from "@/lib/donation-page-policy";

import {
  stripe,
} from "@/lib/stripe/server";

import {
  isLocale,
  type Locale,
} from "@/lib/i18n";

import {

  getCurrencyMinorUnitFactor,

  isChargeableCurrency,

  isCurrency,

  type Currency,

} from "@/lib/currency";

import { getDonationAmounts } from "@/lib/stripe/donation-amount";

import {
  getUsdToCurrencyRate,
} from "@/lib/exchange-rate";

type DonationFrequency =
  | "one_time"
  | "monthly";

type ExpressCheckoutBody = {
  campaignId:
    string;

  campaignSlug:
    string;

  campaignPath?:
    string;

  donationAttemptId?:
    string | null;

  amountCents:
    number;

  currency:
    Currency;

  coverFee:
    boolean;

  frequency:
    DonationFrequency;

  locale:
    Locale;

  displayPublicly:
    boolean;

  donor?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
  };
};

type StripeSupportedLocale =
  | "en"
  | "fr"
  | "de"
  | "es";

function getCampaignPublicPath(
  campaignSlug:
    string,
) {
  switch (
    campaignSlug
  ) {
    case "give-a-child-a-brighter-tomorrow":
      return "/gaza-food";

    case "akram-shake":
      return "/akram-shake";

    default:
      return `/${campaignSlug}`;
  }
}

const productTranslations:
  Record<
    StripeSupportedLocale,
    {
      oneTimeName:
        string;

      monthlyName:
        string;

      oneTimeDescription:
        string;

      monthlyDescription:
        string;

      oneTimeDescriptionWithFee:
        string;

      monthlyDescriptionWithFee:
        string;
    }
  > = {
  en: {
    oneTimeName:
      "One-time donation",

    monthlyName:
      "Monthly donation",

    oneTimeDescription:
      "One-time campaign donation",

    monthlyDescription:
      "Monthly campaign donation",

    oneTimeDescriptionWithFee:
      "One-time donation including transaction cost contribution",

    monthlyDescriptionWithFee:
      "Monthly donation including transaction cost contribution",
  },

  fr: {
    oneTimeName:
      "Don unique",

    monthlyName:
      "Don mensuel",

    oneTimeDescription:
      "Don unique à la campagne",

    monthlyDescription:
      "Don mensuel à la campagne",

    oneTimeDescriptionWithFee:
      "Don unique incluant une contribution aux frais de transaction",

    monthlyDescriptionWithFee:
      "Don mensuel incluant une contribution aux frais de transaction",
  },

  de: {
    oneTimeName:
      "Einmalige Spende",

    monthlyName:
      "Monatliche Spende",

    oneTimeDescription:
      "Einmalige Kampagnenspende",

    monthlyDescription:
      "Monatliche Kampagnenspende",

    oneTimeDescriptionWithFee:
      "Einmalige Spende einschließlich eines Beitrags zu den Transaktionskosten",

    monthlyDescriptionWithFee:
      "Monatliche Spende einschließlich eines Beitrags zu den Transaktionskosten",
  },

  es: {
    oneTimeName:
      "Donación única",

    monthlyName:
      "Donación mensual",

    oneTimeDescription:
      "Donación única a la campaña",

    monthlyDescription:
      "Donación mensual a la campaña",

    oneTimeDescriptionWithFee:
      "Donación única que incluye una contribución a los gastos de transacción",

    monthlyDescriptionWithFee:
      "Donación mensual que incluye una contribución a los gastos de transacción",
  },
};

export async function POST(
  request:
    Request,
) {
  try {
    const body =
      (await request.json()) as ExpressCheckoutBody;

    const {
      campaignId,
      campaignSlug,
      campaignPath:
        requestedCampaignPath,
      donationAttemptId,
      amountCents,
      currency,
      coverFee,
      frequency,
      locale,
      displayPublicly,
    } = body;

    if (!campaignId) {
      return NextResponse.json(
        {
          error:
            "Campaign is required.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      !campaignSlug ||
      !/^[a-z0-9-]+$/.test(
        campaignSlug,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid campaign slug.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      !isCurrency(
        currency,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid currency.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      !isChargeableCurrency(
        currency,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "This currency isn't available for card payments. Please choose another currency.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      frequency !==
        "one_time" &&
      frequency !==
        "monthly"
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid donation frequency.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      !Number.isInteger(
        amountCents,
      ) ||
      amountCents <
        getCurrencyMinorUnitFactor(
          currency,
        )
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid donation amount.",
        },
        {
          status: 400,
        },
      );
    }

    const siteLocale:
      Locale =
      isLocale(
        locale,
      )
        ? locale
        : "en";

    const stripeLocale:
      StripeSupportedLocale =
      siteLocale ===
      "ar"
        ? "en"
        : siteLocale;

    const siteCurrency:
      Currency =
      currency;

    const exchangeRate =
      await getUsdToCurrencyRate(
        siteCurrency,
      );

    /*
     * Snap the donation and its fee to the smallest chargeable unit
     * before the Session is created: three-decimal currencies must
     * end in 0 and ISK/UGX must end in 00, otherwise Stripe rejects
     * the amount after the donor has already entered a card.
     */
    const { donationAmountCents, feeAmountCents, totalAmountCents,
      normalizedDonationUsdCents, normalizedFeeUsdCents,
      normalizedTotalUsdCents } = getDonationAmounts(
      amountCents,
      coverFee,
      exchangeRate,
      siteCurrency,
    );

    if (
      normalizedDonationUsdCents <=
      0
    ) {
      return NextResponse.json(
        {
          error:
            "Unable to normalize donation amount.",
        },
        {
          status: 400,
        },
      );
    }

    const defaultCampaignPath =
      getCampaignPublicPath(
        campaignSlug,
      );

    /*
     * child-health-1 is only a second public entry URL.
     * It still belongs to the same "child-health" campaign.
     *
     * Keep campaign_slug = "child-health" so Supabase stats,
     * recent donations, recurring payments, and webhooks all
     * remain attached to the original campaign.
     *
     * Only preserve the alternate public URL in campaign_path
     * so Thank You -> Donate Again returns to the page where
     * the donor actually started.
     *
     * Do not accept arbitrary paths from the browser.
     */
    const campaignPath =
      campaignSlug ===
          "child-health" &&
        requestedCampaignPath ===
          "/child-health-1"
        ? "/child-health-1"
        : campaignSlug ===
              "akram-shake" &&
            (requestedCampaignPath === "/akram-shake-1" ||
              requestedCampaignPath === "/akram-shake-2" ||
              requestedCampaignPath === "/akram-shake-3")
          ? requestedCampaignPath
          : campaignSlug ===
                "help-mango-seller" &&
              requestedCampaignPath ===
                "/help-mango-seller-1"
            ? "/help-mango-seller-1"
            : campaignSlug ===
                  "give-a-child-a-brighter-tomorrow" &&
                requestedCampaignPath ===
                  "/help-gaza"
              ? "/help-gaza"
              : defaultCampaignPath;

    if (isMonthlyOnlyDonationPage(campaignPath) && frequency !== "monthly") {
      return NextResponse.json(
        { error: "This page accepts monthly donations only." },
        { status: 400 },
      );
    }

    const minimumUsdCents = getDonationPageMinimumUsdCents(campaignPath, frequency);
    if (isStandardUpsellDonationPage(campaignPath) && donationAmountCents < pageMinimumMinor(minimumUsdCents, exchangeRate, siteCurrency)) {
      return NextResponse.json({ error: `Minimum donation is $${minimumUsdCents / 100} or its equivalent in the selected currency.` }, { status: 400 });
    }

    const siteUrl =
      process.env
        .NEXT_PUBLIC_SITE_URL ??
      "http://localhost:3000";

    const stripeText =
      productTranslations[
        stripeLocale
      ];

    const productName =
      frequency ===
      "monthly"
        ? stripeText
            .monthlyName
        : stripeText
            .oneTimeName;

    const productDescription =
      coverFee
        ? frequency ===
          "monthly"
          ? stripeText
              .monthlyDescriptionWithFee
          : stripeText
              .oneTimeDescriptionWithFee
        : frequency ===
          "monthly"
          ? stripeText
              .monthlyDescription
          : stripeText
              .oneTimeDescription;

    /*
     * Express Checkout does not require donor name/email
     * before creating the Session.
     *
     * Wallets provide customer details during checkout.
     * The webhook already falls back to session.customer_details.
     */
    const metadata = {
      ...captureMetaCheckoutRequest(request),
      checkout_source:
        "express_amount_step",

      campaign_id:
        campaignId,

      campaign_slug:
        campaignSlug,

      campaign_path:
        campaignPath,

      donation_attempt_id:
        donationAttemptId ??
        "",

      locale:
        siteLocale,

      charged_currency:
        siteCurrency,

      charged_donation_amount_cents:
        String(
          donationAmountCents,
        ),

      charged_fee_amount_cents:
        String(
          feeAmountCents,
        ),

      charged_total_amount_cents:
        String(
          totalAmountCents,
        ),

      normalized_donation_usd_cents:
        String(
          normalizedDonationUsdCents,
        ),

      normalized_fee_usd_cents:
        String(
          normalizedFeeUsdCents,
        ),

      normalized_total_usd_cents:
        String(
          normalizedTotalUsdCents,
        ),

      usd_exchange_rate:
        String(
          exchangeRate,
        ),

      frequency,

      donor_first_name:
        body.donor?.firstName?.trim() ??
        "",

      donor_last_name:
        body.donor?.lastName?.trim() ??
        "",

      donor_email:
        (() => {
          const email = body.donor?.email?.trim().toLowerCase() ?? "";
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
        })(),

      ...(normalizeDonorPhone(body.donor?.phone)
        ? { donor_phone: normalizeDonorPhone(body.donor?.phone) }
        : {}),

      display_name:
        (() => {
          const first = body.donor?.firstName?.trim() ?? "";
          const last = body.donor?.lastName?.trim() ?? "";
          if (!first) return "";
          return !displayPublicly ? "Anonymous" : last ? `${first} ${last.charAt(0)}.` : first;
        })(),

      is_anonymous:
        displayPublicly
          ? "false"
          : "true",
    };

    const session =
      await stripe.checkout.sessions.create(
        {
          ui_mode:
            "elements",

          mode:
            frequency ===
            "monthly"
              ? "subscription"
              : "payment",

          locale:
            stripeLocale,

          /*
           * customer_creation is valid/useful for payment mode.
           * Subscription Checkout creates a Customer as part
           * of the subscription flow, so don't send it there.
           */
          ...(frequency ===
          "one_time"
            ? {
                customer_creation:
                  "always" as const,
              }
            : {}),

          line_items: [
            {
              quantity:
                1,

              price_data: {
                currency:
                  siteCurrency.toLowerCase(),

                unit_amount:
                  totalAmountCents,

                ...(frequency ===
                "monthly"
                  ? {
                      recurring:
                        {
                          interval:
                            "month" as const,
                        },
                    }
                  : {}),

                product_data: {
                  name:
                    productName,

                  description:
                    productDescription,
                },
              },
            },
          ],

          return_url:
            `${siteUrl}/thank-you?session_id={CHECKOUT_SESSION_ID}`,

          metadata,

          ...(frequency ===
          "monthly"
            ? {
                subscription_data:
                  {
                    metadata,
                  },
                ...hiddenPaymentMethodReuseAgreement,
              }
            : {}),
        },
      );

    if (
      !session.client_secret
    ) {
      throw new Error(
        "Express Checkout Session client secret was not created.",
      );
    }

    return NextResponse.json(
      {
        clientSecret:
          session.client_secret,

        sessionId:
          session.id,

        mode:
          frequency ===
          "monthly"
            ? "subscription"
            : "payment",

        frequency,

        currency:
          siteCurrency,

        donationAmountMinor:
          donationAmountCents,

        feeAmountMinor:
          feeAmountCents,

        totalAmountMinor:
          totalAmountCents,
      },
    );
  } catch (
    error
  ) {
    console.error(
      "Express checkout session error:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Unable to create express checkout session.",
      },
      {
        status: 500,
      },
    );
  }
}
