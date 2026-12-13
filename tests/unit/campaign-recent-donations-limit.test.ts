// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data: unknown; error: unknown };

const state = vi.hoisted(() => ({
  rpcLimits: [] as number[],
  recentRows: [] as unknown[],
}));

const campaignRow = {
  id: "campaign-help-gaza",
  slug: "help-gaza",
  title: "Help Gaza",
  organization_name: "Meal Support",
  eyebrow: null,
  summary: null,
  story: [],
  goal_amount_cents: 100,
  currency: "usd",
};

function builder(terminal: () => Result, onLimit?: (count: number) => void) {
  const shape: Record<string, unknown> = {};
  const chain = () => shape;
  Object.assign(shape, {
    select: chain,
    eq: chain,
    order: chain,
    limit: (count: number) => {
      onLimit?.(count);
      return shape;
    },
    maybeSingle: () => Promise.resolve(terminal()),
    then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(terminal()).then(resolve, reject),
  });
  return shape;
}

vi.mock("server-only", () => ({}));
// Outside a Next.js server the shared data cache is unavailable; pass through.
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    from: (table: string) =>
      builder(() =>
        table === "campaigns"
          ? { data: campaignRow, error: null }
          : { data: [], error: null },
      ),
    rpc: (name: string) =>
      name === "get_recent_donations"
        // Like production, the RPC result ignores donation_limit: only an
        // explicit .limit() on the request bounds it.
        ? builder(
            () => ({ data: state.recentRows, error: null }),
            count => state.rpcLimits.push(count),
          )
        : builder(() => ({ data: [], error: null })),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from: () => ({
      ...builder(() => ({ data: [], error: null })),
      select: (_columns: string, options?: { head?: boolean }) =>
        options?.head
          ? builder(() => ({ count: 0, data: null, error: null }) as Result)
          : builder(() => ({ data: [], error: null })),
    }),
  },
}));

beforeEach(() => {
  state.rpcLimits = [];
  state.recentRows = Array.from({ length: 1_000 }, (_, index) => ({
    id: `donation-${index}`,
    display_name: `Donor ${index}`,
    amount_cents: 2_500,
    frequency: "one_time",
    created_at: new Date(Date.UTC(2026, 11, 1)).toISOString(),
  }));
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getCampaignBySlug recent donations", () => {
  it("bounds the recent-donation request and the page payload to the intended window", async () => {
    const { getCampaignBySlug, RECENT_DONATION_LIMIT } = await import("@/lib/queries/campaigns");

    const campaign = await getCampaignBySlug("help-gaza");

    expect(RECENT_DONATION_LIMIT).toBe(100);
    expect(state.rpcLimits).toEqual([RECENT_DONATION_LIMIT]);
    expect(campaign?.recentDonations).toHaveLength(RECENT_DONATION_LIMIT);
    expect(campaign?.recentDonations[0]?.id).toBe("donation-0");
    expect(campaign?.recentDonations.at(-1)?.id).toBe(`donation-${RECENT_DONATION_LIMIT - 1}`);
  });
});
