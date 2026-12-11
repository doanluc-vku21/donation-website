"use client";

import { metaCheckoutFetch } from "@/lib/meta/client";
import { isValidOptionalDonorPhone } from "@/lib/donor-phone";
import { buildInternationalPhone, DEFAULT_PHONE_COUNTRY, isPhoneCountry } from "@/lib/phone-country-codes";
import { PhoneField } from "./phone-field";
import { CryptoDonationModal, getCryptoButtonLabel } from "./crypto-donation-modal";
import { isCryptoDonationEnabled } from "@/lib/crypto-wallets";
import { requestExpressCheckout } from "@/lib/stripe/express-checkout-client";
import { areDonorNamesOptional, getDonationPageMinimumUsdCents, isMonthlyOnlyDonationPage, isStandardUpsellDonationPage, sortsDonationOptionsDescending } from "@/lib/donation-page-policy";
import { getExpressCheckoutKey } from "@/lib/stripe/express-checkout-key";
import { beginWalletTiming, currentWalletTiming, recordWalletTiming } from "@/lib/stripe/wallet-diagnostics";
import { WalletDiagnostics } from "./wallet-diagnostics";
import { WalletLoadingStatus } from "@/components/donation/wallet-loading-status";
import { prepareStripe } from "@/lib/stripe/client";
import { getWalletPlatform } from "@/lib/stripe/wallet-platform";
import { CardApplePayIcons } from "@/components/donation/card-apple-pay-icons";
import { requestHostedCheckout } from "@/lib/stripe/hosted-checkout-client";



import {

  useEffect,
  useEffectEvent,

  useMemo,

  useRef,

  useState,

} from "react";



import {

  usePathname,

} from "next/navigation";



import {
  ArrowLeft,
  ArrowRight,
  CalendarHeart,
  Check,
  CreditCard,
  Gift,
  Heart,
  LockKeyhole,
  ShieldCheck,
  Users,
} from "lucide-react";



import type {

  Campaign,

  DonationFrequency,

} from "@/lib/sample-data";



import type {

  Locale,

} from "@/lib/i18n";



import {

  getUiTranslations,

} from "@/lib/ui-translations";



import {

  calculateFeeContribution,

  convertCurrencyMinorToUsd,



  convertUsdMinimumToWholeCurrencyMinor,


  convertUsdToCurrencyMinor,

  convertUsdToWholeCurrencyMinor,

  formatMoney,

  toMajorUnits,

} from "@/lib/money";



import {

  DonationPayment,

} from "./donation-payment";
import { getMonthlyAuthorizationText } from "@/lib/monthly-authorization";



import {

  DonationExpressCheckout,

} from "./donation-express-checkout";



import {

  CurrencyChipButton,

  CurrencyPickerSheet,

} from "./currency-picker-sheet";




import {

  getCurrencyChargeStep,

  getCurrencyMinorUnitFactor,

  normalizeChargeableMinorUnits,

  type Currency,

} from "@/lib/currency";










type DonationStep =

  | "amount"

  | "one_time_offer"

  | "donor"

  | "payment";



export type ExpressPrefetchResult = {
  updateContext?: string;
  invalidated?: boolean;

  clientSecret:

    string;


  sessionId:

    string;

};



export type ExpressPrefetch = {

  key:

    string;



  promise:

    Promise<ExpressPrefetchResult>;

};



type DonationFlowProps = {

  campaign: Campaign;



  locale: Locale;



  currency: Currency;



  exchangeRate: number;



  prefetchedExpress?: Partial<

    Record<

      DonationFrequency,

      ExpressPrefetch

    >

  >;



  embedded?: boolean;

  // A modal can initialize its wallet while closed without preloading cards.
  active?: boolean;



  onStepChange?: (

    step: DonationStep,

  ) => void;

};

/*
 * Remembers the donor's currency for the next
 * page load. Kept outside the component so the
 * preference write stays a plain side effect.
 */
function persistCurrencyPreference(
  nextCurrency: Currency,
) {
  document.cookie = `site_currency=${nextCurrency}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function isCheckoutAbortError(

  error: unknown,

) {

  return (

    error instanceof

      DOMException &&

    error.name ===

      "AbortError"

  );

}

export function DonationFlow({

  campaign,

  locale,

  currency: initialCurrency,



  exchangeRate: initialExchangeRate,


  prefetchedExpress,

  embedded = false,

  active = true,

  onStepChange,

}: DonationFlowProps) {

  const t =

    getUiTranslations(

      locale,

    );



  /*

   * Currency is local state so the donor can

   * switch it inside the modal without a full

   * remount, which would tear down the mounted

   * Stripe wallets. The prop stays the seed:

   * once the server-rendered currency changes,

   * the derived value follows it again.

   */

  const [

    currencyState,

    setCurrencyState,

  ] = useState<{

    seed: Currency;

    value: Currency;

  }>({

    seed: initialCurrency,

    value: initialCurrency,

  });



  const currency =

    currencyState.seed === initialCurrency

      ? currencyState.value

      : initialCurrency;



  const [

    exchangeRateState,

    setExchangeRateState,

  ] = useState<{

    seed: number;

    value: number;

  }>({

    seed: initialExchangeRate,

    value: initialExchangeRate,

  });



  const [isCryptoOpen, setIsCryptoOpen] = useState(false);

  const exchangeRate =

    exchangeRateState.seed === initialExchangeRate

      ? exchangeRateState.value

      : initialExchangeRate;



  const [

    isCurrencyPickerOpen,

    setCurrencyPickerOpen,

  ] = useState(false);



  const [

    isCurrencySwitching,

    setIsCurrencySwitching,

  ] = useState(false);

  /*
   * The custom field mirrors the selected preset until the donor focuses it,
   * so typed digits start a fresh amount instead of appending to the preset.
   */
  const [

    isAmountFieldFocused,

    setAmountFieldFocused,

  ] = useState(false);





  const pathname =

    usePathname();

  const isAkramDirectPage = pathname === "/akram-shake-1";

  const monthlyOnly = isMonthlyOnlyDonationPage(pathname);
  const walletPlatform = useMemo(() => getWalletPlatform(), []);



  const isHostedCheckoutPage =

    pathname ===

      "/akram-shake-1" ||

    pathname ===

      "/gaza-help" ||

    pathname ===

      "/child-health";


  useEffect(() => {
    if (active && !isHostedCheckoutPage) prepareStripe();
  }, [active, isHostedCheckoutPage]);

  const isChildHealthUpsellPage =

    pathname ===

      "/child-health-1";


  const isAkramShakeUpsellPage =
    isStandardUpsellDonationPage(pathname);


  const isOneTimeUpsellPage =

    isChildHealthUpsellPage ||

    isAkramShakeUpsellPage;


  const keepExpressVisible =

    isAkramShakeUpsellPage;




  const defaultFrequency:

    DonationFrequency =

    monthlyOnly

      ? "monthly"

      : "one_time";



  const defaultFrequencyOptions =

    campaign.donationOptions.filter(

      (

        option,

      ) =>

        option.frequency ===

        defaultFrequency,

    );



  const defaultDonationOptions =

    defaultFrequencyOptions.length >

    0

      ? defaultFrequencyOptions

      : campaign.donationOptions;



  const defaultDonationOptionUsd =

    defaultDonationOptions.find(

      (

        option,

      ) =>

        option.featured,

    )?.amountUsd ??

    defaultDonationOptions[0]

      ?.amountUsd ??

    1000;



  const [

    frequency,

    setFrequency,

  ] =

    useState<DonationFrequency>(

      defaultFrequency,

    );


  const suppressExpressForOneTimeOffer =

    isChildHealthUpsellPage &&

    frequency ===

      "one_time";


  const isMonthlyInformationOptional =

    isChildHealthUpsellPage &&

    frequency ===

      "monthly";

  const namesOptional = isMonthlyInformationOptional || areDonorNamesOptional(pathname, frequency);



  const [

    amount,

    setAmount,

  ] =

    useState(

      () =>

        convertUsdToWholeCurrencyMinor(

          defaultDonationOptionUsd,

          exchangeRate,

          currency,

        ),

    );



  const [

    customAmount,

    setCustomAmount,

  ] =

    useState("");



  const [

    selectedPreset,

    setSelectedPreset,

  ] =

    useState<

      number | null

    >(

      defaultDonationOptionUsd,

    );



  const coverFee =

    false;



  const isAnonymous =

    false;



  const [

    step,

    setStep,

  ] =

    useState<DonationStep>(

      "amount",

    );



  const [

    firstName,

    setFirstName,

  ] =

    useState("");



  const [

    lastName,

    setLastName,

  ] =

    useState("");



  const [

    email,

    setEmail,

  ] =

    useState("");

  const [phone, setPhone] = useState("");
  const [phoneCountry, setPhoneCountry] = useState(DEFAULT_PHONE_COUNTRY);
  const phoneCountryChosenRef = useRef(false);
  const donorPhone = buildInternationalPhone(phoneCountry, phone);

  // Preselect the phone country from the visitor's location. A choice the
  // donor already made is never overwritten.
  useEffect(() => {
    // Unit tests assert the exact network calls of the checkout flow; the
    // location lookup is a convenience, so it is skipped there.
    if (process.env.NODE_ENV === "test") return;
    let cancelled = false;
    fetch("/api/geo")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { country?: string | null } | null) => {
        const country = data?.country;
        if (!cancelled && !phoneCountryChosenRef.current && isPhoneCountry(country)) {
          setPhoneCountry(country);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);


  const donationAttemptIdRef =

    useRef<

      string | null

    >(null);



  const donationAttemptKeyRef =

    useRef("");

  const hostedCheckoutRequestRef = useRef<{ key: string; id: string } | null>(null);



  const [

    isLoading,

    setIsLoading,

  ] =

    useState(false);



  const [

    error,

    setError,

  ] =

    useState("");



  const [

    clientSecret,

    setClientSecret,

  ] =

    useState<

      string | null

    >(null);



  const [

    sessionId,

    setSessionId,

  ] =

    useState<

      string | null

    >(null);



  const [

    checkoutTotalMinor,

    setCheckoutTotalMinor,

  ] =

    useState<

      number | null

    >(null);



  const embeddedCheckoutKeyRef =

    useRef("");



  const embeddedCheckoutPromiseRef =

    useRef<

      Promise<{

        clientSecret:

          string;



        sessionId:

          string;



        totalAmountMinor:

          number;



        currency:

          string;

      }> | null

    >(null);

  const embeddedCheckoutAbortControllerRef =

  useRef<

    AbortController | null

  >(null);

  const paymentReadyRef =

    useRef(false);



  const [

    isPaymentReady,

    setIsPaymentReady,

  ] =

    useState(false);



  const paymentReadyResolversRef =

    useRef<

      Array<

        () => void

      >

    >([]);



  type ExpressRenderedSession = {
    updateContext?: string;
    updating?: boolean;
    reuseKey: string;
    prefetchResult?: ExpressPrefetchResult;
    ready: boolean;

    key:

      string;



    clientSecret:

      string;



    sessionId:

      string;



    available:

      boolean;

  };

  const pendingExpressLoadRef = useRef<(() => void) | null>(null);
  const amountUpdatersRef = useRef(new Map<string, (amountCents: number) => Promise<void>>());
  const amountMutationRef = useRef<string | null>(null);
  const [expressFailureKey, setExpressFailureKey] = useState("");
  const [expressRetry, setExpressRetry] = useState(0);
  const failedAmountKeyRef = useRef("");
  const mountedExpressRef = useRef(true);
  useEffect(() => {
    mountedExpressRef.current = true;
    return () => { mountedExpressRef.current = false; };
  }, []);



  const [

    expressSessions,

    setExpressSessions,

  ] =

    useState<

      ExpressRenderedSession[]

    >([]);



  const [

    previousActiveExpressKey,

    setActiveExpressKey,

  ] =

    useState(

      "",

    );



  const [

    previousExpressAvailable,

    setExpressAvailable,

  ] =

    useState(

      false,

    );



  const [

    isExpressRequestLoading,

    setExpressLoading,

  ] =

    useState(

      false,

    );

  const [
    showMinimumAmountError,
    setShowMinimumAmountError,
  ] = useState(false);



  const minimumCustomAmount =

    convertUsdMinimumToWholeCurrencyMinor(

      getDonationPageMinimumUsdCents(pathname, frequency),

      exchangeRate,

      currency,

    );



  const isCustomAmount =

    selectedPreset ===

      null &&

    customAmount.trim() !==

      "";



  const customAmountBelowMinimum =

    isCustomAmount &&

    amount >=

      0 &&

    amount <

      minimumCustomAmount;



  const hasValidAmount =

    Number.isInteger(

      amount,

    ) &&

    amount >=

      getCurrencyMinorUnitFactor(

        currency,

      ) &&

    (

      (!isAkramShakeUpsellPage && !isCustomAmount) ||

      amount >=

        minimumCustomAmount

    );



  const minimumCustomAmountLabel =

    formatMoney(

      minimumCustomAmount,

      currency,

      locale,

      {

        hideZeroDecimals: true,

        currencyDisplay: "narrowSymbol",

      },

    );




  // `amount`, `fee`, `total` từ đây là LOCAL CURRENCY minor units.

  // Ví dụ GBP: 100 = £1.00.

  const fee =

    hasValidAmount &&

    coverFee

      ? normalizeChargeableMinorUnits(

          calculateFeeContribution(

            amount,

            exchangeRate,

            currency,

          ),

          currency,

        )

      : 0;



  const total =

    hasValidAmount

      ? amount +

        fee

      : 0;



  /*

   * Amount shown in the summary. It stays

   * visible while a custom amount is still

   * below the page minimum so the donor

   * always sees what they typed.

   */

  const displayTotal =

    amount > 0

      ? amount +

        (coverFee

          ? normalizeChargeableMinorUnits(

              calculateFeeContribution(

                amount,

                exchangeRate,

                currency,

              ),

              currency,

            )

          : 0)

      : 0;


  const canAttemptAmountSubmit =
    hasValidAmount ||
    customAmountBelowMinimum;

  const showButtonAmount =
    hasValidAmount ||
    (customAmountBelowMinimum &&
      amount > 0);

  const buttonTotal =
    hasValidAmount
      ? total
      : showButtonAmount
        ? amount +
          (coverFee
            ? normalizeChargeableMinorUnits(
                calculateFeeContribution(
                  amount,
                  exchangeRate,
                  currency,
                ),
                currency,
              )
            : 0)
        : 0;


  const suggestedMonthlyAmount =

    normalizeChargeableMinorUnits(

      Math.max(

        isAkramShakeUpsellPage
          ? convertUsdMinimumToWholeCurrencyMinor(
              getDonationPageMinimumUsdCents(pathname, "monthly"),
              exchangeRate,
              currency,
            )
          : getCurrencyMinorUnitFactor(
              currency,
            ),

        Math.round(

          amount * 0.4,

        ),

      ),

      currency,

    );



  const oneTimeOfferCopy =

    getChildHealthOneTimeOfferCopy(

      locale,

      formatMoney(

        suggestedMonthlyAmount,

        currency,

        locale,

        {

          hideZeroDecimals:

            true,

        },

      ),

      formatMoney(

        amount,

        currency,

        locale,

        {

          hideZeroDecimals:

            true,

        },

      ),

    );



  const currencySymbol =

    getCurrencySymbol(

      currency,

      locale,

    );



  const donationOptions =

    useMemo(() => {

      const frequencyOptions =

        campaign.donationOptions.filter(

          (

            option,

          ) =>

            option.frequency ===

            frequency,

        );



      const availableOptions =

        frequencyOptions.length >

        0

          ? frequencyOptions

          : campaign.donationOptions;



      return [

        ...availableOptions,

      ].sort(

        (

          a,

          b,

        ) =>

          sortsDonationOptionsDescending(
            pathname,
            campaign.slug,
          )
            ? b.amountUsd - a.amountUsd
            : a.amountUsd - b.amountUsd,

      );

    }, [

      campaign

        .donationOptions,

      campaign.slug,

      frequency,

      pathname,

    ]);



  const desiredExpressKey = getExpressCheckoutKey({
    campaignId: campaign.id,
    campaignPath: pathname,
    frequency,
    amount,
    currency,
    coverFee,
    displayPublicly: !isAnonymous,
    locale,
  });

  // All immutable Session fields must match before only its amount can change.
  const expressReuseKey = getExpressCheckoutKey({
    campaignId: campaign.id, campaignPath: pathname, frequency, amount: 0,
    currency, coverFee, displayPublicly: !isAnonymous, locale,
  });
  // Cache readiness already describes the selected wallet. Derive the UI from
  // it instead of synchronously copying that data into state from an effect.
  const desiredExpressSession = expressSessions.find((session) => session.key === desiredExpressKey && !session.updating);
  const activeExpressKey = desiredExpressSession?.ready
    ? (desiredExpressSession.available ? desiredExpressKey : "")
    : previousActiveExpressKey;
  const expressAvailable = desiredExpressSession?.ready ? desiredExpressSession.available : previousExpressAvailable;
  const expressLoading = desiredExpressSession ? !desiredExpressSession.ready : isExpressRequestLoading;
  useEffect(() => { beginWalletTiming(desiredExpressKey, hasValidAmount); }, [desiredExpressKey, hasValidAmount]);
  useEffect(() => {
    if (hasValidAmount && desiredExpressSession?.ready && desiredExpressSession.available) {
      recordWalletTiming("selection_ready");
    }
  }, [desiredExpressKey, hasValidAmount, desiredExpressSession?.ready, desiredExpressSession?.available]);




  function useMinimumAmount() {

    chooseCustom(

      String(

        Math.max(

          1,

          Math.round(

            minimumCustomAmount /

              getCurrencyMinorUnitFactor(

                currency,

              ),

          ),

        ),

      ),

    );

  }



  async function changeCurrency(

    nextCurrency: Currency,

  ) {

    if (nextCurrency === currency) {

      setCurrencyPickerOpen(false);

      return;

    }



    if (isCurrencySwitching) return;



    setIsCurrencySwitching(true);

    setError("");



    /*

     * Hold the donor's USD value while the

     * currency changes so a preset or a custom

     * amount keeps meaning the same donation.

     */

    const anchorUsdCents =

      selectedPreset !== null

        ? selectedPreset

        : amount > 0

          ? convertCurrencyMinorToUsd(

              amount,

              exchangeRate,

              currency,

            )

          : 0;



    const keepCustomAmount =

      selectedPreset === null;



    try {

      const response =

        await fetch(

          `/api/currency/rate?currency=${nextCurrency}`,

        );



      const data =

        (await response

          .json()

          .catch(() => null)) as

          | {

              currency?: string;

              rate?: number;

            }

          | null;



      const nextRate =

        Number(data?.rate);



      if (

        !response.ok ||

        !Number.isFinite(nextRate) ||

        nextRate <= 0

      ) {

        throw new Error(

          "Invalid exchange rate response",

        );

      }



      persistCurrencyPreference(
        nextCurrency,
      );



      resetCheckoutSession();

      resetExpressCheckout();



      const nextAmount =

        anchorUsdCents > 0

          ? convertUsdToWholeCurrencyMinor(

              anchorUsdCents,

              nextRate,

              nextCurrency,

            )

          : 0;



      setExchangeRateState({

        seed: initialExchangeRate,

        value: nextRate,

      });



      setCurrencyState({

        seed: initialCurrency,

        value: nextCurrency,

      });



      setShowMinimumAmountError(false);



      if (

        keepCustomAmount &&

        anchorUsdCents > 0

      ) {

        const nextMajor =

          Math.max(

            1,

            Math.round(

              nextAmount /

                getCurrencyMinorUnitFactor(

                  nextCurrency,

                ),

            ),

          );



        setCustomAmount(

          String(nextMajor),

        );



        setAmount(

          nextMajor *

            getCurrencyMinorUnitFactor(

              nextCurrency,

            ),

        );

      } else {

        setCustomAmount("");

        setAmount(nextAmount);

      }

    } catch (rateError) {

      console.error(

        "Currency switch failed:",

        rateError,

      );



      setError(

        t.currencyUpdateFailed,

      );

    } finally {

      setIsCurrencySwitching(false);

      setCurrencyPickerOpen(false);

    }

  }



  function resetExpressCheckout() {


    /*

     * Keep the currently visible Express Checkout mounted.

     * The next valid configuration will load in the background.

     *

     * This prevents Apple Pay / Google Pay from disappearing

     * every time the donor changes amount, fee, frequency,

     * or anonymity.

     */

    setExpressLoading(

      true,

    );

  }



  useEffect(() => {

    /*

     * IMPORTANT UX RULE

     * ------------------

     * Never remove the currently visible Express Checkout

     * while a new amount/session is loading.

     *

     * Example:

     * $50 is visible

     * -> donor clicks $100

     * -> $50 wallet buttons stay visually in place

     * -> pointer interaction is blocked

     * -> $100 Stripe session loads invisibly

     * -> once $100 wallet is ready, switch instantly

     *

     * So the donor never sees the wallet area disappear,

     * but Stripe still charges the correct selected amount.

     */

    const shouldLoadExpress =

      step ===

        "amount" ||

      (

        keepExpressVisible &&

        (

          step ===

            "one_time_offer" ||

          step ===

            "donor" ||

          step ===

            "payment"

        )

      );



    if (

      isHostedCheckoutPage ||

      suppressExpressForOneTimeOffer ||

      !shouldLoadExpress ||

      !hasValidAmount

    ) {

      return;

    }



    const existing =

      expressSessions.find(

        (

          session,

        ) =>

          session.key ===

          desiredExpressKey,

      );



    if ((existing && !existing.updating) || amountMutationRef.current) {
      return;
    }



    let cancelled =

      false;



    const controller =

      new AbortController();



    const loadExpressSession = async () => {
          const timingTrace = currentWalletTiming();

          try {
            // Cancelling a fetch cannot cancel a write already received by Stripe.
            // Finish it, record its actual amount, then synchronize the latest input.
            if (amountMutationRef.current) return;
            // Presets can use the same verified in-place update as custom
            // amounts. Keep frequency/currency/fee changes on separate Sessions.
            const reusable = amount >= minimumCustomAmount && failedAmountKeyRef.current !== desiredExpressKey
              ? expressSessions.find((session) =>
              session.reuseKey === expressReuseKey && session.ready && session.available &&
              amountUpdatersRef.current.has(session.sessionId)) : undefined;
            if (reusable) {
              amountMutationRef.current = reusable.sessionId;
              setExpressSessions((current) => current.map((session) => session.sessionId === reusable.sessionId
                ? { ...session, updating: true } : session));
              if (reusable.prefetchResult) reusable.prefetchResult.invalidated = true;
              try {
                await amountUpdatersRef.current.get(reusable.sessionId)!(amount);
                if (mountedExpressRef.current) {
                  setExpressSessions((current) => current.map((session) => session.sessionId === reusable.sessionId
                    ? { ...session, key: desiredExpressKey, updating: false } : session));
                }
              } catch {
                // A failed response/SDK refresh may follow a successful server
                // write. Discard the ambiguous Session and create a fresh one.
                amountUpdatersRef.current.delete(reusable.sessionId);
                recordWalletTiming("amount_sync_failed", timingTrace);
                failedAmountKeyRef.current = desiredExpressKey;
                if (mountedExpressRef.current) {
                  setExpressSessions((current) => current.filter((session) => session.sessionId !== reusable.sessionId));
                }
              } finally {
                amountMutationRef.current = null;
              }
              return;
            }
            recordWalletTiming("session_start", timingTrace);
            setExpressFailureKey("");
            setExpressLoading(

              true,

            );



            const prefetched =

              prefetchedExpress?.[

                frequency

              ];



            let data:

              ExpressPrefetchResult | undefined;



            if (

              prefetched &&

              prefetched.key ===

                desiredExpressKey

            ) {

              data =

                await prefetched.promise.catch(() => undefined);

              if (cancelled || (!active && !data)) return;
              // Never reuse a mutated warm-up under its original amount key.
              if (data?.invalidated) data = undefined;

            }

            // A failed warm-up must not leave the wallet permanently loading.
            if (!data) {

              data = await requestExpressCheckout({
                campaignId: campaign.id,
                campaignSlug: campaign.slug,
                campaignPath: pathname,
                amountCents: amount,
                currency,
                coverFee,
                frequency,
                locale,
                displayPublicly: !isAnonymous,
              }, controller.signal);

            }



            if (

              cancelled

            ) {

              return;

            }



            recordWalletTiming("session_received", timingTrace);
            setExpressSessions(

              (

                current,

              ) => {

                if (

                  current.some(

                    (

                      session,

                    ) =>

                      session.key ===

                      desiredExpressKey,

                  )

                ) {

                  return current;

                }



                /*

                 * Keep a small cache of already-mounted sessions.

                 * This makes switching back to a previous amount

                 * instant as well.

                 */

                const next = [

                  ...current,

                  {

                    key:

                      desiredExpressKey,



                    clientSecret:

                      data.clientSecret,



                    sessionId:

                      data.sessionId,



                    available:

                      false,
                    ready: false,
                    reuseKey: expressReuseKey,
                    prefetchResult: data,
                    updateContext: data.updateContext,
                  },

                ];



                return next.slice(

                  -6,

                );

              },

            );

          } catch (

            expressError

          ) {

            if (

              cancelled ||

              (

                expressError instanceof

                  DOMException &&

                expressError.name ===

                  "AbortError"

              )

            ) {

              return;

            }



            recordWalletTiming("session_failed", timingTrace);
            setExpressFailureKey(desiredExpressKey);
            console.error(

              "Express checkout session failed:",

              expressError,

            );



            setExpressLoading(

              false,

            );

          }

    };

    let pending = true;
    function startExpressLoad() {
      if (!pending || cancelled) return;
      pending = false;
      if (pendingExpressLoadRef.current === startExpressLoad) pendingExpressLoadRef.current = null;
      void loadExpressSession();
    }
    pendingExpressLoadRef.current = startExpressLoad;
    const timeout = window.setTimeout(startExpressLoad,
      customAmount.trim() && failedAmountKeyRef.current !== desiredExpressKey ? 200 : 0);



    return () => {
      pending = false;
      if (pendingExpressLoadRef.current === startExpressLoad) pendingExpressLoadRef.current = null;

      cancelled =

        true;



      window.clearTimeout(

        timeout,

      );



      controller.abort();

    };

  }, [

    active,

    amount,

    campaign.id,

    campaign.slug,

    coverFee,

    currency,

    customAmount,

    desiredExpressKey,

    expressReuseKey,

    expressRetry,

    expressSessions,

    frequency,

    hasValidAmount,

    isAnonymous,

    isHostedCheckoutPage,

    keepExpressVisible,

    locale,

    minimumCustomAmount,

    prefetchedExpress,

    pathname,

    step,

    suppressExpressForOneTimeOffer,

  ]);



  function goToStep(

    nextStep:

      DonationStep,

  ) {

    setStep(

      nextStep,

    );



    onStepChange?.(

      nextStep,

    );



    if (!embedded) {

      window.scrollTo({

        top: 0,

        behavior:

          "smooth",

      });

    }

  }



function resetCheckoutSession() {

  setClientSecret(

    null,

  );



  setSessionId(

    null,

  );



  setCheckoutTotalMinor(

    null,

  );



  embeddedCheckoutAbortControllerRef.current

    ?.abort();



  embeddedCheckoutAbortControllerRef.current =

    null;



  embeddedCheckoutKeyRef.current =

    "";



  embeddedCheckoutPromiseRef.current =

    null;



  paymentReadyRef.current =

    false;



  setIsPaymentReady(

    false,

  );



  paymentReadyResolversRef.current =

    [];

}



  function markPaymentReady() {

    if (

      paymentReadyRef.current

    ) {

      return;

    }



    paymentReadyRef.current =

      true;



    setIsPaymentReady(

      true,

    );



    const resolvers =

      paymentReadyResolversRef.current;



    paymentReadyResolversRef.current =

      [];



    for (

      const resolve

      of resolvers

    ) {

      resolve();

    }

  }



  function getEmbeddedCheckoutKey() {

    return [

      campaign.id,

      frequency,

      amount,

      currency,

      coverFee

        ? "fee"

        : "no-fee",

      locale,

      isAnonymous

        ? "anonymous"

        : "public",

      pathname,

    ].join(

      ":",

    );

  }



  async function ensureEmbeddedCheckoutSession() {

  if (

    isHostedCheckoutPage

  ) {

    throw new Error(

      "Embedded checkout is disabled for this route.",

    );

  }



  const key =

    getEmbeddedCheckoutKey();



  if (

    embeddedCheckoutKeyRef.current ===

      key &&

    clientSecret &&

    sessionId &&

    checkoutTotalMinor !=

      null

  ) {

    return {

      clientSecret,

      sessionId,

      totalAmountMinor:

        checkoutTotalMinor,

      currency,

    };

  }



  if (

    embeddedCheckoutKeyRef.current ===

      key &&

    embeddedCheckoutPromiseRef.current

  ) {

    return embeddedCheckoutPromiseRef.current;

  }



  embeddedCheckoutAbortControllerRef.current

    ?.abort();



  const controller =

    new AbortController();



  embeddedCheckoutAbortControllerRef.current =

    controller;



  paymentReadyRef.current =

    false;



  paymentReadyResolversRef.current =

    [];



  embeddedCheckoutKeyRef.current =

    key;



  setIsPaymentReady(

    false,

  );



  const promise =

    metaCheckoutFetch(

      "/api/stripe/checkout",

      {

        method:

          "POST",



        headers: {

          "Content-Type":

            "application/json",

        },



        signal:

          controller.signal,



        body:

          JSON.stringify(

            {

              campaignId:

                campaign.id,



              campaignSlug:

                campaign.slug,



              campaignPath:

                pathname,



              amountCents:

                amount,



              currency,



              coverFee,



              frequency,



              locale,



              displayPublicly:

                !isAnonymous,

              ...((firstName.trim() || lastName.trim() || email.trim())
                ? {
                    donor: {
                      firstName: firstName.trim(),
                      lastName: lastName.trim(),
                      email: email.trim().toLowerCase(),
                    },
                  }
                : {}),

            },

          ),

      },

    )

      .then(

        async (

          response,

        ) => {

          const data =

            await response.json();



          if (

            !response.ok ||

            !data.clientSecret ||

            !data.sessionId ||

            !Number.isInteger(

              data.totalAmountMinor,

            ) ||

            typeof data.currency !==

              "string"

          ) {

            throw new Error(

              data.error ??

                t.errorCheckout,

            );

          }



          if (

            embeddedCheckoutKeyRef.current !==

            key

          ) {

            throw new DOMException(

              "Checkout configuration changed.",

              "AbortError",

            );

          }



          setClientSecret(

            data.clientSecret,

          );



          setSessionId(

            data.sessionId,

          );



          setCheckoutTotalMinor(

            data.totalAmountMinor,

          );



          if (

            embeddedCheckoutAbortControllerRef.current ===

            controller

          ) {

            embeddedCheckoutAbortControllerRef.current =

              null;

          }



          return {

            clientSecret:

              data.clientSecret as string,



            sessionId:

              data.sessionId as string,



            totalAmountMinor:

              data.totalAmountMinor as number,



            currency:

              data.currency as string,

          };

        },

      )

      .catch(

        (

          checkoutError,

        ) => {

          if (

            embeddedCheckoutKeyRef.current ===

            key

          ) {

            embeddedCheckoutPromiseRef.current =

              null;

          }



          if (

            embeddedCheckoutAbortControllerRef.current ===

            controller

          ) {

            embeddedCheckoutAbortControllerRef.current =

              null;

          }



          throw checkoutError;

        },

      );



  embeddedCheckoutPromiseRef.current =

    promise;



  return promise;

}



  const preloadEmbeddedCheckout = useEffectEvent(() => {
    void ensureEmbeddedCheckoutSession().catch((preloadError) => {
      console.error("Embedded checkout preload failed:", preloadError);
    });
  });

  useEffect(() => {

    if (

      !active ||

      isHostedCheckoutPage ||

      // Let the wallet initialize without a competing card SDK/iframe. Card
      // preparation starts on explicit intent and continues in the donor step.
      step !== "donor" ||

      !hasValidAmount

    ) {

      return;

    }



    const timeout =

      window.setTimeout(

        () => {

          preloadEmbeddedCheckout();

        },

        customAmount.trim()

          ? 450

          : 120,

      );



    return () => {

      window.clearTimeout(

        timeout,

      );

    };

  }, [

    active,

    amount,

    campaign.id,

    campaign.slug,

    coverFee,

    currency,

    customAmount,

    frequency,

    hasValidAmount,

    isAnonymous,

    isHostedCheckoutPage,

    locale,

    pathname,

    step,

  ]);



  function selectAmount(

    amountUsdCents:

      number,

  ) {

    setAmount(

      convertUsdToWholeCurrencyMinor(

        amountUsdCents,

        exchangeRate,

        currency,

      ),

    );



    setSelectedPreset(

      amountUsdCents,

    );



    setCustomAmount(

      "",

    );

    setShowMinimumAmountError(false);



    resetCheckoutSession();

    resetExpressCheckout();



    setError(

      "",

    );

  }



  function chooseCustom(

    raw: string,

  ) {

    setCustomAmount(

      raw,

    );

    setShowMinimumAmountError(false);



    setSelectedPreset(

      null,

    );



    resetCheckoutSession();

    resetExpressCheckout();



    if (

      raw.trim() ===

      ""

    ) {

      setAmount(

        0,

      );



      setError(

        "",

      );



      return;

    }



    const localAmount =

      Number(

        raw,

      );



    if (

      Number.isFinite(

        localAmount,

      ) &&

      localAmount > 0

    ) {

      setAmount(

        normalizeChargeableMinorUnits(

          Math.round(

            localAmount *

              getCurrencyMinorUnitFactor(

                currency,

              ),

          ),

          currency,

        ),

      );



      setError(

        "",

      );

    } else {

      setAmount(

        0,

      );

    }

  }



  function getDonationAttemptKey() {

    return [

      campaign.id,

      campaign.slug,

      pathname,

      email

        .trim()

        .toLowerCase(),

      firstName.trim(),

      lastName.trim(),

      amount,

      currency,

      frequency,

    ].join(

      ":",

    );

  }



  async function ensureDonationAttempt() {

    const normalizedEmail =

      email

        .trim()

        .toLowerCase();



    if (

      !normalizedEmail

    ) {

      return null;

    }



    const key =

      getDonationAttemptKey();



    if (

      donationAttemptIdRef.current &&

      donationAttemptKeyRef.current ===

        key

    ) {

      return donationAttemptIdRef.current;

    }



    const response =

      await fetch(

        "/api/donation-attempt",

        {

          method:

            "POST",

          headers: {

            "Content-Type":

              "application/json",

          },

          body:

            JSON.stringify(

              {

                campaignId:

                  campaign.id,

                campaignSlug:

                  campaign.slug,

                campaignPath:

                  pathname,

                email:

                  normalizedEmail,

                firstName:

                  firstName.trim(),

                lastName:

                  lastName.trim(),

                amountCents:

                  amount,

                currency,

                frequency,

              },

            ),

        },

      );



    const data =

      await response.json();



    if (

      !response.ok ||

      !data.attemptId

    ) {

      throw new Error(

        data.error ??

          "Unable to save donation attempt.",

      );

    }



    donationAttemptIdRef.current =

      data.attemptId;



    donationAttemptKeyRef.current =

      key;



    return data.attemptId as string;

  }



  async function attachDonationAttemptToCheckoutSession(

    donationAttemptId:

      string | null,

    stripeCheckoutSessionId:

      string,

  ) {

    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (

      !donationAttemptId &&
      !trimmedFirstName &&
      !trimmedLastName &&
      !trimmedEmail

    ) {

      return;

    }



    const response =

      await metaCheckoutFetch(

        "/api/donation-attempt",

        {

          method:

            "PATCH",

          headers: {

            "Content-Type":

              "application/json",

          },

          body:

            JSON.stringify(

              {

                ...(donationAttemptId ? { attemptId: donationAttemptId } : {}),

                stripeCheckoutSessionId,

                donor: {
                  firstName: trimmedFirstName,
                  lastName: trimmedLastName,
                  email: trimmedEmail,
                  ...(donorPhone ? { phone: donorPhone } : {}),
                  displayPublicly: !isAnonymous,
                },

              },

            ),

        },

      );



    const data =

      await response.json();



    if (

      !response.ok

    ) {

      throw new Error(

        data.error ??

          "Unable to attach donation attempt to checkout.",

      );

    }

  }



  function continueToDonor() {

    setError(

      "",

    );

    if (customAmountBelowMinimum) {
      setShowMinimumAmountError(true);
      return;
    }



    if (

      !hasValidAmount

    ) {

      setError(

        t.errorSelectAmount,

      );



      return;

    }

    setShowMinimumAmountError(false);



    if (

      isOneTimeUpsellPage &&

      frequency ===

        "one_time"

    ) {

      goToStep(

        "one_time_offer",

      );



      return;

    }



    goToStep(

      "donor",

    );



    if (

      !isHostedCheckoutPage

    ) {

      void ensureEmbeddedCheckoutSession().catch(

  (

    preloadError,

  ) => {

    if (

      isCheckoutAbortError(

        preloadError,

      )

    ) {

      return;

    }



    console.error(

      "Embedded checkout preload failed:",

      preloadError,

    );

  },

);

    }

  }



  async function handleCheckout() {

    setError(

      "",

    );



    const emailPattern =

      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;



    if (

      !isMonthlyInformationOptional

    ) {

      if (

        !namesOptional && !firstName.trim()

      ) {

        setError(

          t.errorFirstName,

        );



        return;

      }



      if (

        !namesOptional && !lastName.trim()

      ) {

        setError(

          t.errorLastName,

        );



        return;

      }



      if (

        !email.trim()

      ) {

        setError(

          t.errorEmail,

        );



        return;

      }



      if (

        !emailPattern.test(

          email.trim(),

        )

      ) {

        setError(

          t.errorValidEmail,

        );



        return;

      }

    } else if (

      email.trim() &&

      !emailPattern.test(

        email.trim(),

      )

    ) {

      setError(

        t.errorValidEmail,

      );



      return;

    }



    if (!isValidOptionalDonorPhone(donorPhone)) {
      setError(t.errorValidPhone);
      return;
    }

    if (

      !hasValidAmount

    ) {

      setError(

        t.errorValidAmount,

      );



      return;

    }



    try {

      setIsLoading(

        true,

      );



      if (

        isHostedCheckoutPage

      ) {

        const donationAttemptId =

          isAkramDirectPage ? null : await ensureDonationAttempt();



        const donor = { firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), ...(donorPhone ? { phone: donorPhone } : {}), displayPublicly: !isAnonymous };
        const selectionKey = JSON.stringify([getDonationAttemptKey(), donor.firstName, donor.lastName, donorPhone, coverFee, locale, isAnonymous]);
        if (isAkramDirectPage && hostedCheckoutRequestRef.current?.key !== selectionKey) {
          hostedCheckoutRequestRef.current = { key: selectionKey, id: crypto.randomUUID() };
        }
        const { response, data } = await requestHostedCheckout({
          campaignId: campaign.id, campaignSlug: campaign.slug, campaignPath: pathname,
          donationAttemptId, prepareDonationAttempt: isAkramDirectPage,
          checkoutRequestId: isAkramDirectPage ? hostedCheckoutRequestRef.current?.id : undefined,
          amountCents: amount, currency, coverFee, frequency, locale,
          displayPublicly: !isAnonymous, donor,
        }, isAkramDirectPage ? { timeoutMs: 30_000, message: t.errorCheckoutTimeout, responseErrorMessage: t.errorCheckout } : undefined);
        if (isAkramDirectPage && !response.ok) hostedCheckoutRequestRef.current = null;

        if (

          !response.ok ||

          typeof data.url !== "string" ||

          typeof data.sessionId !== "string" ||

          typeof data.totalAmountMinor !== "number" ||

          !Number.isInteger(

            data.totalAmountMinor,

          ) ||

          typeof data.currency !==

            "string"

        ) {

          throw new Error(

            data.error ??

              t.errorCheckout,

          );

        }



        if (

          typeof window !==

            "undefined" &&

          typeof window.fbq ===

            "function"

        ) {

          window.fbq(

            "track",

            "InitiateCheckout",

            {

              value:

                toMajorUnits(

                  data.totalAmountMinor,

                  currency,

                ),



              currency:

                data.currency,



              content_name:

                "Donation",



              content_category:

                frequency ===

                "monthly"

                  ? "Monthly donation"

                  : "One-time donation",

            },

          );

        }



        window.location.assign(

          data.url,

        );



        return;

      }



      const data =

        await ensureEmbeddedCheckoutSession();



      /*
       * The embedded Stripe Payment Element is preloaded while the
       * donor is filling in their information. Do not make the donor
       * wait for Supabase / Stripe metadata bookkeeping after clicking
       * Continue.
       *
       * The Continue button is disabled until markPaymentReady() fires,
       * so this guard should only protect against an unexpected race.
       */
      if (

        !paymentReadyRef.current

      ) {

        throw new Error(

          "Secure payment is still preparing. Please try again.",

        );

      }



      if (

        typeof window !==

          "undefined" &&

        typeof window.fbq ===

          "function"

      ) {

        window.fbq(

          "track",

          "InitiateCheckout",

          {

            value:

              toMajorUnits(

                data.totalAmountMinor,

                currency,

              ),



            currency:

              data.currency,



            content_name:

              "Donation",



            content_category:

              frequency ===

              "monthly"

                ? "Monthly donation"

                : "One-time donation",

          },

        );

      }



      /*
       * Switch to the payment step immediately.
       * From the donor's perspective, Continue now opens Card Payment
       * without waiting for donation_attempt creation/attachment.
       */
      goToStep(

        "payment",

      );



      setIsLoading(

        false,

      );



      /*
       * Abandoned-donation bookkeeping is intentionally non-blocking.
       *
       * This keeps the existing abandoned-email flow, but database and
       * Stripe metadata work no longer delays the payment UI.
       */
      void ensureDonationAttempt()

        .catch(
          (
            attemptError,
          ) => {
            console.error(
              "Unable to save donation attempt in background:",
              attemptError,
            );
            return null;
          },
        )

        .then(

          async (

            donationAttemptId,

          ) => {

            await attachDonationAttemptToCheckoutSession(

              donationAttemptId,

              data.sessionId,

            );

          },

        )

        .catch(

          (

            attemptError,

          ) => {

            console.error(

              "Unable to attach donation attempt in background:",

              attemptError,

            );

          },

        );



      return;

    } catch (

  checkoutError

) {

  if (

    isCheckoutAbortError(

      checkoutError,

    )

  ) {

    setIsLoading(

      false,

    );



    return;

  }



  console.error(

    "Checkout failed:",

    checkoutError,

  );



      setError(

        checkoutError instanceof

          Error

          ? checkoutError.message

          : t.errorCheckout,

      );



      setIsLoading(

        false,

      );

    }

  }



  function renderExpressCheckout(

    showDivider = true,

  ) {

    if (

      isHostedCheckoutPage ||

      suppressExpressForOneTimeOffer

    ) {

      return null;

    }



    return (

          <div
            aria-hidden={!hasValidAmount}
            inert={!hasValidAmount}
            className={`mt-4 ${hasValidAmount ? "" : "h-0 overflow-hidden opacity-0 pointer-events-none"}`}

          >

            <div
              aria-busy={hasValidAmount && expressLoading}

              className={`relative ${expressLoading ? "min-h-[88px]" : "min-h-[48px]"}`}

            >

              {expressSessions.map(

                (

                  session,

                ) => {

                  const isActive =

                    session.key ===

                    activeExpressKey;



                  const isTarget =

                    session.key ===

                    desiredExpressKey;

                  const canPay = hasValidAmount && isActive && isTarget && session.ready && session.available && !session.updating;



                  return (

                    <div
                      inert={!canPay}
                      aria-hidden={!canPay}

                      key={

                        session.clientSecret

                      }

                      className={`

                        ${

                          canPay

                            ? "relative z-[2] opacity-100"

                            : isTarget

                              ? "absolute inset-0 z-[1] opacity-0 pointer-events-none"

                              : "absolute inset-0 z-0 opacity-0 pointer-events-none"

                        }

                      `}

                    >

                      <DonationExpressCheckout
                        enabled={canPay}
                        updateContext={session.updateContext}
                        onAmountUpdater={(update) => { amountUpdatersRef.current.set(session.sessionId, update); }}

                        clientSecret={

                          session.clientSecret

                        }

                        locale={

                          locale

                        }

                        onExpressConfirm={

                          () => {

                            if (

                              typeof window ===

                                "undefined" ||

                              typeof window.fbq !==

                                "function"

                            ) {

                              return;

                            }



                            const storageKey =

                              `meta-initiate-checkout-${session.sessionId}`;



                            if (

                              window.sessionStorage.getItem(

                                storageKey,

                              )

                            ) {

                              return;

                            }



                            window.fbq(

                              "track",

                              "InitiateCheckout",

                              {

                                value:

                                  toMajorUnits(

                                    total,

                                    currency,

                                  ),



                                currency,



                                content_name:

                                  "Donation",



                                content_category:

                                  frequency ===

                                  "monthly"

                                    ? "Monthly donation"

                                    : "One-time donation",



                                checkout_method:

                                  "express",

                              },

                            );



                            window.sessionStorage.setItem(

                              storageKey,

                              "1",

                            );

                          }

                        }



                        beforeConfirm={

                          async () => {

                            /*
                             * Express Checkout can be used directly
                             * from the Amount step, before our own
                             * donor-information form has an email.
                             *
                             * In that case Stripe/Apple Pay/Google Pay
                             * will collect the contact email itself, so
                             * skip abandoned-attempt bookkeeping here.
                             */
                            const normalizedEmail =

                              email
                                .trim()
                                .toLowerCase();



                            const emailPattern =

                              /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;



                            if (

                              !normalizedEmail ||

                              !emailPattern.test(

                                normalizedEmail,

                              )

                            ) {

                              return;

                            }



                            const attemptId =

                              await ensureDonationAttempt();



                            await attachDonationAttemptToCheckoutSession(

                              attemptId,

                              session.sessionId,

                            );

                          }

                        }

                        onAvailabilityChange={(

                          available,

                        ) => {

                          setExpressSessions(

                            (

                              current,

                            ) =>

                              current.map(

                                (

                                  item,

                                ) =>

                                  item.key ===

                                  session.key

                                    ? {

                                        ...item,

                                        available,
                                        ready: true,

                                      }

                                    : item,

                              ),

                          );



                          if (

                            available &&

                            session.key ===

                              desiredExpressKey

                          ) {

                            setActiveExpressKey(

                              session.key,

                            );



                            setExpressAvailable(

                              true,

                            );



                            setExpressLoading(

                              false,

                            );

                          }

                        }}

                        onError={(

                          message,

                        ) => {

                          setError(

                            message,

                          );

                        }}

                      />

                    </div>

                  );

                },

              )}



              {hasValidAmount && expressLoading && (
                <WalletLoadingStatus key={desiredExpressKey} locale={locale} platform={walletPlatform} updating={!!previousActiveExpressKey} />
              )}
            </div>

            {hasValidAmount && !expressLoading && expressFailureKey === desiredExpressKey && (
              <div className="mt-2 text-center text-xs leading-5 text-[#56675e]">
                <p role="status">{t.walletLoadFailed}</p>
                <button type="button" className="min-h-[44px] px-3 font-semibold underline underline-offset-2"
                  onClick={() => { setExpressFailureKey(""); setExpressRetry((current) => current + 1); }}>
                  {t.retryWallet}
                </button>
              </div>
            )}



            {frequency === "monthly" && hasValidAmount && !expressLoading && expressAvailable && (
              // Stripe's own reuse-agreement text is hidden on monthly
              // sessions, so wallet donors see this authorization instead.
              <p className="mt-2 text-center text-[12px] leading-5 text-[#56675e]">
                {getMonthlyAuthorizationText(locale, formatMoney(total, currency, locale))}
              </p>
            )}
            <WalletDiagnostics />

            {showDivider &&

              expressAvailable && (

              <div

                dir="ltr"

                className="

                  my-4

                  flex

                  items-center

                  gap-2

                "

              >

                <span

                  className="

                    h-px

                    min-w-0

                    flex-1

                    bg-[#dfe4e0]

                  "

                />



                <span

                  className="

                    shrink-0

                    text-[12px]

                    font-medium

                    lowercase

                    text-[#68726c]

                  "

                >

                  or

                </span>



                <div
  className="
    flex
    shrink-0
    items-center
    text-[#5f6964]
  "
>
  <span
    className="
      inline-flex
      items-center
      gap-1.5
      px-2
      text-[12px]
      font-medium
    "
  >
    <CreditCard
      aria-hidden="true"
      className="size-4"
    />

    Card
  </span>
</div>



                <span

                  className="

                    h-px

                    min-w-0

                    flex-1

                    bg-[#dfe4e0]

                  "

                />

              </div>

            )}

          </div>
    );

  }



  // =========================================================

  // ONE-TIME -> MONTHLY OFFER

  // =========================================================



  if (

    step ===

      "one_time_offer"

  ) {

    return (

      <section

        dir={

          locale ===

          "ar"

            ? "rtl"

            : "ltr"

        }

      >

        <button

          type="button"

          onClick={() => {

            setError(

              "",

            );



            goToStep(

              "amount",

            );

          }}

          className="

            inline-flex

            min-h-[30px]

            items-center

            gap-1.5

            text-[13px]

            font-medium

            text-[#56675e]

          "

        >

          <ArrowLeft

            aria-hidden="true"

            className="size-3.5"

          />



          {

            t.back

          }

        </button>



        <div className="mt-2">

          <h3

            className="

              text-[18px]

              font-bold

              leading-[1.25]

              tracking-[-0.02em]

              text-[#12233d]

            "

          >

            {

              oneTimeOfferCopy.heading

            }

          </h3>



          <p

            className="

              mt-1.5

              text-[13px]

              leading-5

              text-[#68736d]

            "

          >

            {

              oneTimeOfferCopy.intro

            }

          </p>

        </div>



        {keepExpressVisible && (

          <div

            className="

              mt-4

            "

          >

            <p

              className="

                mb-2

                text-[11px]

                font-medium

                leading-4

                text-[#68736d]

              "

            >

              {locale === "fr"

                ? `Ou finalisez maintenant votre don unique de ${formatMoney(

                    amount,

                    currency,

                    locale,

                    {

                      hideZeroDecimals:

                        true,

                    },

                  )}`

                : locale === "de"

                  ? `Oder schließen Sie jetzt Ihre einmalige Spende von ${formatMoney(

                      amount,

                      currency,

                      locale,

                      {

                        hideZeroDecimals:

                          true,

                      },

                    )} ab`

                  : locale === "es"

                    ? `O completa ahora tu donación única de ${formatMoney(

                        amount,

                        currency,

                        locale,

                        {

                          hideZeroDecimals:

                            true,

                        },

                      )}`

                    : locale === "ar"

                      ? `أو أكمل الآن تبرعك لمرة واحدة بقيمة ${formatMoney(

                          amount,

                          currency,

                          locale,

                          {

                            hideZeroDecimals:

                              true,

                          },

                        )}`

                      : `Or complete your ${formatMoney(

                          amount,

                          currency,

                          locale,

                          {

                            hideZeroDecimals:

                              true,

                          },

                        )} one-time gift now`}

            </p>



            {renderExpressCheckout()}

          </div>

        )}



        <button

          type="button"

          onClick={() => {

            setFrequency(

              "monthly",

            );



            setAmount(

              suggestedMonthlyAmount,

            );



            setSelectedPreset(

              null,

            );



            setCustomAmount(

              "",

            );



            resetCheckoutSession();

            resetExpressCheckout();



            setError(

              "",

            );



            goToStep(

              "donor",

            );

          }}

          className="

            relative

            mt-5

            flex

            w-full

            items-center

            gap-3

            rounded-[18px]

            border-2

            border-[#1f6a47]

            bg-[#f4faef]

            px-4

            py-4

            text-left

            shadow-[0_8px_22px_rgba(31,106,71,.08)]

            transition

            hover:bg-[#eef8e8]

            active:scale-[0.995]

          "

        >

          <span

            className="

              absolute

              -top-3

              right-3

              rounded-full

              bg-[#1f6a47]

              px-3

              py-1

              text-[10px]

              font-extrabold

              uppercase

              tracking-[0.04em]

              text-white

            "

          >

            {

              oneTimeOfferCopy.recommended

            }

          </span>



          <span

            className="

              grid

              size-12

              shrink-0

              place-items-center

              rounded-[14px]

              bg-white

              text-[#1f6a47]

              shadow-sm

            "

          >

            <CalendarHeart

              aria-hidden="true"

              className="size-7"

            />

          </span>



          <span className="min-w-0 flex-1">

            <strong

              className="

                block

                text-[18px]

                font-extrabold

                leading-[1.15]

                text-[#1f5f42]

              "

            >

              {

                oneTimeOfferCopy.monthlyTitle

              }

            </strong>



            <span

              className="

                mt-1

                block

                text-[12px]

                leading-4

                text-[#68766e]

              "

            >

              {

                oneTimeOfferCopy.monthlyDescription

              }

            </span>

          </span>



          <span

            className="

              grid

              size-10

              shrink-0

              place-items-center

              rounded-full

              bg-[#1f6a47]

              text-white

            "

          >

            <ArrowRight

              aria-hidden="true"

              className="size-5"

            />

          </span>

        </button>



        <button

          type="button"

          onClick={() => {

            setError(

              "",

            );



            goToStep(

              "donor",

            );

          }}

          className="

            mt-3

            flex

            w-full

            items-center

            gap-3

            rounded-[18px]

            border

            border-[#dfe4de]

            bg-white

            px-4

            py-4

            text-left

            transition

            hover:border-[#b9c4bc]

            hover:bg-[#fbfcfa]

            active:scale-[0.995]

          "

        >

          <span

            className="

              grid

              size-12

              shrink-0

              place-items-center

              rounded-[14px]

              bg-[#f7f7f4]

              text-[#202a25]

            "

          >

            <Gift

              aria-hidden="true"

              className="size-7"

            />

          </span>



          <span className="min-w-0 flex-1">

            <strong

              className="

                block

                text-[17px]

                font-extrabold

                leading-[1.15]

                text-[#12233d]

              "

            >

              {

                oneTimeOfferCopy.oneTimeTitle

              }

            </strong>



            <span

              className="

                mt-1

                block

                text-[12px]

                leading-4

                text-[#68736d]

              "

            >

              {

                oneTimeOfferCopy.oneTimeDescription

              }

            </span>

          </span>



          <span

            className="

              grid

              size-10

              shrink-0

              place-items-center

              rounded-full

              bg-[#f7f7f4]

              text-[#17231d]

            "

          >

            <ArrowRight

              aria-hidden="true"

              className="size-5"

            />

          </span>

        </button>



        <div

          className="

            mt-5

            grid

            grid-cols-3

            divide-x

            divide-[#e5e9e5]

            border-y

            border-[#edf0ed]

            py-4

          "

        >

          <div

            className="

              px-2

              text-center

            "

          >

            <Users

              aria-hidden="true"

              className="mx-auto size-5 text-[#1f6a47]"

            />



            <p

              className="

                mt-1.5

                text-[10px]

                leading-3.5

                text-[#68736d]

              "

            >

              {

                oneTimeOfferCopy.benefitOne

              }

            </p>

          </div>



          <div

            className="

              px-2

              text-center

            "

          >

            <Heart

              aria-hidden="true"

              className="mx-auto size-5 text-[#1f6a47]"

            />



            <p

              className="

                mt-1.5

                text-[10px]

                leading-3.5

                text-[#68736d]

              "

            >

              {

                oneTimeOfferCopy.benefitTwo

              }

            </p>

          </div>



          <div

            className="

              px-2

              text-center

            "

          >

            <ShieldCheck

              aria-hidden="true"

              className="mx-auto size-5 text-[#1f6a47]"

            />



            <p

              className="

                mt-1.5

                text-[10px]

                leading-3.5

                text-[#68736d]

              "

            >

              {

                oneTimeOfferCopy.benefitThree

              }

            </p>

          </div>

        </div>



        <div

          className="

            mt-4

            flex

            items-center

            justify-center

            gap-2

            rounded-[12px]

            bg-[#f8f9f7]

            px-3

            py-3

            text-center

            text-[10px]

            leading-4

            text-[#68736d]

          "

        >

          <LockKeyhole

            aria-hidden="true"

            className="size-3.5 shrink-0 text-[#177052]"

          />



          <span>

            {

              oneTimeOfferCopy.secure

            }

          </span>

        </div>

      </section>

    );

  }



  // =========================================================

  // PAYMENT STEP

  // =========================================================



  if (

    step ===

      "payment" &&

    clientSecret &&

    sessionId &&

    checkoutTotalMinor != null

  ) {

    return (

      <section

        dir={

          locale ===

          "ar"

            ? "rtl"

            : "ltr"

        }

      >

        {keepExpressVisible &&

          renderExpressCheckout()}



        <DonationPayment
          frequency={frequency}

          email={email}

          key={

            sessionId

          }

          clientSecret={

            clientSecret

          }

          locale={

            locale

          }

          amountLabel={

            formatMoney(

              checkoutTotalMinor,

              currency,

              locale,

            )

          }

          onReady={

            markPaymentReady

          }

          onBack={() => {

            setError(

              "",

            );



            goToStep(

              "donor",

            );

          }}

        />

      </section>

    );

  }



  // =========================================================

  // AMOUNT STEP

  // =========================================================



  if (

    step ===

    "amount"

  ) {

    return (

      <section

        dir={

          locale ===

          "ar"

            ? "rtl"

            : "ltr"

        }

      >

        <fieldset

          className={`

            grid

            ${monthlyOnly ? "grid-cols-1" : "grid-cols-2"}

            gap-1

            rounded-[13px]

            bg-[#eef1ea]

            p-1

          `}

        >

          <legend className="sr-only">

            {

              t.donationFrequency

            }

          </legend>



          {(

            (monthlyOnly ? ["monthly"] : [

              "monthly",

              "one_time",

            ]) as DonationFrequency[]

          ).map(

            (

              value,

            ) => (

              <label

                key={

                  value

                }

                className="

                  cursor-pointer

                "

              >

                <input

                  className="

                    peer

                    sr-only

                  "

                  type="radio"

                  name="frequency"

                  value={

                    value

                  }

                  checked={

                    frequency ===

                    value

                  }

                  onChange={() => {

                    setFrequency(

                      value,

                    );



                    const nextFrequencyOptions =

                      campaign.donationOptions.filter(

                        (

                          option,

                        ) =>

                          option.frequency ===

                          value,

                      );



                    const nextAvailableOptions =

                      nextFrequencyOptions.length >

                      0

                        ? nextFrequencyOptions

                        : campaign.donationOptions;



                    const nextDefaultOption =

                      nextAvailableOptions.find(

                        (

                          option,

                        ) =>

                          option.featured,

                      ) ??

                      nextAvailableOptions[0];



                    if (

                      nextDefaultOption

                    ) {

                      setAmount(

                        convertUsdToCurrencyMinor(

                          nextDefaultOption.amountUsd,

                          exchangeRate,

                          currency,

                        ),

                      );



                      setSelectedPreset(

                        nextDefaultOption.amountUsd,

                      );



                      setCustomAmount(

                        "",

                      );

                    }



                    resetCheckoutSession();

                    resetExpressCheckout();

                    setShowMinimumAmountError(false);



                    setError(

                      "",

                    );

                  }}

                />



                <span

                  className={`

                    flex

                    min-h-[42px]

                    peer-focus-visible:outline

                    peer-focus-visible:outline-2

                    peer-focus-visible:outline-offset-2

                    items-center

                    justify-center

                    gap-2

                    rounded-[10px]

                    px-3

                    text-[13px]

                    font-semibold

                    transition



                    ${

                      frequency ===

                      value

                        ? "bg-white text-[#173e2a] shadow-sm"

                        : "text-[#6d766f]"

                    }

                  `}

                >

                  {value ===

                    "monthly" && (

                    <Heart

                      aria-hidden="true"

                      className="

                        size-3.5

                        fill-current

                      "

                    />

                  )}



                  {value ===

                  "one_time"

                    ? t.giveOnce

                    : t.monthly}

                </span>

              </label>

            ),

          )}

        </fieldset>



        <div

          className="

            mt-4

            flex

            items-center

            justify-between

            gap-3

          "

        >

          <h2

            className="

              text-[16px]

              font-bold

              text-[#171717]

            "

          >

            {

              t.chooseYourGift

            }

          </h2>



          <CurrencyChipButton

            currency={currency}

            locale={locale}

            onClick={() => setCurrencyPickerOpen(true)}

          />

        </div>




        <fieldset

          className="

            mt-3

            grid

            grid-cols-3

            gap-2

          "

        >

          <legend className="sr-only">

            {

              t.donationAmount

            }

          </legend>



          {donationOptions.map(

            (

              option,

            ) => {

              const selected =

                selectedPreset ===

                option.amountUsd;

              const presetAmount =

                formatMoney(

                  convertUsdToWholeCurrencyMinor(

                    option

                      .amountUsd,

                    exchangeRate,

                    currency,

                  ),

                  currency,

                  locale,

                  {

                    hideZeroDecimals:

                      true,

                    currencyDisplay:

                      "narrowSymbol",

                  },

                );

              const presetCaption =

                option

                  .impactText ||

                (option.featured

                  ? t.recommended

                  : "");

              const presetCaptionId =

                `preset-caption-${option.frequency}-${option.amountUsd}`;



              return (

                <label

                  key={

                    option

                      .amountUsd

                  }

                  className="

                    min-w-0

                    cursor-pointer

                  "

                >

                  <input

                    type="radio"

                    name="amount"

                    className="

                      peer

                      sr-only

                    "

                    checked={

                      selected

                    }

                    aria-label={

                      option

                        .featured

                        ? `${presetAmount} ${t.recommended}`

                        : presetAmount

                    }

                    aria-describedby={

                      option

                        .impactText

                        ? presetCaptionId

                        : undefined

                    }

                    onChange={() =>

                      selectAmount(

                        option

                          .amountUsd,

                      )

                    }

                  />



                  <span

                    className="

                      relative

                      flex

                      min-h-[64px]

                      items-center

                      justify-center

                      rounded-[12px]

                      border

                      border-[#d5d8d2]

                      bg-white

                      px-1.5

                      py-2

                      text-center

                      transition



                      hover:border-[#78947f]



                      peer-checked:border-[#1f6a47]

                      peer-checked:bg-[#f4faef]

                      peer-checked:ring-1

                      peer-checked:ring-[#1f6a47]

                    "

                  >

                    <span>

                      <strong

                        className="

                          block

                          whitespace-nowrap

                          text-[18px]

                          font-extrabold

                          leading-none

                          text-[#161616]

                        "

                      >

                        {presetAmount}

                      </strong>



                      {presetCaption && (

                        <small

                          id={presetCaptionId}

                          className={`

                            mt-1

                            block

                            text-[9px]

                            leading-[1.15]

                            ${

                              option

                                .impactText

                                ? "font-semibold text-[#5b6b60]"

                                : "whitespace-nowrap font-bold text-[#1d6b46]"

                            }

                          `}

                        >

                          {presetCaption}

                        </small>

                      )}

                    </span>



                    {selected && (

                      <span

                        className="

                          absolute

                          right-1.5

                          top-1.5

                          grid

                          size-[14px]

                          place-items-center

                          rounded-full

                          bg-[#1f6a47]

                          text-white

                        "

                      >

                        <Check

                          aria-hidden="true"

                          className="size-[9px]"

                        />

                      </span>

                    )}

                  </span>

                </label>

              );

            },

          )}

        </fieldset>



        <div

          className="

            mt-3

            flex

            min-h-[48px]

            items-center

            rounded-[12px]

            border

            border-[#cfd5cf]

            bg-white

            px-3

            transition

            focus-within:border-[#1f6a47]

            focus-within:ring-1

            focus-within:ring-[#1f6a47]

          "

        >


          <span

            className="

              font-semibold

              text-[#657069]

            "

          >

            {

              currencySymbol

            }

          </span>



          <input

            type="number"

            min={

              minimumCustomAmount /

              getCurrencyMinorUnitFactor(

                currency,

              )

            }

            step={

              getCurrencyChargeStep(

                currency,

              ) /

              getCurrencyMinorUnitFactor(

                currency,

              )

            }

            inputMode="decimal"

            aria-label={

              t.donationAmount

            }

            placeholder={

              t.enterAmount

            }

            value={

              !isAmountFieldFocused &&

              isAkramShakeUpsellPage &&

              selectedPreset !== null

                ? String(

                    toMajorUnits(

                      amount,

                      currency,

                    ),

                  )

                : customAmount

            }

            onChange={(

              event,

            ) =>

              chooseCustom(

                event.target

                  .value,

              )

            }

            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                continueToDonor();
              }
            }}

            onFocus={() =>
              setAmountFieldFocused(
                true,
              )
            }
            onBlur={() => {
              setAmountFieldFocused(
                false,
              );
              pendingExpressLoadRef.current?.();
            }}

            className="

              min-w-0

              flex-1

              bg-transparent

              px-2.5

              py-2

              text-[14px]

              text-[#182136]

              outline-none



              placeholder:text-[#9aa29d]

            "

          />



          <CurrencyChipButton

            currency={currency}

            locale={locale}

            variant="ghost"

            onClick={() => setCurrencyPickerOpen(true)}

          />

        </div>




        {(customAmountBelowMinimum ||

          showMinimumAmountError) && (

            <div

              role="alert"

              className="

                mt-1.5

                flex

                flex-wrap

                items-center

                gap-x-2

                gap-y-1

                text-[11px]

                leading-4

                text-red-600

              "

            >

              <span>

                {getMinimumCustomAmountText(

                  locale,

                  minimumCustomAmountLabel,

                )}

              </span>



              {!isCurrencySwitching && (

                <button

                  type="button"

                  onClick={useMinimumAmount}

                  className="

                    rounded-full

                    bg-red-50

                    px-2

                    py-0.5

                    font-bold

                    text-red-700

                    transition

                    hover:bg-red-100

                    focus-visible:outline-2

                    focus-visible:outline-offset-2

                    focus-visible:outline-red-500

                  "

                >

                  {t.useMinimumAmount.replace("{amount}", minimumCustomAmountLabel)}

                </button>

              )}

            </div>

          )}




        {amount > 0 && (

          <div

            className="

              mt-3

              flex

              items-center

              justify-between

              border-t

              border-[#e7eae6]

              pt-3

            "

          >

            <span

              className="

                text-[13px]

                font-semibold

                text-[#4f5d55]

              "

            >

              {frequency === "monthly"

                ? t.totalPerMonth

                : t.total}

            </span>



            <strong

              className="

                text-[15px]

                text-[#12233d]

              "

            >

              {formatMoney(

                displayTotal,

                currency,

                locale,

                {

                  hideZeroDecimals: true,

                  currencyDisplay: "narrowSymbol",

                },

              )}

            </strong>

          </div>

        )}




        <CurrencyPickerSheet

          open={isCurrencyPickerOpen}

          currency={currency}

          locale={locale}

          pending={isCurrencySwitching}

          onSelect={changeCurrency}

          onClose={() => setCurrencyPickerOpen(false)}

        />



        {renderExpressCheckout()}





        {error && (

          <p

            role="alert"

            className="

              mt-2

              rounded-lg

              bg-red-50

              px-3

              py-2

              text-[12px]

              text-red-700

            "

          >

            {

              error

            }

          </p>

        )}



        <button

          type="button"

          disabled={

            !canAttemptAmountSubmit

          }

          onClick={

            continueToDonor

          }

          className="

            group

            mt-3

            flex

            min-h-[50px]

            w-full

            items-center

            justify-center

            gap-2

            rounded-[14px]

            bg-[#24543d]

            px-4

            text-[15px]

            font-bold

            text-white

            shadow-[0_7px_18px_rgba(36,84,61,.18)]

            transition



            hover:bg-[#1f4d38]



            disabled:cursor-not-allowed

            disabled:bg-[#eef1ed]

            disabled:text-[#a0a8a2]

            disabled:shadow-none

          "

        >

          {showButtonAmount && isAkramDirectPage && <CardApplePayIcons />}
          <span className={isAkramDirectPage ? "min-w-0 flex-1 text-center text-[13px] leading-snug sm:text-[15px]" : undefined}>
          {showButtonAmount && isAkramDirectPage
            ? t.payWithCardOrApplePay.replace("{amount}", formatMoney(buttonTotal, currency, locale, { hideZeroDecimals: true, currencyDisplay: "narrowSymbol" }))
            : showButtonAmount
  ? `${locale === "fr"
      ? "Payer"
      : locale === "de"
        ? "Zahlen"
        : locale === "es"
          ? "Pagar"
          : locale === "ar"
            ? "الدفع"
            : "Pay"
    } ${formatMoney(
      buttonTotal,
      currency,
      locale,
      {
        hideZeroDecimals: true,
        currencyDisplay: "narrowSymbol",

      },
    )} ${
      locale === "fr"
        ? "par carte"
        : locale === "de"
          ? "mit Karte"
          : locale === "es"
            ? "con tarjeta"
            : locale === "ar"
              ? "بالبطاقة"
              : "by Card"
    }`
  : t.selectAmountToContinue}
          </span>



          {showButtonAmount && (

            <ArrowRight

              aria-hidden="true"

              className={isAkramDirectPage ? "size-4 shrink-0 rtl:rotate-180" : "size-4"}

            />

          )}

        </button>



        <SecureText>

          {

            isAkramDirectPage ? t.securePaymentThroughStripe : t.securePaymentByStripe

          }

        </SecureText>

        {frequency === "one_time" && hasValidAmount && isCryptoDonationEnabled() && (
          <>
            <button
              type="button"
              onClick={() => setIsCryptoOpen(true)}
              className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#24543d] bg-white px-4 text-[14px] font-bold text-[#24543d] transition hover:bg-[#f2f7f3]"
            >
              <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[#f0b90b] text-[11px] font-black text-[#1e2329]">₿</span>
              {getCryptoButtonLabel(locale)}
            </button>
            <CryptoDonationModal
              open={isCryptoOpen}
              onClose={() => setIsCryptoOpen(false)}
              amountMinor={buttonTotal}
              currency={currency}
              exchangeRate={exchangeRate}
              locale={locale}
            />
          </>
        )}

        {!isHostedCheckoutPage &&

          clientSecret &&

          sessionId &&

          checkoutTotalMinor != null && (

            <DonationPayment
              frequency={frequency}

              email={email}

              key={

                sessionId

              }

              clientSecret={

                clientSecret

              }

              locale={

                locale

              }

              amountLabel={

                formatMoney(

                  checkoutTotalMinor,

                  currency,

                  locale,

                )

              }

              onReady={

                markPaymentReady

              }

              onBack={() => {}}

              preloadOnly

            />

          )}



      </section>

    );

  }



  // =========================================================

  // DONOR STEP

  // =========================================================



  return (

    <section

      dir={

        locale ===

        "ar"

          ? "rtl"

          : "ltr"

      }

    >

      <button

        type="button"

        disabled={

          isLoading

        }

        onClick={() => {

          setError(

            "",

          );



          resetCheckoutSession();



          goToStep(

            "amount",

          );

        }}

        className="

          inline-flex

          min-h-[30px]

          items-center

          gap-1.5

          text-[13px]

          font-medium

          text-[#56675e]



          disabled:opacity-50

        "

      >

        <ArrowLeft

          aria-hidden="true"

          className="size-3.5"

        />



        {

          t.back

        }

      </button>



      <div className="mt-1">

        <h2

          className="

            text-[22px]

            font-bold

            tracking-[-0.025em]

            text-[#161616]

          "

        >

          {

            t.yourInformation

          }

        </h2>



        <p

          className="

            mt-1

            text-[12px]

            leading-4

            text-[#66736b]

          "

        >

          {isMonthlyInformationOptional

            ? getMonthlyOptionalInformationText(

                locale,

              )

            : namesOptional ? t.optionalDonorNamesHint : t.enterDetails}

        </p>

      </div>



      {keepExpressVisible &&

        renderExpressCheckout()}



      <div

        className="

          mt-4

          grid

          grid-cols-2

          gap-2.5

        "

      >

        <FormField

          label={

            t.firstName

          }

          name="firstName"
          placeholder={areDonorNamesOptional(pathname, frequency) ? t.optionalFieldPlaceholder : undefined}

          autoComplete="given-name"

          value={

            firstName

          }

          onChange={

            setFirstName

          }

          disabled={

            isLoading

          }

          required={

            !namesOptional

          }

        />



        <FormField

          label={

            t.lastName

          }

          name="lastName"
          placeholder={areDonorNamesOptional(pathname, frequency) ? t.optionalFieldPlaceholder : undefined}

          autoComplete="family-name"

          value={

            lastName

          }

          onChange={

            setLastName

          }

          disabled={

            isLoading

          }

          required={

            !namesOptional

          }

        />

      </div>



      <div className="mt-3">

        <FormField

          label={

            t.emailAddress

          }

          name="email"

          type="email"

          autoComplete="email"

          value={

            email

          }

          onChange={

            setEmail

          }

          disabled={

            isLoading

          }

          required={

            !isMonthlyInformationOptional

          }

        />

      </div>

      <div className="mt-3">
        <PhoneField
          label={t.phoneNumber}
          countryLabel={t.phoneCountryCode}
          placeholder={t.phonePlaceholder}
          locale={locale}
          country={phoneCountry}
          onCountryChange={(country: string) => {
            phoneCountryChosenRef.current = true;
            setPhoneCountry(country);
          }}
          value={phone}
          onChange={setPhone}
          disabled={isLoading}
        />
      </div>



      <div

        className="

          mt-4

          flex

          min-h-[48px]

          items-center

          justify-between

          gap-3

          rounded-[12px]

          border

          border-[#dfe4de]

          bg-[#fbfcf9]

          px-3

        "

      >

        <div

          className="

            min-w-0

          "

        >

          <p

            className="

              text-[11px]

              text-[#778079]

            "

          >

            {frequency ===

            "monthly"

              ? t.monthlyGift

              : t.oneTimeGift}

          </p>



          {coverFee && (

            <p

              className="

                text-[10px]

                text-[#859087]

              "

            >

              {

                t.includes

              }{" "}



              {formatMoney(

                fee,

                currency,

                locale,

              )}{" "}



              {

                t.fee

              }

            </p>

          )}

        </div>



        <strong

          className="

            shrink-0

            text-[16px]

            text-[#182136]

          "

        >

          {formatMoney(

            total,

            currency,

            locale,

          )}



          {frequency ===

            "monthly" &&

            "/mo"}

        </strong>

      </div>



      {error && (

        <p

          role="alert"

          className="

            mt-2

            rounded-lg

            bg-red-50

            px-3

            py-2

            text-[12px]

            text-red-700

          "

        >

          {

            error

          }

        </p>

      )}



      <button

        type="button"

        disabled={

          isLoading ||

          (

            !isHostedCheckoutPage &&

            !isPaymentReady

          )

        }

        onClick={

          handleCheckout

        }

        className="

          mt-4

          flex

          min-h-[50px]

          w-full

          items-center

          justify-center

          rounded-[14px]

          bg-[#24543d]

          px-4

          text-[14px]

          font-bold

          text-white

          shadow-[0_7px_18px_rgba(36,84,61,.16)]

          transition



          hover:bg-[#1f4d38]



          disabled:cursor-not-allowed

          disabled:opacity-60

        "

      >

        {isHostedCheckoutPage &&

        isLoading

          ? t.openingCheckout

          : isAkramDirectPage ? t.continueSecurePayment : t.continueSecureCheckout}

      </button>



      <SecureText>

        {

          t.paymentProcessedStripe

        }

      </SecureText>



      {!isHostedCheckoutPage &&

        clientSecret &&

        sessionId &&

        checkoutTotalMinor != null && (

          <DonationPayment
            frequency={frequency}

            email={email}

            key={

              sessionId

            }

            clientSecret={

              clientSecret

            }

            locale={

              locale

            }

            amountLabel={

              formatMoney(

                checkoutTotalMinor,

                currency,

                locale,

              )

            }

            onReady={

              markPaymentReady

            }

            onBack={() => {}}

            preloadOnly

          />

        )}

    </section>

  );

}



function getMonthlyOptionalInformationText(

  locale: Locale,

) {

  switch (

    locale

  ) {

    case "fr":

      return "Facultatif pour les dons mensuels — vous pouvez continuer sans renseigner ces informations.";



    case "de":

      return "Bei monatlichen Spenden optional — Sie können fortfahren, ohne diese Angaben auszufüllen.";



    case "es":

      return "Opcional para donaciones mensuales — puedes continuar sin completar estos datos.";



    case "ar":

      return "اختياري للتبرعات الشهرية — يمكنك المتابعة دون إدخال هذه المعلومات.";



    default:

      return "Optional for monthly donations — you can continue without filling in these details.";

  }

}





function getChildHealthOneTimeOfferCopy(

  locale: Locale,

  monthlyAmountLabel: string,

  oneTimeAmountLabel: string,

) {

  switch (

    locale

  ) {

    case "fr":

      return {

        heading:

          "Faites encore plus avec votre don",

        intro:

          "Votre don unique peut aider aujourd’hui. Envisageriez-vous de le transformer en don mensuel pour aider encore plus de personnes ?",

        recommended:

          "Recommandé",

        monthlyTitle:

          `Donnez ${monthlyAmountLabel} chaque mois`,

        monthlyDescription:

          "Apportez un soutien régulier aux enfants et aux familles qui ont besoin de soins essentiels.",

        oneTimeTitle:

          `Conserver mon don unique de ${oneTimeAmountLabel}`,

        oneTimeDescription:

          "Faites une différence aujourd’hui.",

        benefitOne:

          "Un soutien continu pour davantage de familles",

        benefitTwo:

          "Des soins et une aide essentiels plus réguliers",

        benefitThree:

          "Vous pouvez annuler à tout moment",

        secure:

          "Votre don sera traité de manière sécurisée par Stripe.",

      };



    case "de":

      return {

        heading:

          "Machen Sie mit Ihrer Spende noch mehr möglich",

        intro:

          "Ihre einmalige Spende hilft heute. Möchten Sie daraus eine monatliche Spende machen und damit noch mehr Menschen unterstützen?",

        recommended:

          "Empfohlen",

        monthlyTitle:

          `${monthlyAmountLabel} monatlich spenden`,

        monthlyDescription:

          "Unterstützen Sie Kinder und Familien Monat für Monat mit verlässlicher Hilfe.",

        oneTimeTitle:

          `Meine einmalige Spende von ${oneTimeAmountLabel} beibehalten`,

        oneTimeDescription:

          "Helfen Sie noch heute.",

        benefitOne:

          "Kontinuierliche Hilfe für mehr Familien",

        benefitTwo:

          "Mehr regelmäßige Versorgung und Unterstützung",

        benefitThree:

          "Jederzeit kündbar",

        secure:

          "Ihre Spende wird sicher über Stripe verarbeitet.",

      };



    case "es":

      return {

        heading:

          "Haz que tu donación llegue aún más lejos",

        intro:

          "Tu donación única puede ayudar hoy. ¿Considerarías convertirla en una donación mensual para ayudar a aún más personas?",

        recommended:

          "Recomendado",

        monthlyTitle:

          `Dona ${monthlyAmountLabel} al mes`,

        monthlyDescription:

          "Brinda apoyo constante a niños y familias que necesitan cuidados esenciales.",

        oneTimeTitle:

          `Mantener mi donación única de ${oneTimeAmountLabel}`,

        oneTimeDescription:

          "Marca una diferencia hoy.",

        benefitOne:

          "Apoyo continuo para más familias",

        benefitTwo:

          "Más atención y ayuda esencial",

        benefitThree:

          "Puedes cancelar en cualquier momento",

        secure:

          "Tu donación será procesada de forma segura por Stripe.",

      };



    case "ar":

      return {

        heading:

          "اجعل تبرعك يحدث أثرًا أكبر",

        intro:

          "يمكن لتبرعك لمرة واحدة أن يساعد اليوم. هل ترغب في تحويله إلى تبرع شهري لمساعدة عدد أكبر من الأشخاص؟",

        recommended:

          "موصى به",

        monthlyTitle:

          `تبرع بـ ${monthlyAmountLabel} شهريًا`,

        monthlyDescription:

          "قدّم دعمًا مستمرًا للأطفال والأسر التي تحتاج إلى الرعاية الأساسية.",

        oneTimeTitle:

          `الاحتفاظ بتبرعي لمرة واحدة بقيمة ${oneTimeAmountLabel}`,

        oneTimeDescription:

          "اصنع فرقًا اليوم.",

        benefitOne:

          "دعم مستمر لعدد أكبر من الأسر",

        benefitTwo:

          "المزيد من الرعاية والمساعدة الأساسية",

        benefitThree:

          "يمكنك الإلغاء في أي وقت",

        secure:

          "ستتم معالجة تبرعك بأمان عبر Stripe.",

      };



    default:

      return {

        heading:

          "Make your gift go even further",

        intro:

          "Your one-time gift can help today. Would you consider making it monthly to help even more people?",

        recommended:

          "Recommended",

        monthlyTitle:

          `Give ${monthlyAmountLabel} Monthly`,

        monthlyDescription:

          "Provide steady support for children and families who need essential care.",

        oneTimeTitle:

          `Keep my ${oneTimeAmountLabel} one-time gift`,

        oneTimeDescription:

          "Make a difference today.",

        benefitOne:

          "Ongoing support for more families",

        benefitTwo:

          "More consistent care and essential support",

        benefitThree:

          "You can cancel anytime",

        secure:

          "Your donation will be processed securely by Stripe.",

      };

  }

}



// =========================================================

// CURRENCY SYMBOL

// =========================================================



function getCurrencySymbol(

  currency: Currency,

  locale: Locale,

) {

  const localeMap:

    Record<

      Locale,

      string

    > = {

    en: "en-US",

    fr: "fr-FR",

    de: "de-DE",

    es: "es-ES",

    ar: "ar-AE",

  };



  const parts =

    new Intl.NumberFormat(

      localeMap[

        locale

      ],

      {

        style:

          "currency",

        currency,

        currencyDisplay:

          "narrowSymbol",

      },

    ).formatToParts(

      0,

    );



  return (

    parts.find(

      (

        part,

      ) =>

        part.type ===

        "currency",

    )?.value ??

    currency

  );

}



// =========================================================

// MINIMUM CUSTOM AMOUNT TEXT

// =========================================================



function getMinimumCustomAmountText(

  locale: Locale,

  amountLabel: string,

) {

  switch (

    locale

  ) {

    case "fr":

      return `Le montant minimum du don est de ${amountLabel}.`;



    case "de":

      return `Der Mindestspendenbetrag beträgt ${amountLabel}.`;



    case "es":

      return `El monto mínimo de donación es ${amountLabel}.`;



    case "ar":

      return `الحد الأدنى لمبلغ التبرع هو ${amountLabel}.`;



    default:

      return `The minimum donation amount is ${amountLabel}.`;

  }

}



// =========================================================

// SECURE TEXT

// =========================================================



function SecureText({

  children,

}: {

  children:

    React.ReactNode;

}) {

  return (

    <p

      className="

        mt-2

        flex

        items-center

        justify-center

        gap-1.5

        text-[10px]

        text-[#65736b]

      "

    >

      <LockKeyhole

        aria-hidden="true"

        className="

          size-3

          text-[#177052]

        "

      />



      {

        children

      }

    </p>

  );

}



// =========================================================

// FORM FIELD

// =========================================================



type FormFieldProps = {

  placeholder?: string;

  label:

    string;



  name:

    string;



  type?:

    string;



  autoComplete:

    string;



  value:

    string;



  onChange: (

    value:

      string,

  ) => void;



  disabled?:

    boolean;



  required?:

    boolean;

};



function FormField({

  placeholder,

  label,

  name,

  type = "text",

  autoComplete,

  value,

  onChange,

  disabled = false,

  required = false,

}: FormFieldProps) {

  return (

    <label

      className="

        block

        min-w-0

      "

    >

      <span

        className="

          block

          truncate

          text-[12px]

          font-medium

          text-[#252525]

        "

      >

        {

          label

        }



        {required && (

          <span

            className="

              ml-0.5

              text-red-500

            "

          >

            *

          </span>

        )}

      </span>



      <input

        name={

          name

        }

        type={

          type

        }

        autoComplete={

          autoComplete

        }

        placeholder={placeholder}

        value={

          value

        }

        required={

          required

        }

        disabled={

          disabled

        }

        onChange={(

          event,

        ) =>

          onChange(

            event.target

              .value,

          )

        }

        className="

          mt-1.5

          h-[44px]

          w-full

          rounded-[11px]

          border

          border-[#d4d9d4]

          bg-white

          px-3

          text-[14px]

          outline-none

          transition



          focus:border-[#1f6a47]

          focus:ring-1

          focus:ring-[#1f6a47]



          disabled:bg-[#f1f2f1]

          disabled:opacity-70

        "

      />

    </label>

  );

}
