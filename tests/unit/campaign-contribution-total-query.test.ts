// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data?: unknown; error: unknown; count?: number | null };

const state = vi.hoisted(() => ({
  countResult: { count: 0, error: null } as Result,
  chargedResult: { data: [], error: null } as Result,
}));

const campaignRow = {
  id: "campaign-give-a-child-a-brighter-tomorrow",
  slug: "give-a-child-a-brighter-tomorrow",
  title: "Give a child a brighter tomorrow",
  organization_name: "Meal Support",
  eyebrow: null,
  summary: null,
  story: ["Story paragraph"],
  goal_amount_cents: 100,
  currency: "usd",
};

function builder(terminal: (args: unknown[]) => Result) {
  let args: unknown[] = [];
  const shape: Record<string, unknown> = {};
  const chain = () => shape;
  Object.assign(shape, {
    select: (...next: unknown[]) => {
      args = next;
      return shape;
    },
    eq: chain,
    order: chain,
    limit: chain,
    range: chain,
    maybeSingle: () => Promise.resolve(terminal(args)),
    then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(terminal(args)).then(resolve, reject),
  });
  return shape;
}

vi.mock("server-only", () => ({}));
// Outside a Next.js server the shared data cache is unavailable; pass through.
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    from: (table: string) =>
      builder(() => (table === "campaigns"
        ? { data: campaignRow, error: null }
        : { data: [], error: null })),
    rpc: () => builder(() => ({ data: [], error: null })),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    // The exact count selects with `{ count, head }`; the charged-currency
    // lookup selects plain columns.
    from: () => builder(args => (typeof args[1] === "object" && args[1] !== null
      ? state.countResult
      : state.chargedResult)),
  },
}));

beforeEach(() => {
  state.countResult = { count: 0, error: null };
  state.chargedResult = { data: [], error: null };
  vi.resetModules();
});

async function load() {
  return import("@/lib/queries/campaigns");
}

describe("campaign contribution total", () => {
  it("carries the exact confirmed-payment count onto the campaign, independent of the capped recent list", async () => {
    state.countResult = { count: 1_240, error: null };
    const { getCampaignBySlug } = await load();

    const campaign = await getCampaignBySlug("give-a-child-a-brighter-tomorrow");

    expect(campaign?.contributionCount).toBe(1_240);
    expect(campaign?.recentDonations).toEqual([]);
  });

  it("keeps a campaign with zero confirmed payments at zero rather than a missing total", async () => {
    state.countResult = { count: 0, error: null };
    const { getCampaignBySlug } = await load();

    await expect(getCampaignBySlug("give-a-child-a-brighter-tomorrow"))
      .resolves.toMatchObject({ contributionCount: 0 });
  });

  it("still serves the campaign when only the count query fails", async () => {
    state.countResult = { count: null, error: { message: "private database diagnostic" } };
    const { getCampaignBySlug } = await load();

    const campaign = await getCampaignBySlug("give-a-child-a-brighter-tomorrow");

    expect(campaign).toMatchObject({ id: campaignRow.id });
    expect(campaign).not.toHaveProperty("contributionCount");
  });
});
