import "server-only";
import { unstable_cache } from "next/cache";
import { isCurrency } from "@/lib/currency";
import { formatRelativeTime } from "@/lib/relative-time";

import type {
  Campaign,
  DonationFrequency,
  DonationOption,
  RecentDonation,
} from "@/lib/sample-data";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getCampaignContributionCount } from "@/lib/queries/campaign-contributions";
import {
  createSupabaseServerClient,
} from "@/lib/supabase/server";

type CampaignRow = {
  id: string;
  slug: string;

  title: string;

  organization_name:
    string;

  eyebrow:
    string | null;

  summary:
    string | null;

  story:
    string[];

  goal_amount_cents:
    number;

  currency:
    string;
};

type DonationOptionRow = {
  id: string;

  amount_cents:
    number;

  impact_text:
    string;

  featured:
    boolean;

  sort_order:
    number;

  frequency:
    DonationFrequency;
};

type CampaignStatsRow = {
  raised_amount_cents:
    number;

  donor_count:
    number;
};

type RecentDonationRow = {
  id: string;

  display_name:
    string;

  amount_cents:
    number;

  charged_amount_cents?:
    number | null;

  charged_currency?:
    string | null;

  frequency:
    DonationFrequency;

  created_at:
    string;
};

type ChargedDonationRow = {
  id: string;
  charged_amount_cents: number | null;
  charged_currency: string | null;
};

/*
 * Recent donations are rendered into every campaign page's HTML. The RPC's
 * `donation_limit` argument alone does not bound the result in production:
 * the live /help-gaza payload carried about 1,000 rows, the PostgREST row
 * ceiling, which roughly doubled the HTML size and the rows read per render.
 * The request also sets `.limit()`, and the mapped list is trimmed, so the
 * page receives at most this many rows. The charged-currency lookup uses the
 * same window, so every listed donation can show the amount actually charged.
 * The contribution badge uses the exact count, not this list.
 */
export const RECENT_DONATION_LIMIT = 100;

async function loadCampaignBySlug(
  slug: string,
): Promise<
  Campaign | null
> {
  const supabase =
    createSupabaseServerClient();

  const {
    data:
      campaignData,

    error:
      campaignError,
  } =
    await supabase
      .from(
        "campaigns",
      )
      .select(
        `
          id,
          slug,
          title,
          organization_name,
          eyebrow,
          summary,
          story,
          goal_amount_cents,
          currency
        `,
      )
      .eq(
        "slug",
        slug,
      )
      .eq(
        "is_active",
        true,
      )
      .maybeSingle();

  if (
    campaignError
  ) {
    console.error(
      campaignError,
    );

    throw new Error(
      "Unable to load campaign",
    );
  }

  if (
    !campaignData
  ) {
    return null;
  }

  const campaign =
    campaignData as CampaignRow;

  const [
    donationOptionsResult,
    statsResult,
    recentResult,
    chargedDonationsResult,
    contributionCountResult,
  ] =
    await Promise.all([
      supabase
        .from(
          "donation_options",
        )
        .select(
          `
            id,
            amount_cents,
            impact_text,
            featured,
            sort_order,
            frequency
          `,
        )
        .eq(
          "campaign_id",
          campaign.id,
        )
        .order(
          "sort_order",
          {
            ascending:
              true,
          },
        ),

      supabase.rpc(
        "get_campaign_public_stats",
        {
          campaign_uuid:
            campaign.id,
        },
      ),

      supabase.rpc(
        "get_recent_donations",
        {
          campaign_uuid:
            campaign.id,

          donation_limit:
            RECENT_DONATION_LIMIT,
        },
      ).limit(
        RECENT_DONATION_LIMIT,
      ),

      Promise.resolve(
        supabaseAdmin
          .from("donations")
          .select("id, charged_amount_cents, charged_currency")
          .eq("campaign_id", campaign.id)
          .eq("status", "succeeded")
          .order("created_at", { ascending: false })
          .limit(RECENT_DONATION_LIMIT),
      ).catch(() => ({ data: null, error: null })),

      // The contribution badge must not be derived from the truncated recent
      // list: that list is capped, so the label froze at the cap (1,000) once a
      // campaign passed it. Count confirmed payments instead. A failed count
      // stays undefined so the badge keeps its previous fallback instead of
      // failing the whole campaign page.
      getCampaignContributionCount(
        campaign.id,
      ).catch(
        () => null,
      ),
    ]);

  if (
    donationOptionsResult.error
  ) {
    throw donationOptionsResult.error;
  }

  if (
    statsResult.error
  ) {
    throw statsResult.error;
  }

  if (
    recentResult.error
  ) {
    throw recentResult.error;
  }

  const donationOptions:
    DonationOption[] =
    (
      donationOptionsResult.data ??
      []
    ).map(
      (
        row:
          DonationOptionRow,
      ) => ({
        amountUsd:
          Number(
            row.amount_cents,
          ),

        impactText:
          row.impact_text,

        featured:
          row.featured,

        frequency:
          row.frequency,
      }),
    );

  const stats =
    (
      statsResult.data ??
      []
    )[0] as
      | CampaignStatsRow
      | undefined;

  const chargedByDonationId = new Map(
    ((chargedDonationsResult?.data ?? []) as ChargedDonationRow[]).map(row => [
      row.id,
      row,
    ]),
  );

  const recentDonations:
    RecentDonation[] =
    (
      recentResult.data ??
      []
    ).slice(
      0,
      RECENT_DONATION_LIMIT,
    ).map(
      (
        row:
          RecentDonationRow,
      ) => {
        const chargedRow = chargedByDonationId.get(row.id);
        const rawChargedAmount = Number(
          chargedRow?.charged_amount_cents ?? row.charged_amount_cents,
        );
        const rawChargedCurrency = (
          chargedRow?.charged_currency ??
          row.charged_currency ??
          ""
        )
          .trim()
          .toUpperCase();
        const chargedCurrency = isCurrency(rawChargedCurrency)
          ? rawChargedCurrency
          : undefined;
        const chargedAmount =
          chargedCurrency &&
          Number.isFinite(rawChargedAmount) &&
          rawChargedAmount > 0
            ? Math.round(rawChargedAmount)
            : undefined;

        return {
          id:
            row.id,

          displayName:
            row.display_name,

          amountUsd:
            Number(
              row.amount_cents,
            ),

          ...(chargedAmount !== undefined && chargedCurrency
            ? { chargedAmount, chargedCurrency }
            : {}),

          frequency:
            row.frequency,

          relativeTime:
            formatRelativeTime(
              row.created_at,
            ),
        };
      },
    );

  const baseRaisedAmount =
    campaign.slug ===
    "give-a-child-a-brighter-tomorrow"
      ? 3_783_973
      : campaign.slug ===
          "akram-shake"
        ? 1_450_000
        : 0;

  return {
    id:
      campaign.id,

    slug:
      campaign.slug,

    title:
      campaign.title,

    organizationName:
      campaign.organization_name,

    eyebrow:
      campaign.eyebrow ??
      "",

    summary:
      campaign.summary ??
      "",

    story:
      campaign.story ??
      [],

    goalAmountUsd:
      Number(
        campaign
          .goal_amount_cents,
      ),

    raisedAmountUsd:
      baseRaisedAmount +
      Number(
        stats
          ?.raised_amount_cents ??
          0,
      ),

    donorCount:
      Number(
        stats
          ?.donor_count ??
          0,
      ),

    donationOptions,

    recentDonations,

    ...(contributionCountResult === null
      ? {}
      : { contributionCount: contributionCountResult }),
  };
}

/*
 * Shared across every server instance (Vercel Data Cache). The per-instance
 * cache below only helps a warm instance; ad traffic lands on many fresh
 * instances, and each one used to wait for five Supabase round trips
 * (about 1.3 s measured on /help-gaza) before sending any HTML. A shared entry
 * is served immediately and refreshed in the background once it is older than
 * the window, so visitors no longer wait on Supabase. Errors are not cached.
 */
const SHARED_CAMPAIGN_CACHE_SECONDS = 30;

function loadSharedCampaignBySlug(
  slug: string,
): Promise<Campaign | null> {
  return unstable_cache(
    () => loadCampaignBySlug(slug),
    ["campaign-by-slug", slug],
    {
      revalidate: SHARED_CAMPAIGN_CACHE_SECONDS,
      tags: ["campaign", `campaign:${slug}`],
    },
  )();
}

const CAMPAIGN_CACHE_TTL_MS =
  15_000;

type CachedCampaign = {
  value: Campaign | null;

  expiresAt: number;
};

const campaignCache =
  new Map<
    string,
    CachedCampaign
  >();

/**
 * One campaign read costs five Supabase round trips, and every campaign route
 * calls it on each request. A short-lived per-instance cache absorbs bursts,
 * and the last known good result keeps the campaign online when Supabase fails
 * transiently instead of turning the page into a 500.
 *
 * The window stays far below the client-side refresh cadence, so donation
 * totals still move for visitors within seconds.
 */
export async function getCampaignBySlug(
  slug: string,
): Promise<
  Campaign | null
> {
  const cached =
    campaignCache.get(
      slug,
    );

  if (
    cached &&
    cached.expiresAt >
      Date.now()
  ) {
    return cached.value;
  }

  let lastError: unknown;

  for (
    let attempt =
      0;
    attempt <
    2;
    attempt +=
      1
  ) {
    try {
      const value =
        await loadSharedCampaignBySlug(
          slug,
        );

      campaignCache.set(
        slug,
        {
          value,

          expiresAt:
            Date.now() +
            CAMPAIGN_CACHE_TTL_MS,
        },
      );

      return value;
    } catch (
      error
    ) {
      lastError =
        error;
    }
  }

  if (
    cached
  ) {
    console.error(
      "Serving the last known campaign after a failed reload.",
      lastError,
    );

    return cached.value;
  }

  throw lastError instanceof
    Error
    ? lastError
    : new Error(
        "Unable to load campaign",
      );
}
