import Image from "next/image";
import type { ReactNode } from "react";

import {
  Sparkles,
} from "lucide-react";

import type {
  Campaign,
} from "@/lib/sample-data";
import { getPublicDonations } from "@/lib/public-donations";
import { RecentDonationRotationProvider } from "@/components/campaign/recent-donation-rotation";
import { CampaignAutoRefresh } from "@/components/campaign/campaign-auto-refresh";

import type {
  Locale,
} from "@/lib/i18n";

import {
  getUiTranslations,
} from "@/lib/ui-translations";

import type {
  SanityCampaign,
} from "@/sanity/types/campaign";

import {
  LocaleCurrencySwitcher,
} from "@/components/i18n/locale-currency-switcher";

import type {
  Currency,
} from "@/lib/currency";

import {
  CampaignStory,
} from "./campaign-story";

import {
  RecentDonations,
} from "./recent-donations";

import {
  SiteFooter,
} from "./site-footer";

import {
  MobileStoryToggle,
} from "./mobile-story-toggle";

import {
  MobileDonateBar,
} from "@/components/donation/mobile-donate-bar";

import {
  DonationModal,
} from "@/components/donation/donation-modal";

import {
  ShareMenu,
} from "@/components/share/share-menu";

import {
  CampaignDonateCard,
} from "./campaign-donate-card";

import {
  MobileCampaignHero,
} from "./mobile-campaign-hero";

import {
  FundUsage,
} from "./fund-usage";

export function CampaignPage({
  campaign: sourceCampaign,
  content,
  locale,
  currency,
  exchangeRate,
  showDonationTimes = true,
  showOneTimeLabels = false,
  showOrganizationCharityStatus = false,
  showOrganizationVerification = true,
  showSummary = false,
  showStory = true,
  showFundUsage = true,
  expandStory = false,
  mobileHeroObjectPosition,
  compactHeadline = false,
  showMobileHeroHeadline = true,
  showDesktopHeadline = true,
  showProgress = true,
  fitMobileHeroImage = false,
  donorSummary,
  contributionCount,
  liveContributionCount,
  autoRefresh = false,
}: {
  contributionCount?: number;
  liveContributionCount?: number;
  autoRefresh?: boolean;
  donorSummary?: ReactNode;
  mobileHeroObjectPosition?: string;
  compactHeadline?: boolean;
  showMobileHeroHeadline?: boolean;
  showDesktopHeadline?: boolean;
  showProgress?: boolean;
  fitMobileHeroImage?: boolean;
  showSummary?: boolean;
  showStory?: boolean;
  showFundUsage?: boolean;
  expandStory?: boolean;
  showOrganizationCharityStatus?: boolean;
  showOrganizationVerification?: boolean;
  showDonationTimes?: boolean;
  showOneTimeLabels?: boolean;
  campaign: Campaign;

  content:
    SanityCampaign;

  locale:
    Locale;

  currency:
    Currency;

  exchangeRate:
    number;
}) {
  const campaign: Campaign = {
    ...sourceCampaign,
    recentDonations: getPublicDonations(sourceCampaign.recentDonations),
  };

  // The badge total comes from the exact payment count, never from the capped
  // recent-donation list. An explicit prop still wins, so the street-vendor
  // page can add its seed contributions on top.
  const contributionTotal =
    contributionCount ??
    campaign.contributionCount;

  const t =
    getUiTranslations(
      locale,
    );

  const logoUrl =
    content.organizationLogo
      ?.asset?.url;

  const logoWidth =
    content.organizationLogo
      ?.asset
      ?.metadata
      ?.dimensions
      ?.width ?? 100;

  const logoHeight =
    content.organizationLogo
      ?.asset
      ?.metadata
      ?.dimensions
      ?.height ?? 100;

  const logoAlt =
    content.organizationLogo
      ?.alt ||
    content.organizationName ||
    campaign.organizationName ||
    "Organization logo";

  const heroUrl =
    content.heroImage
      ?.asset?.url;

  const heroWidth =
    content.heroImage
      ?.asset
      ?.metadata
      ?.dimensions
      ?.width ?? 1200;

  const heroHeight =
    content.heroImage
      ?.asset
      ?.metadata
      ?.dimensions
      ?.height ?? 760;

  const campaignWithGoal = {
    ...campaign,

    goalAmountUsd:
      content.goalAmount != null
        ? Math.round(
            content.goalAmount *
              100,
          )
        : campaign.goalAmountUsd,
  };

  const footerContent: SanityCampaign = {
    _id: content._id,
    title: content.title,
    slug: content.slug,
    organizationName: content.organizationName,
    footerOrganizationName: content.footerOrganizationName,
    footerSubtitle: content.footerSubtitle,
    footerSecureText: content.footerSecureText,
    footerAbout: content.footerAbout,
    footerContact: content.footerContact,
    footerPrivacy: content.footerPrivacy,
    footerTerms: content.footerTerms,
    footerRefund: content.footerRefund,
  };

  const modalContent: SanityCampaign = {
    _id: content._id,
    title: content.title,
    slug: content.slug,
    organizationName: content.organizationName,
    heroImage: content.heroImage,
    goalAmount: content.goalAmount,
  };

  return (
    <RecentDonationRotationProvider key={campaign.id} donations={campaign.recentDonations} enabled={!campaign.supporterProgress}>
    {autoRefresh ? <CampaignAutoRefresh campaignId={campaign.id} contributionCount={liveContributionCount ?? contributionTotal ?? 0} /> : null}
    <main
      dir="ltr"
      className={`
        min-h-screen
        w-full
        overflow-x-hidden
        bg-white
        ${campaign.supporterProgress ? "pb-[220px]" : "pb-[140px]"}

        lg:pb-0
      `}
    >
      {/* =====================================================
          LANGUAGE SWITCHER
      ====================================================== */}

      <div
        dir="ltr"
        className="
          fixed
          right-4
          top-4
          z-[120]
        "
      >
        <LocaleCurrencySwitcher
  locale={
    locale
  }
  currency={
    currency
  }
/>
      </div>

      <div
        className="
          mx-auto
          grid
          w-full
          min-w-0
          max-w-[1120px]
          gap-8
          px-5
          py-7

          lg:grid-cols-[minmax(0,1fr)_330px]
          lg:items-start
          lg:gap-x-10
          lg:gap-y-10
          lg:px-8
          lg:py-10
        "
      >
        {/* =====================================================
            MOBILE HERO
        ====================================================== */}

        <MobileCampaignHero
          donorSummary={donorSummary}
          compactHeadline={compactHeadline}
          showHeadline={showMobileHeroHeadline}
          showProgress={showProgress}
          fitImage={fitMobileHeroImage}
          imageObjectPosition={mobileHeroObjectPosition}
          showOrganizationCharityStatus={showOrganizationCharityStatus}
          showOrganizationVerification={showOrganizationVerification}
          campaign={
            campaignWithGoal
          }
          content={
            content
          }
          locale={
            locale
          }
          currency={
            currency
          }
          exchangeRate={
            exchangeRate
          }
        />

        {/* =====================================================
            LEFT COLUMN
        ====================================================== */}

        <div
          className="
            w-full
            min-w-0
          "
        >
          {/* ===================================================
              DESKTOP HEADER + HERO
          ==================================================== */}

          <section
            id="top"
            className="
              hidden
              w-full
              min-w-0

              lg:block
            "
          >
            {content.eyebrow && (
              <p
                className="
                  mb-4
                  inline-flex
                  items-center
                  gap-2
                  rounded-full
                  bg-[#f5f7f2]
                  px-3
                  py-2
                  text-xs
                  font-bold
                  uppercase
                  tracking-[0.14em]
                  text-[#376341]

                  lg:hidden
                "
              >
                <Sparkles
                  aria-hidden="true"
                  className="size-3.5"
                />

                {content.eyebrow}
              </p>
            )}

            {showDesktopHeadline && (
              <h1
                dir={
                  locale === "ar"
                    ? "rtl"
                    : "ltr"
                }
                className={`
                  max-w-[760px]
                  break-words
                  font-bold
                  leading-[1.08]
                  tracking-[-0.035em]
                  text-[#101820]
                  ${compactHeadline
                    ? "text-[28px] sm:text-[34px] lg:text-[40px]"
                    : "text-[34px] sm:text-[42px] lg:text-[48px]"}
                `}
              >
                {content.title}
              </h1>
            )}

            <div
              className={`
                ${showDesktopHeadline ? "mt-5" : ""}
                flex
                items-center
                gap-3
              `}
            >
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={logoAlt}
                  width={logoWidth}
                  sizes="32px"
                  height={logoHeight}
                  className="
                    size-8
                    shrink-0
                    object-contain
                  "
                />
              ) : (
                <Image
                  src="/sample-logo.svg"
                  alt={logoAlt}
                  width={32}
                  height={32}
                  className="
                    size-8
                    shrink-0
                    object-contain
                  "
                />
              )}

              <div className="min-w-0">
              <p
  dir={
    locale === "ar"
      ? "rtl"
      : "ltr"
  }
  className="
    text-sm
    text-[#687386]
  "
>
                {t.organizedBy}
                {" "}

                <strong
                  className="
                    font-semibold
                    text-[#182333]
                  "
                >
                  {content.organizationName ||
                    campaign.organizationName}
                </strong>
              </p>
              {showOrganizationCharityStatus && (
                <p dir={locale === "ar" ? "rtl" : "ltr"} className="mt-1 text-xs leading-5 text-[#687386]">
                  {t.organizationCharityStatus}
                </p>
              )}
              </div>

              <div
                className="
                  ml-auto
                  lg:hidden
                "
              >
                <ShareMenu
                  title={
                    content.title
                  }
                  locale={
                    locale
                  }
                />
              </div>
            </div>

            {showSummary && content.summary && (
              <p dir={locale === "ar" ? "rtl" : "ltr"} className="mt-6 whitespace-pre-line text-[17px] leading-8 text-[var(--muted)]">
                {content.summary}
              </p>
            )}

            {/* HERO */}

            <figure
              className="
                relative
                mt-8
                overflow-hidden
                rounded-[18px]
                bg-[#eef1f3]
              "
            >
              {heroUrl ? (
                <Image
                  src={heroUrl}
                  alt={
                    content.heroImage
                      ?.alt ||
                    content.title
                  }
                  width={heroWidth}
                  height={heroHeight}
                  priority
                  fetchPriority="high"
                  sizes="(min-width: 1024px) 686px, 100vw"
                  className="
                    block
                    h-auto
                    w-full
                  "
                />
              ) : (
                <Image
                  src="/sample-campaign-hero.svg"
                  alt={
                    content.title
                  }
                  width={1200}
                  height={760}
                  priority
                  fetchPriority="high"
                  sizes="(min-width: 1024px) 686px, 100vw"
                  className="
                    block
                    h-auto
                    w-full
                  "
                />
              )}
            </figure>
          </section>

          {/* =================================================
              MOBILE STORY
          ================================================== */}

          {(showStory || (showSummary && Boolean(content.summary))) && (
            <div
              className="
                mt-7
                lg:hidden
              "
            >
              {showSummary && content.summary && (
                <p dir={locale === "ar" ? "rtl" : "ltr"} className="mb-7 whitespace-pre-line text-[17px] leading-8 text-[var(--muted)]">
                  {content.summary}
                </p>
              )}
              {showStory ? (
                expandStory ? (
                  <CampaignStory locale={locale} campaign={campaign} content={content} />
                ) : (
                  <MobileStoryToggle locale={locale}>
                    <CampaignStory locale={locale} campaign={campaign} content={content} />
                  </MobileStoryToggle>
                )
              ) : null}
            </div>
          )}

          {/* =================================================
              MOBILE FUND USAGE
          ================================================== */}

          {showFundUsage && (
            <div
              className="
                lg:hidden
              "
            >
              <FundUsage
                content={
                  content
                }
                locale={
                  locale
                }
                currency={
                  currency
                }
                exchangeRate={
                  exchangeRate
                }
              />
            </div>
          )}

          {/* =================================================
              DESKTOP CONTENT
          ================================================== */}

          <div
            className="
              mt-8
              hidden

              lg:block
            "
          >
            {showStory && (
              <CampaignStory
                locale={locale}
                campaign={
                  campaign
                }
                content={
                  content
                }
              />
            )}

            {showFundUsage && (
              <FundUsage
                content={
                  content
                }
                locale={
                  locale
                }
                currency={
                  currency
                }
                exchangeRate={
                  exchangeRate
                }
              />
            )}

            <RecentDonations
              contributionCount={contributionTotal}
              showDonationTimes={showDonationTimes}
              showOneTimeLabels={showOneTimeLabels}
              monthlySupporterCount={campaign.supporterProgress?.count}
              donations={
                campaign
                  .recentDonations
              }
              locale={
                locale
              }
              currency={
                currency
              }
              exchangeRate={
                exchangeRate
              }
            />

            <SiteFooter
              content={
                footerContent
              }
            />
          </div>

          {/* =================================================
              MOBILE CONTRIBUTIONS
          ================================================== */}

          <div
            className="
              mt-7
              lg:hidden
            "
          >
            <RecentDonations
              contributionCount={contributionTotal}
              showDonationTimes={showDonationTimes}
              showOneTimeLabels={showOneTimeLabels}
              monthlySupporterCount={campaign.supporterProgress?.count}
              donations={
                campaign
                  .recentDonations
              }
              locale={
                locale
              }
              currency={
                currency
              }
              exchangeRate={
                exchangeRate
              }
            />
          </div>

          {/* =================================================
              MOBILE FOOTER
          ================================================== */}

          <div
            className="
              mt-8
              lg:hidden
            "
          >
            <SiteFooter
              content={
                footerContent
              }
            />
          </div>
        </div>

        {/* =====================================================
            RIGHT COLUMN
        ====================================================== */}

        <aside
          className="
            hidden
            w-full
            min-w-0

            lg:block
          "
          aria-label="Donation summary"
        >
          <div
            className="
              sticky
              top-6
              w-full
            "
          >
            <CampaignDonateCard
              donorSummary={donorSummary}
              showProgress={showProgress}
              campaign={
                campaignWithGoal
              }
              content={
                content
              }
              locale={
                locale
              }
              currency={
                currency
              }
              exchangeRate={
                exchangeRate
              }
            />
          </div>
        </aside>
      </div>

      {/* =====================================================
          MOBILE STICKY DONATION BAR
      ====================================================== */}

      <MobileDonateBar
        showProgress={showProgress}
        campaign={
          campaignWithGoal
        }
        content={
          modalContent
        }
        locale={
          locale
        }
        currency={
          currency
        }
        exchangeRate={
          exchangeRate
        }
      />

      {/* =====================================================
          SINGLE GLOBAL DONATION MODAL
      ====================================================== */}

      <DonationModal
        campaign={
          campaignWithGoal
        }
        content={
          modalContent
        }
        locale={
          locale
        }
        currency={
          currency
        }
        exchangeRate={
          exchangeRate
        }
      />
    </main>
    </RecentDonationRotationProvider>
  );
}
