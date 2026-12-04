import { render } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { sampleCampaign } from "@/lib/sample-data";
import type { SanityCampaign } from "@/sanity/types/campaign";

vi.mock("next/image", () => ({
  default: ({ alt, priority, ...props }: ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    void priority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={alt} />;
  },
}));
vi.mock("@/components/i18n/locale-currency-switcher", () => ({ LocaleCurrencySwitcher: () => null }));
vi.mock("@/components/donation/donation-modal", () => ({ DonationModal: () => null }));

import { CampaignPage } from "@/components/campaign/campaign-page";

const content: SanityCampaign = {
  _id: "contribution-total-content",
  title: sampleCampaign.title,
  slug: sampleCampaign.slug,
};

// The public list is capped at the most recent gifts, so the badge must not be
// derived from its length once a campaign passes that cap.
const threeGifts = sampleCampaign.recentDonations.slice(0, 3);

function badgeTotals(container: HTMLElement) {
  const totals: string[] = [];
  for (const span of container.querySelectorAll("span")) {
    const text = span.textContent?.replace(/\s+/g, " ").trim();
    if (text && (text.endsWith("Contributions") || text.endsWith("Contribution"))) {
      totals.push(text);
    }
  }
  return totals;
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

describe("campaign contribution badge total", () => {
  it("prints the exact total instead of the truncated recent-donation count", () => {
    const { container } = render(
      <CampaignPage
        campaign={{ ...sampleCampaign, contributionCount: 1_240, recentDonations: threeGifts }}
        content={content}
        locale="en"
        currency="USD"
        exchangeRate={1}
      />,
    );

    expect(badgeTotals(container)).toEqual([
      "1,240 Contributions",
      "1,240 Contributions",
    ]);
  });

  it("lets an explicit total win, so a page can add its seeded display gifts", () => {
    const { container } = render(
      <CampaignPage
        contributionCount={1_258}
        campaign={{ ...sampleCampaign, contributionCount: 1_240, recentDonations: threeGifts }}
        content={content}
        locale="en"
        currency="USD"
        exchangeRate={1}
      />,
    );

    expect(badgeTotals(container)).toEqual([
      "1,258 Contributions",
      "1,258 Contributions",
    ]);
  });

  it("keeps the previous list-length fallback when no confirmed total is available", () => {
    const { container } = render(
      <CampaignPage
        campaign={{ ...sampleCampaign, recentDonations: threeGifts }}
        content={content}
        locale="en"
        currency="USD"
        exchangeRate={1}
      />,
    );

    expect(badgeTotals(container)).toEqual([
      "3 Contributions",
      "3 Contributions",
    ]);
  });

  it("shows a confirmed total even when the visible list is empty", () => {
    const { container } = render(
      <CampaignPage
        campaign={{ ...sampleCampaign, contributionCount: 1_240, recentDonations: [] }}
        content={content}
        locale="en"
        currency="USD"
        exchangeRate={1}
      />,
    );

    expect(badgeTotals(container)).toEqual([
      "1,240 Contributions",
      "1,240 Contributions",
    ]);
  });

  it("keeps hiding the section for a campaign that has never received a gift", () => {
    const { container } = render(
      <CampaignPage
        campaign={{ ...sampleCampaign, contributionCount: 0, recentDonations: [] }}
        content={content}
        locale="en"
        currency="USD"
        exchangeRate={1}
      />,
    );

    expect(badgeTotals(container)).toEqual([]);
  });
});
