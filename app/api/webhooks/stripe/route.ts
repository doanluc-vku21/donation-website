import {
  NextResponse,
} from "next/server";

import Stripe from "stripe";
import { isDualPixelCheckout, metaPixelId, secondaryMetaPixelId } from "@/lib/meta/config";
import { metaCapiEnabled, sendMetaPurchase } from "@/lib/meta/server";
import { getOrCreateDonor } from "@/lib/queries/donors";

import {
  stripe,
} from "@/lib/stripe/server";

import {
  resend,
} from "@/lib/resend";

import {
  supabaseAdmin,
} from "@/lib/supabase/admin";

import {
  isChargedColumnRejection,
  shouldRetryWithoutChargedCurrency,
  withoutChargedCurrencyColumns,
} from "@/lib/supabase/schema-fallback";

import {
  isCurrency,
  type Currency,
} from "@/lib/currency";

import {
  convertCurrencyMinorToUsd,
} from "@/lib/money";

import {
  getUsdToCurrencyRate,
} from "@/lib/exchange-rate";

export const runtime =
  "nodejs";


async function completeDonationAttempt(
  attemptId:
    string | undefined,
  stripeCheckoutSessionId?:
    string | null,
) {
  const normalizedAttemptId =
    attemptId
      ?.trim();

  if (
    !normalizedAttemptId
  ) {
    return;
  }

  const updatePayload: {
    status:
      "completed";

    completed_at:
      string;

    updated_at:
      string;

    stripe_checkout_session_id?:
      string;
  } = {
    status:
      "completed",

    completed_at:
      new Date().toISOString(),

    updated_at:
      new Date().toISOString(),
  };

  if (
    stripeCheckoutSessionId
  ) {
    updatePayload
      .stripe_checkout_session_id =
      stripeCheckoutSessionId;
  }

  const {
    error,
  } =
    await supabaseAdmin
      .from(
        "donation_attempts",
      )
      .update(
        updatePayload,
      )
      .eq(
        "id",
        normalizedAttemptId,
      );

  if (
    error
  ) {
    console.error(
      "Donation attempt completion error:",
      error,
    );

    throw error;
  }
}


type DonationReceiptInput = {
  donationId:
    string;

  email:
    string;

  firstName:
    string;

  amountCents:
    number;

  currency:
    string;

  frequency:
    "one_time" | "monthly";

  reference:
    string;

  paidAt:
    Date;
};

function escapeReceiptHtml(
  value:
    string,
) {
  return value
    .replaceAll(
      "&",
      "&amp;",
    )
    .replaceAll(
      "<",
      "&lt;",
    )
    .replaceAll(
      ">",
      "&gt;",
    )
    .replaceAll(
      '"',
      "&quot;",
    )
    .replaceAll(
      "'",
      "&#039;",
    );
}

function formatReceiptAmount(
  amountCents:
    number,
  currency:
    string,
) {
  try {
    return new Intl.NumberFormat(
      "en-US",
      {
        style:
          "currency",

        currency:
          currency.toUpperCase(),

        minimumFractionDigits:
          amountCents %
            100 ===
          0
            ? 0
            : 2,

        maximumFractionDigits:
          2,
      },
    ).format(
      amountCents /
        100,
    );
  } catch {
    return `${(
      amountCents /
        100
    ).toFixed(
      2,
    )} ${currency.toUpperCase()}`;
  }
}

async function sendDonationReceipt({
  donationId,
  email,
  firstName,
  amountCents,
  currency,
  frequency,
  reference,
  paidAt,
}: DonationReceiptInput) {
  const normalizedEmail =
    email
      .trim()
      .toLowerCase();

  if (
    !normalizedEmail
  ) {
    console.warn(
      "Skipping donation receipt because donor email is missing:",
      donationId,
    );

    return;
  }

  /*
   * Claim the receipt before sending.
   *
   * Stripe can send checkout.session.completed and
   * invoice.payment_succeeded very close together for the first
   * subscription payment. This conditional UPDATE prevents both
   * webhook executions from sending the same receipt.
   *
   * A claim older than 15 minutes is considered stale so a
   * later Stripe retry can recover if the process crashed.
   */
  const staleClaimBefore =
    new Date(
      Date.now() -
        15 *
          60 *
          1000,
    ).toISOString();

  const claimTime =
    new Date().toISOString();

  const {
    data:
      claimedDonation,
    error:
      claimError,
  } =
    await supabaseAdmin
      .from(
        "donations",
      )
      .update({
        receipt_claimed_at:
          claimTime,
      })
      .eq(
        "id",
        donationId,
      )
      .is(
        "receipt_sent_at",
        null,
      )
      .or(
        `receipt_claimed_at.is.null,receipt_claimed_at.lt.${staleClaimBefore}`,
      )
      .select(
        "id",
      )
      .maybeSingle();

  if (
    claimError
  ) {
    console.error(
      "Donation receipt claim error:",
      donationId,
      claimError,
    );

    throw claimError;
  }

  if (
    !claimedDonation
  ) {
    console.log(
      "Donation receipt already sent or currently being processed:",
      donationId,
    );

    return;
  }

  const amountLabel =
    formatReceiptAmount(
      amountCents,
      currency,
    );

  const frequencyLabel =
    frequency ===
    "monthly"
      ? "Monthly"
      : "One-time";

  const safeFirstName =
    escapeReceiptHtml(
      firstName.trim() ||
        "Donor",
    );

  const safeAmountLabel =
    escapeReceiptHtml(
      amountLabel,
    );

  const safeReference =
    escapeReceiptHtml(
      reference,
    );

  const dateLabel =
    paidAt.toLocaleDateString(
      "en-US",
      {
        year:
          "numeric",
        month:
          "long",
        day:
          "numeric",
      },
    );

  const html =
    `
<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f7f8f5;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
      Your donation payment was received successfully.
    </div>

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      style="background:#f7f8f5;"
    >
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table
            role="presentation"
            width="100%"
            cellspacing="0"
            cellpadding="0"
            border="0"
            style="
              max-width:560px;
              background:#ffffff;
              border:1px solid #e7ebe5;
              border-radius:18px;
            "
          >
            <tr>
              <td
                style="
                  padding:32px;
                  font-family:Arial,Helvetica,sans-serif;
                  color:#17233b;
                "
              >
                <div
                  style="
                    font-size:14px;
                    font-weight:700;
                    color:#25724a;
                    margin-bottom:20px;
                  "
                >
                  MEAL SUPPORT INC
                </div>

                <h1
                  style="
                    margin:0 0 10px;
                    font-size:26px;
                    line-height:1.3;
                    color:#17233b;
                  "
                >
                  Thank you for your donation ❤️
                </h1>

                <p
                  style="
                    margin:0 0 24px;
                    font-size:16px;
                    line-height:1.65;
                    color:#45534b;
                  "
                >
                  Hi ${safeFirstName}, we’ve successfully received
                  your donation. Here is your payment receipt.
                </p>

                <div
                  style="
                    padding:24px;
                    margin:0 0 24px;
                    border-radius:14px;
                    background:#f4f7f5;
                  "
                >
                  <div
                    style="
                      margin-bottom:6px;
                      font-size:13px;
                      color:#718078;
                    "
                  >
                    Donation amount
                  </div>

                  <div
                    style="
                      margin-bottom:22px;
                      font-size:30px;
                      font-weight:700;
                      color:#17233b;
                    "
                  >
                    ${safeAmountLabel}
                  </div>

                  <table
                    role="presentation"
                    width="100%"
                    cellspacing="0"
                    cellpadding="0"
                    border="0"
                    style="
                      font-size:14px;
                      line-height:1.7;
                      color:#45534b;
                    "
                  >
                    <tr>
                      <td>Donation type</td>
                      <td align="right">
                        <strong>${frequencyLabel}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Payment status</td>
                      <td align="right">
                        <strong style="color:#25724a;">Paid</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Payment date</td>
                      <td align="right">
                        <strong>${dateLabel}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Currency</td>
                      <td align="right">
                        <strong>${escapeReceiptHtml(
                          currency.toUpperCase(),
                        )}</strong>
                      </td>
                    </tr>
                  </table>
                </div>

                <p
                  style="
                    margin:0 0 8px;
                    font-size:13px;
                    line-height:1.6;
                    color:#7a857f;
                  "
                >
                  Payment reference
                </p>

                <p
                  style="
                    margin:0 0 24px;
                    font-size:12px;
                    line-height:1.6;
                    color:#45534b;
                    word-break:break-all;
                  "
                >
                  ${safeReference}
                </p>

                <p
                  style="
                    margin:0;
                    font-size:14px;
                    line-height:1.65;
                    color:#45534b;
                  "
                >
                  Thank you for your kindness and support.<br />
                  MEAL SUPPORT INC
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
    `.trim();

  const receiptText =
    [
      "MEAL SUPPORT INC",
      "",
      `Thank you for your donation, ${firstName.trim() || "Donor"}!`,
      "",
      "We’ve successfully received your donation.",
      "",
      `Donation amount: ${amountLabel}`,
      `Donation type: ${frequencyLabel}`,
      "Payment status: Paid",
      `Payment date: ${dateLabel}`,
      `Currency: ${currency.toUpperCase()}`,
      `Payment reference: ${reference}`,
      "",
      "Thank you for your kindness and support.",
      "MEAL SUPPORT INC",
    ].join(
      "\n",
    );

  const {
    data:
      emailData,
    error:
      emailError,
  } =
    await resend.emails.send({
      from:
        process.env
          .RESEND_FROM_EMAIL ??
        "MEAL SUPPORT INC <donations@mail.mealsupport.org>",

      to:
        normalizedEmail,

      replyTo:
        process.env
          .RESEND_REPLY_TO ??
        "support@mealsupport.org",

      subject:
        "Thank you for your donation ❤️",

      html,

      text:
        receiptText,
    });

  if (
    emailError
  ) {
    const {
      error:
        releaseError,
    } =
      await supabaseAdmin
        .from(
          "donations",
        )
        .update({
          receipt_claimed_at:
            null,
        })
        .eq(
          "id",
          donationId,
        )
        .eq(
          "receipt_claimed_at",
          claimTime,
        )
        .is(
          "receipt_sent_at",
          null,
        );

    if (
      releaseError
    ) {
      console.error(
        "Donation receipt claim release error:",
        donationId,
        releaseError,
      );
    }

    console.error(
      "Donation receipt send error:",
      donationId,
      emailError,
    );

    throw new Error(
      `Unable to send donation receipt: ${emailError.message}`,
    );
  }

  const {
    error:
      receiptUpdateError,
  } =
    await supabaseAdmin
      .from(
        "donations",
      )
      .update({
        receipt_sent_at:
          new Date().toISOString(),

        receipt_email_id:
          emailData?.id ??
          null,

        receipt_claimed_at:
          null,
      })
      .eq(
        "id",
        donationId,
      )
      .eq(
        "receipt_claimed_at",
        claimTime,
      );

  if (
    receiptUpdateError
  ) {
    console.error(
      "Donation receipt database update error:",
      donationId,
      receiptUpdateError,
    );

    throw receiptUpdateError;
  }

  console.log(
    "Donation receipt sent:",
    donationId,
    emailData?.id ??
      "no-email-id",
  );
}

export async function POST(
  request: Request,
) {
  const signature =
    request.headers.get(
      "stripe-signature",
    );

  if (!signature) {
    return NextResponse.json(
      {
        error:
          "Missing Stripe signature.",
      },
      {
        status: 400,
      },
    );
  }

  const webhookSecret =
    process.env
      .STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error(
      "Missing STRIPE_WEBHOOK_SECRET",
    );

    return NextResponse.json(
      {
        error:
          "Stripe webhook secret is not configured.",
      },
      {
        status: 500,
      },
    );
  }

  const rawBody =
    await request.text();

  let event:
    Stripe.Event;

  try {
    event =
      stripe.webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
  } catch (
    error
  ) {
    console.error(
      "Webhook signature verification failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Invalid Stripe webhook signature.",
      },
      {
        status: 400,
      },
    );
  }

  try {
    switch (
      event.type
    ) {
      case "checkout.session.completed":
case "checkout.session.async_payment_succeeded": {
  const session =
    event.data
      .object as Stripe.Checkout.Session;

  // Neither database/receipt work nor CAPI should delay the other until a
  // Stripe retry. Await both paths, including when one fails, before replying.
  const outcomes = await Promise.allSettled([
    handleCheckoutSessionCompleted(session),
    deliverCheckoutPurchase(session, event.created),
  ]);
  const failures = outcomes.filter(
    (outcome): outcome is PromiseRejectedResult => outcome.status === "rejected",
  );
  if (failures.length > 1) {
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      "Checkout accounting and Meta delivery failed.",
    );
  }
  if (failures.length === 1) throw failures[0].reason;

  break;
}

case "invoice.payment_succeeded": {
  const invoice =
    event.data
      .object as Stripe.Invoice;

  await handleInvoicePaymentSucceeded(
    invoice,
  );

  break;
}

      default: {
        console.log(
          "Unhandled Stripe event:",
          event.type,
        );
      }
    }

    return NextResponse.json({
      received: true,
    });
  } catch (
    error
  ) {
    console.error(
      "Stripe webhook processing error:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Webhook processing failed.",
      },
      {
        status: 500,
      },
    );
  }
}

// =========================================================
// CHECKOUT SESSION COMPLETED
// =========================================================

async function deliverCheckoutPurchase(
  session: Stripe.Checkout.Session,
  paidAt: number,
): Promise<void> {
  if (session.payment_status !== "paid" || !metaCapiEnabled()) return;

  // Webhook snapshots are immutable; read fresh metadata on every retry.
  const latestSession = await stripe.checkout.sessions.retrieve(session.id);
  const metadata = latestSession.metadata || {};
  const dual = isDualPixelCheckout(metadata);
  const pixelIds = dual ? [...new Set([metaPixelId, secondaryMetaPixelId])] : [metaPixelId];
  const outcomes = await Promise.allSettled(pixelIds.map(async pixelId => {
    const primary = pixelId === metaPixelId;
    const marker = dual ? `meta_paid_${pixelId}_sent_at` : "meta_purchase_sent_at";
    if (metadata[marker]) return;
    const purchaseSent = primary && Boolean(metadata.meta_purchase_sent_at);
    const events = dual ? (purchaseSent ? "donate" : "both") : "purchase";
    if (await sendMetaPurchase(latestSession, paidAt, pixelId, events)) {
      const at = new Date().toISOString();
      const markers: Record<string, string> = { [marker]: at };
      if (primary && !purchaseSent) markers.meta_purchase_sent_at = at;
      // Stripe merges individual metadata keys, including concurrent writes for the other Pixel.
      await stripe.checkout.sessions.update(session.id, { metadata: markers });
    }
  }));
  const failures = outcomes.filter(outcome => outcome.status === "rejected");
  if (failures.length === 1) throw failures[0].reason;
  if (failures.length) throw new AggregateError(failures.map(failure => failure.reason), "Meta delivery failed for both Pixels.");
}

/*
 * Wallet and card checkouts collect the donor's name and optional phone on our
 * form, so Stripe only keeps them in Checkout Session metadata. Copy them onto
 * the Stripe Customer (only filling empty fields) and the PaymentIntent so they
 * show on the payment and customer pages in the Stripe Dashboard. Best-effort:
 * a failure here must never block accounting, receipts, or Meta delivery.
 */
async function copyDonorDetailsToStripe({
  customerId,
  paymentIntentId,
  firstName,
  lastName,
  phone,
}: {
  customerId: string | null;
  paymentIntentId: string | null;
  firstName: string;
  lastName: string;
  phone: string | null;
}) {
  const name = [firstName === "Donor" ? "" : firstName, lastName]
    .map(part => part.trim())
    .filter(Boolean)
    .join(" ");

  if (!name && !phone) return;

  try {
    if (customerId) {
      const customer = await stripe.customers.retrieve(customerId);

      if (!customer.deleted) {
        const update: Stripe.CustomerUpdateParams = {};
        if (name && !customer.name) update.name = name;
        if (phone && !customer.phone) update.phone = phone;
        if (Object.keys(update).length > 0) {
          await stripe.customers.update(customerId, update);
        }
      }
    }

    if (paymentIntentId) {
      await stripe.paymentIntents.update(paymentIntentId, {
        metadata: {
          ...(name ? { donor_name: name } : {}),
          ...(phone ? { donor_phone: phone } : {}),
        },
      });
    }
  } catch (error) {
    console.warn("Unable to copy donor details to Stripe:", error);
  }
}

async function handleCheckoutSessionCompleted(
  session:
    Stripe.Checkout.Session,
) {
  if (
    session.payment_status !==
    "paid"
  ) {
    console.log(
      "Ignoring unpaid Checkout Session:",
      session.id,
      session.payment_status,
    );

    return;
  }

  const metadata =
    session.metadata ??
    {};


  await completeDonationAttempt(
    metadata
      .donation_attempt_id,
    session.id,
  );

  const campaignId =
    metadata.campaign_id;

  const customerName =
    session
      .customer_details
      ?.name
      ?.trim() ??
    "";

  const metadataFirstName =
    metadata
      .donor_first_name
      ?.trim() ??
    "";

  const metadataLastName =
    metadata
      .donor_last_name
      ?.trim() ??
    "";

  const {
    firstName:
      customerFirstName,
    lastName:
      customerLastName,
  } =
    splitCustomerName(
      customerName,
    );

  const firstName =
    metadataFirstName ||
    customerFirstName ||
    "Donor";

  const lastName =
    metadataLastName ||
    customerLastName ||
    "";

  const rawEmail =
    metadata
      .donor_email
      ?.trim() ||
    session
      .customer_details
      ?.email ||
    session.customer_email ||
    "";

  const email =
    rawEmail
      .trim()
      .toLowerCase();

  const phone =
    metadata
      .donor_phone
      ?.trim() ||
    session
      .customer_details
      ?.phone ||
    null;

  const isAnonymous =
    metadata
      .is_anonymous !==
    "false";

  const metadataDisplayName =
    metadata
      .display_name
      ?.trim() ??
    "";

  const displayName =
    isAnonymous
      ? "Anonymous"
      : metadataDisplayName ||
        buildPublicDisplayName(
          firstName,
          lastName,
        );

  const chargedCurrency =
    normalizeCurrency(
      session.currency ??
        metadata
          .charged_currency,
    );

  let chargedDonationAmountCents =
    readPositiveInteger(
      metadata
        .charged_donation_amount_cents,
    );

  let chargedFeeAmountCents =
    readNonNegativeInteger(
      metadata
        .charged_fee_amount_cents,
    );

  const chargedTotalAmountCents =
    Number.isInteger(
      session.amount_total,
    ) &&
    (session.amount_total ??
      0) >
      0
      ? Number(
          session.amount_total,
        )
      : readPositiveInteger(
          metadata
            .charged_total_amount_cents,
        );

  let normalizedDonationUsdCents =
    readPositiveInteger(
      metadata
        .normalized_donation_usd_cents,
    );

  let normalizedFeeUsdCents =
    readNonNegativeInteger(
      metadata
        .normalized_fee_usd_cents,
    );

  let normalizedTotalUsdCents =
    readPositiveInteger(
      metadata
        .normalized_total_usd_cents,
    );

  let exchangeRate =
    readRateOrZero(
      metadata
        .usd_exchange_rate,
    );

  const frequency =
    metadata.frequency ===
    "monthly"
      ? "monthly"
      : "one_time";

  if (!campaignId) {
    throw new Error(
      `Missing campaign_id in Checkout Session ${session.id}`,
    );
  }

  if (!email) {
    throw new Error(
      `Missing donor email in Checkout Session ${session.id}`,
    );
  }

  /*
   * A paid session must never be dropped because its metadata is
   * incomplete: the money already moved, and a missing row means the gift
   * never appears on the campaign page. Fall back to what Stripe actually
   * charged, then re-derive the normalized USD figures.
   */
  if (
    !chargedDonationAmountCents &&
    chargedTotalAmountCents >
      0
  ) {
    console.warn(
      `Recovering amounts from Stripe for Checkout Session ${session.id}`,
    );

    chargedDonationAmountCents =
      chargedTotalAmountCents;

    chargedFeeAmountCents =
      0;
  }

  if (
    chargedCurrency &&
    exchangeRate <=
      0
  ) {
    if (
      chargedCurrency ===
      "USD"
    ) {
      exchangeRate =
        1;
    } else {
      try {
        exchangeRate =
          await getUsdToCurrencyRate(
            chargedCurrency,
          );
      } catch (
        error
      ) {
        console.error(
          "Exchange rate lookup failed while recovering amounts:",
          error,
        );
      }
    }
  }

  if (
    chargedCurrency &&
    exchangeRate >
      0 &&
    chargedDonationAmountCents >
      0
  ) {
    if (
      normalizedDonationUsdCents <=
      0
    ) {
      normalizedDonationUsdCents =
        convertCurrencyMinorToUsd(
          chargedDonationAmountCents,
          exchangeRate,
          chargedCurrency,
        );
    }

    if (
      normalizedFeeUsdCents <=
        0 &&
      chargedFeeAmountCents >
        0
    ) {
      normalizedFeeUsdCents =
        convertCurrencyMinorToUsd(
          chargedFeeAmountCents,
          exchangeRate,
          chargedCurrency,
        );
    }

    if (
      normalizedTotalUsdCents <=
      0
    ) {
      normalizedTotalUsdCents =
        convertCurrencyMinorToUsd(
          chargedTotalAmountCents >
            0
            ? chargedTotalAmountCents
            : chargedDonationAmountCents,
          exchangeRate,
          chargedCurrency,
        );
    }
  }

  if (
    !chargedCurrency ||
    !chargedDonationAmountCents ||
    normalizedDonationUsdCents <=
      0 ||
    normalizedTotalUsdCents <=
      0
  ) {
    throw new Error(
      `Invalid multi-currency metadata in Checkout Session ${session.id}`,
    );
  }

  const subscriptionId =
    typeof session
      .subscription ===
    "string"
      ? session.subscription
      : null;

  /*
   * Express Checkout donor fields can be added to the Checkout
   * Session immediately before wallet confirmation.
   *
   * For monthly donations, copy those final values onto the
   * Subscription so future invoice.payment_succeeded events
   * keep the donor identity/email.
   */
  if (
    subscriptionId
  ) {
    await stripe.subscriptions.update(
      subscriptionId,
      {
        metadata: {
          ...metadata,

          donor_first_name:
            firstName,

          donor_last_name:
            lastName,

          donor_email:
            email,

          display_name:
            displayName,

          is_anonymous:
            isAnonymous
              ? "true"
              : "false",
        },
      },
    );
  }


  const {
    data:
      existingDonation,
    error:
      existingDonationError,
  } =
    await supabaseAdmin
      .from(
        "donations",
      )
      .select(
        "id",
      )
      .eq(
        "stripe_checkout_session_id",
        session.id,
      )
      .maybeSingle();

  if (
    existingDonationError
  ) {
    console.error(
      "Existing donation lookup error:",
      existingDonationError,
    );

    throw existingDonationError;
  }

  if (
    existingDonation
  ) {
    console.log(
      "Donation already saved:",
      session.id,
    );

    await sendDonationReceipt({
      donationId:
        existingDonation.id,

      email,

      firstName,

      amountCents:
        chargedDonationAmountCents,

      currency:
        chargedCurrency,

      frequency,

      reference:
        session.id,

      paidAt:
        new Date(
          session.created *
            1000,
        ),
    });

    return;
  }

  const donorId =
    await getOrCreateDonor(
      {
        email,
        firstName,
        lastName,
        phone,

        stripeCustomerId:
          typeof session.customer ===
          "string"
            ? session.customer
            : null,
      },
    );

  const paymentIntentId =
    typeof session
      .payment_intent ===
    "string"
      ? session.payment_intent
      : null;

  const stripeCustomerId =
    typeof session
      .customer ===
    "string"
      ? session.customer
      : null;

  await copyDonorDetailsToStripe({
    customerId: stripeCustomerId,
    paymentIntentId,
    firstName,
    lastName,
    phone,
  });

  /*
   * IMPORTANT:
   *
   * Existing amount_* columns stay normalized to USD.
   * This keeps current campaign stats/RPC correct.
   *
   * charged_* columns store what Stripe actually charged.
   */
  /*
   * A donation row has to survive even when the database refuses the
   * charged-currency columns. Deployments of the donations table that only
   * accept the codes the picker shipped with reject newer ones through a
   * CHECK constraint, and a rejected insert drops a paid gift from both the
   * campaign page and the raised total.
   *
   * The USD-normalized amount stays authoritative for stats, so the retry
   * below keeps it and gives up only the charged-currency detail.
   */
  const donationInsert:
    Record<
      string,
      unknown
    > = {
    campaign_id:
      campaignId,

    donor_id:
      donorId,

    display_name:
      displayName,

    amount_cents:
      normalizedDonationUsdCents,

    fee_amount_cents:
      normalizedFeeUsdCents,

    total_amount_cents:
      normalizedTotalUsdCents,

    currency:
      "USD",

    charged_amount_cents:
      chargedDonationAmountCents,

    charged_fee_amount_cents:
      chargedFeeAmountCents,

    charged_total_amount_cents:
      chargedTotalAmountCents,

    charged_currency:
      chargedCurrency,

    usd_exchange_rate:
      exchangeRate,

    frequency,

    status:
      "succeeded",

    is_anonymous:
      isAnonymous,

    stripe_customer_id:
      stripeCustomerId,

    stripe_payment_intent_id:
      paymentIntentId,

    stripe_checkout_session_id:
      session.id,

    stripe_subscription_id:
      subscriptionId,
  };

  let insertedDonationResult =
    await supabaseAdmin
      .from(
        "donations",
      )
      .insert(
        donationInsert,
      )
      .select(
        "id",
      )
      .single();

  if (
    shouldRetryWithoutChargedCurrency(
      insertedDonationResult.error,
    )
  ) {
    console.warn(
      isChargedColumnRejection(
        insertedDonationResult.error,
      )
        ? "Donation insert refused the charged currency, retrying without it:"
        : "Donation insert failed, retrying without the charged currency:",
      session.id,
      chargedCurrency,
      insertedDonationResult.error?.code,
      insertedDonationResult.error?.message,
    );

    insertedDonationResult =
      await supabaseAdmin
        .from(
          "donations",
        )
        .insert(
          withoutChargedCurrencyColumns(
            donationInsert,
          ),
        )
        .select(
          "id",
        )
        .single();
  }

  const insertedDonation =
    insertedDonationResult.data;

  const donationError =
    insertedDonationResult.error;

  if (
    donationError
  ) {
    if (
      donationError.code ===
      "23505"
    ) {
      console.log(
        "Donation already processed by database constraint:",
        session.id,
      );

      const {
        data:
          duplicateDonation,
        error:
          duplicateLookupError,
      } =
        await supabaseAdmin
          .from(
            "donations",
          )
          .select(
            "id",
          )
          .eq(
            "stripe_checkout_session_id",
            session.id,
          )
          .maybeSingle();

      if (
        duplicateLookupError
      ) {
        throw duplicateLookupError;
      }

      if (
        duplicateDonation
      ) {
        await sendDonationReceipt({
          donationId:
            duplicateDonation.id,

          email,

          firstName,

          amountCents:
            chargedDonationAmountCents,

          currency:
            chargedCurrency,

          frequency,

          reference:
            session.id,

          paidAt:
            new Date(
              session.created *
                1000,
            ),
        });
      }

      return;
    }

    console.error(
      "Donation insert error:",
      donationError,
    );

    throw donationError;
  }

  if (
    !insertedDonation
  ) {
    throw new Error(
      `Donation insert returned no row: ${session.id}`,
    );
  }

  await sendDonationReceipt({
    donationId:
      insertedDonation.id,

    email,

    firstName,

    amountCents:
      chargedDonationAmountCents,

    currency:
      chargedCurrency,

    frequency,

    reference:
      session.id,

    paidAt:
      new Date(
        session.created *
          1000,
      ),
  });

  console.log(
    "Donation saved successfully:",
    session.id,
    "Charged:",
    chargedDonationAmountCents,
    chargedCurrency,
    "Normalized USD:",
    normalizedDonationUsdCents,
  );
}

// =========================================================
// INVOICE PAYMENT SUCCEEDED
// Monthly recurring payment after first charge.
// =========================================================

async function handleInvoicePaymentSucceeded(
  invoice:
    Stripe.Invoice,
) {
  /*
   * Stripe API 2026-08-26.dahlia can expose the subscription at
   * invoice.parent.subscription_details.subscription instead of
   * invoice.subscription.
   *
   * Support both shapes so old and new Stripe events work.
   */
  const invoiceWithSubscription =
    invoice as Stripe.Invoice & {
      subscription?:
        | string
        | Stripe.Subscription
        | null;

      parent?: {
        type?: string | null;

        subscription_details?: {
          subscription?:
            | string
            | Stripe.Subscription
            | null;
        } | null;
      } | null;
    };

  const legacySubscriptionValue =
    invoiceWithSubscription
      .subscription;

  const parentSubscriptionValue =
    invoiceWithSubscription
      .parent
      ?.subscription_details
      ?.subscription;

  const subscriptionValue =
    legacySubscriptionValue ??
    parentSubscriptionValue ??
    null;

  const subscriptionId =
    typeof subscriptionValue ===
    "string"
      ? subscriptionValue
      : subscriptionValue
          ?.id ??
        null;

  if (
    !subscriptionId
  ) {
    return;
  }

  // =========================================================
  // SUBSCRIPTION
  // =========================================================

  const subscription =
    await stripe
      .subscriptions
      .retrieve(
        subscriptionId,
      );

  const isInitialSubscriptionPayment = invoice.billing_reason === "subscription_create";
  let checkoutSession: Stripe.Checkout.Session | null = null;
  let checkoutSessionId: string | null = null;
  if (isInitialSubscriptionPayment) {
    const sessions = await stripe.checkout.sessions.list({ subscription: subscriptionId, limit: 1 });
    checkoutSession = sessions.data[0] ?? null;
    checkoutSessionId = checkoutSession?.id ?? null;
    if (!checkoutSession && subscription.metadata?.checkout_source === "express_amount_step") {
      throw new Error("Initial subscription Checkout Session is not available yet.");
    }
  }
  // Session line items can change before authorization. subscription_data.metadata
  // is a creation-time snapshot; the Session is authoritative for the first invoice.
  // checkout.session.completed also copies these final values to future renewals.
  const metadata = { ...subscription.metadata, ...checkoutSession?.metadata };

  await completeDonationAttempt(
    metadata
      .donation_attempt_id,
  );

  const campaignId =
    metadata.campaign_id;

  let email =
    metadata
      .donor_email
      ?.trim()
      .toLowerCase() ??
    "";

  let firstName =
    metadata
      .donor_first_name
      ?.trim() ??
    "";

  let lastName =
    metadata
      .donor_last_name
      ?.trim() ??
    "";

  const phone =
    metadata
      .donor_phone
      ?.trim() ||
    null;

  let displayName =
    metadata
      .display_name
      ?.trim() ??
    "";

  const isAnonymous =
    metadata
      .is_anonymous ===
    "true";

  if (!campaignId) {
    throw new Error(
      `Missing campaign_id in Subscription ${subscriptionId}`,
    );
  }

  // =========================================================
  // CURRENCY
  // =========================================================

  const chargedCurrency =
    normalizeCurrency(
      invoice.currency ??
        metadata
          .charged_currency,
    );

  if (
    !chargedCurrency
  ) {
    throw new Error(
      `Invalid currency in invoice ${invoice.id}`,
    );
  }

  const chargedDonationAmountCents =
    readPositiveInteger(
      metadata
        .charged_donation_amount_cents,
    );

  const chargedFeeAmountCents =
    readNonNegativeInteger(
      metadata
        .charged_fee_amount_cents,
    );

  if (
    chargedDonationAmountCents <=
    0
  ) {
    throw new Error(
      `Invalid donation amount in Subscription ${subscriptionId}`,
    );
  }

  const chargedTotalAmountCents =
    Number.isFinite(
      invoice.amount_paid,
    ) &&
    invoice.amount_paid >
      0
      ? invoice.amount_paid
      : chargedDonationAmountCents +
        chargedFeeAmountCents;

  // =========================================================
  // CURRENT FX RATE
  // =========================================================

  const exchangeRate =
    await getUsdToCurrencyRate(
      chargedCurrency,
    );

  const normalizedDonationUsdCents =
    convertCurrencyMinorToUsd(
      chargedDonationAmountCents,
      exchangeRate,
      chargedCurrency,
    );

  const normalizedFeeUsdCents =
    convertCurrencyMinorToUsd(
      chargedFeeAmountCents,
      exchangeRate,
      chargedCurrency,
    );

  const normalizedTotalUsdCents =
    convertCurrencyMinorToUsd(
      chargedTotalAmountCents,
      exchangeRate,
      chargedCurrency,
    );

  // =========================================================
  // PAYMENT INTENT
  // =========================================================

  const paymentIntentValue =
    (
      invoice as Stripe.Invoice & {
        payment_intent?:
          | string
          | Stripe.PaymentIntent
          | null;
      }
    ).payment_intent;

  const paymentIntentId =
    typeof paymentIntentValue ===
    "string"
      ? paymentIntentValue
      : paymentIntentValue
          ?.id ??
        null;

  // =========================================================
  // MONTHLY FIRST PAYMENT
  // =========================================================

  if (isInitialSubscriptionPayment) {
    if (
      !email &&
      checkoutSession
    ) {
      email =
        (
          checkoutSession
            .customer_details
            ?.email ??
          checkoutSession
            .customer_email ??
          ""
        )
          .trim()
          .toLowerCase();
    }

    if (
      !firstName &&
      checkoutSession
        ?.customer_details
        ?.name
    ) {
      const {
        firstName:
          checkoutFirstName,
        lastName:
          checkoutLastName,
      } =
        splitCustomerName(
          checkoutSession
            .customer_details
            .name,
        );

      firstName =
        checkoutFirstName;

      if (
        !lastName
      ) {
        lastName =
          checkoutLastName;
      }
    }

    if (
      checkoutSessionId
    ) {
      const {
        data:
          existingInitialDonation,

        error:
          initialLookupError,
      } =
        await supabaseAdmin
          .from(
            "donations",
          )
          .select(
            "id",
          )
          .eq(
            "stripe_checkout_session_id",
            checkoutSessionId,
          )
          .maybeSingle();

      if (
        initialLookupError
      ) {
        console.error(
          "Initial subscription donation lookup error:",
          initialLookupError,
        );

        throw initialLookupError;
      }

      if (
        existingInitialDonation
      ) {
        console.log(
          "Initial subscription donation already saved:",
          invoice.id,
        );

        await sendDonationReceipt({
          donationId:
            existingInitialDonation.id,

          email,

          firstName,

          amountCents:
            chargedDonationAmountCents,

          currency:
            chargedCurrency,

          frequency:
            "monthly",

          reference:
            invoice.id,

          paidAt:
            new Date(
              invoice.created *
                1000,
            ),
        });

        return;
      }
    }
  }

  if (
    !email &&
    subscription.customer
  ) {
    const customerId =
      typeof subscription
        .customer ===
      "string"
        ? subscription
            .customer
        : subscription
            .customer.id;

    const customer =
      await stripe.customers.retrieve(
        customerId,
      );

    if (
      !customer.deleted
    ) {
      email =
        customer.email
          ?.trim()
          .toLowerCase() ??
        "";

      if (
        !firstName &&
        customer.name
      ) {
        const {
          firstName:
            customerFirstName,
          lastName:
            customerLastName,
        } =
          splitCustomerName(
            customer.name,
          );

        firstName =
          customerFirstName;

        if (
          !lastName
        ) {
          lastName =
            customerLastName;
        }
      }
    }
  }

  if (!email) {
    throw new Error(
      `Unable to resolve donor email for Subscription ${subscriptionId}`,
    );
  }

  if (
    !displayName
  ) {
    displayName =
      isAnonymous
        ? "Anonymous"
        : buildPublicDisplayName(
            firstName ||
              "Donor",
            lastName,
          );
  }

  // =========================================================
  // DUPLICATE PAYMENT INTENT CHECK
  // =========================================================

  if (
    paymentIntentId
  ) {
    const {
      data:
        existingDonation,

      error:
        existingDonationError,
    } =
      await supabaseAdmin
        .from(
          "donations",
        )
        .select(
          "id",
        )
        .eq(
          "stripe_payment_intent_id",
          paymentIntentId,
        )
        .maybeSingle();

    if (
      existingDonationError
    ) {
      console.error(
        "Recurring donation lookup error:",
        existingDonationError,
      );

      throw existingDonationError;
    }

    if (
      existingDonation
    ) {
      console.log(
        "Donation already saved:",
        invoice.id,
      );

      await sendDonationReceipt({
        donationId:
          existingDonation.id,

        email,

        firstName,

        amountCents:
          chargedDonationAmountCents,

        currency:
          chargedCurrency,

        frequency:
          "monthly",

        reference:
          invoice.id,

        paidAt:
          new Date(
            invoice.created *
              1000,
          ),
      });

      return;
    }
  }

  // =========================================================
  // CUSTOMER
  // =========================================================

  const customerValue =
    invoice.customer;

  const stripeCustomerId =
    typeof customerValue ===
    "string"
      ? customerValue
      : customerValue
          ?.id ??
        null;

  const donorId =
    await getOrCreateDonor(
      {
        email,
        firstName,
        lastName,
        phone,
        stripeCustomerId,
      },
    );

  // =========================================================
  // INSERT DONATION
  // =========================================================

  const {
    data:
      insertedDonation,
    error:
      donationError,
  } =
    await supabaseAdmin
      .from(
        "donations",
      )
      .insert({
        campaign_id:
          campaignId,

        donor_id:
          donorId,

        display_name:
          displayName,

        amount_cents:
          normalizedDonationUsdCents,

        fee_amount_cents:
          normalizedFeeUsdCents,

        total_amount_cents:
          normalizedTotalUsdCents,

        currency:
          "USD",

        charged_amount_cents:
          chargedDonationAmountCents,

        charged_fee_amount_cents:
          chargedFeeAmountCents,

        charged_total_amount_cents:
          chargedTotalAmountCents,

        charged_currency:
          chargedCurrency,

        usd_exchange_rate:
          exchangeRate,

        frequency:
          "monthly",

        status:
          "succeeded",

        is_anonymous:
          isAnonymous,

        stripe_customer_id:
          stripeCustomerId,

        stripe_payment_intent_id:
          paymentIntentId,

        /*
         * Với payment Monthly đầu tiên,
         * lưu luôn Checkout Session ID.
         *
         * Các tháng tiếp theo = null.
         */
        stripe_checkout_session_id:
          checkoutSessionId,

        stripe_subscription_id:
          subscriptionId,
      })
      .select(
        "id",
      )
      .single();

  if (
    donationError
  ) {
    /*
     * Hai Stripe events có thể chạy gần như cùng lúc:
     *
     * checkout.session.completed
     * invoice.payment_succeeded
     *
     * Nếu event còn lại đã insert trước thì unique constraint
     * sẽ trả 23505. Đây không phải lỗi payment.
     */
    if (
      donationError.code ===
      "23505"
    ) {
      console.log(
        "Donation already processed by another Stripe event:",
        invoice.id,
      );

      let duplicateDonationId:
        string | null =
        null;

      if (
        paymentIntentId
      ) {
        const {
          data:
            duplicateDonation,
          error:
            duplicateLookupError,
        } =
          await supabaseAdmin
            .from(
              "donations",
            )
            .select(
              "id",
            )
            .eq(
              "stripe_payment_intent_id",
              paymentIntentId,
            )
            .maybeSingle();

        if (
          duplicateLookupError
        ) {
          throw duplicateLookupError;
        }

        duplicateDonationId =
          duplicateDonation?.id ??
          null;
      }

      if (
        !duplicateDonationId &&
        checkoutSessionId
      ) {
        const {
          data:
            duplicateDonation,
          error:
            duplicateLookupError,
        } =
          await supabaseAdmin
            .from(
              "donations",
            )
            .select(
              "id",
            )
            .eq(
              "stripe_checkout_session_id",
              checkoutSessionId,
            )
            .maybeSingle();

        if (
          duplicateLookupError
        ) {
          throw duplicateLookupError;
        }

        duplicateDonationId =
          duplicateDonation?.id ??
          null;
      }

      if (
        duplicateDonationId
      ) {
        await sendDonationReceipt({
          donationId:
            duplicateDonationId,

          email,

          firstName,

          amountCents:
            chargedDonationAmountCents,

          currency:
            chargedCurrency,

          frequency:
            "monthly",

          reference:
            invoice.id,

          paidAt:
            new Date(
              invoice.created *
                1000,
            ),
        });
      }

      return;
    }

    console.error(
      "Monthly donation insert error:",
      donationError,
    );

    throw donationError;
  }

  await sendDonationReceipt({
    donationId:
      insertedDonation.id,

    email,

    firstName,

    amountCents:
      chargedDonationAmountCents,

    currency:
      chargedCurrency,

    frequency:
      "monthly",

    reference:
      invoice.id,

    paidAt:
      new Date(
        invoice.created *
          1000,
      ),
  });

  console.log(
    isInitialSubscriptionPayment
      ? "Initial monthly donation saved:"
      : "Recurring monthly donation saved:",
    invoice.id,
    "Charged:",
    chargedDonationAmountCents,
    chargedCurrency,
    "Normalized USD:",
    normalizedDonationUsdCents,
  );
}

// =========================================================
// HELPERS
// =========================================================

function normalizeCurrency(
  value:
    | string
    | null
    | undefined,
): Currency | null {
  const normalized =
    value
      ?.trim()
      .toUpperCase();

  return isCurrency(
    normalized,
  )
    ? normalized
    : null;
}

function readPositiveInteger(
  value:
    | string
    | undefined,
) {
  const parsed =
    Number(
      value,
    );

  return Number.isInteger(
    parsed,
  ) &&
    parsed >
      0
    ? parsed
    : 0;
}

function readNonNegativeInteger(
  value:
    | string
    | undefined,
) {
  const parsed =
    Number(
      value ??
        0,
    );

  return Number.isInteger(
    parsed,
  ) &&
    parsed >=
      0
    ? parsed
    : 0;
}

function readRateOrZero(
  value:
    | string
    | undefined,
) {
  const parsed =
    Number(
      value,
    );

  return Number.isFinite(
    parsed,
  ) &&
    parsed >
      0
    ? parsed
    : 0;
}

function splitCustomerName(
  fullName:
    string,
) {
  const parts =
    fullName
      .trim()
      .split(
        /\s+/,
      )
      .filter(
        Boolean,
      );

  if (
    parts.length ===
    0
  ) {
    return {
      firstName:
        "",
      lastName:
        "",
    };
  }

  if (
    parts.length ===
    1
  ) {
    return {
      firstName:
        parts[0],
      lastName:
        "",
    };
  }

  return {
    firstName:
      parts[0],

    lastName:
      parts
        .slice(
          1,
        )
        .join(
          " ",
        ),
  };
}

function buildPublicDisplayName(
  firstName:
    string,
  lastName:
    string,
) {
  const first =
    firstName
      .trim();

  const last =
    lastName
      .trim();

  if (
    !first
  ) {
    return "Donor";
  }

  if (
    !last
  ) {
    return first;
  }

  return `${first} ${last.charAt(0)}.`;
}
