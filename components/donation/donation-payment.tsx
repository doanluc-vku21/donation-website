"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  ArrowLeft,
  LockKeyhole,
} from "lucide-react";

import { getStripePromise } from "@/lib/stripe/client";

import {
  CheckoutElementsProvider,
  ContactDetailsElement,
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout";

import type {
  Locale,
} from "@/lib/i18n";
import type { DonationFrequency } from "@/lib/sample-data";

const paymentLabels = {
  en: {
    back:
      "Back",

    heading:
      "Payment",

    description:
      "Complete your donation securely.",

    pay:
      "Donate",

    processing:
      "Processing payment...",

    secure:
      "Payment processed securely by Stripe",

    error:
      "Unable to process payment. Please try again.",

    loading:
      "Loading secure payment...",
    monthlyAuthorization:
      "You authorize a monthly donation of {amount} until canceled. Cancel anytime.",
  },

  fr: {
    back:
      "Retour",

    heading:
      "Paiement",

    description:
      "Finalisez votre don en toute sécurité.",

    pay:
      "Faire un don",

    processing:
      "Traitement du paiement...",

    secure:
      "Paiement sécurisé par Stripe",

    error:
      "Impossible de traiter le paiement. Veuillez réessayer.",

    loading:
      "Chargement du paiement sécurisé...",
    monthlyAuthorization:
      "Vous autorisez un don mensuel de {amount} jusqu’à résiliation. Annulation à tout moment.",
  },

  de: {
    back:
      "Zurück",

    heading:
      "Zahlung",

    description:
      "Schließen Sie Ihre Spende sicher ab.",

    pay:
      "Spenden",

    processing:
      "Zahlung wird verarbeitet...",

    secure:
      "Sichere Zahlungsabwicklung durch Stripe",

    error:
      "Die Zahlung konnte nicht verarbeitet werden. Bitte versuchen Sie es erneut.",

    loading:
      "Sichere Zahlung wird geladen...",
    monthlyAuthorization:
      "Sie autorisieren eine monatliche Spende von {amount} bis zur Kündigung. Jederzeit kündbar.",
  },

  es: {
    back:
      "Atrás",

    heading:
      "Pago",

    description:
      "Complete su donación de forma segura.",

    pay:
      "Donar",

    processing:
      "Procesando el pago...",

    secure:
      "Pago procesado de forma segura por Stripe",

    error:
      "No se pudo procesar el pago. Inténtelo de nuevo.",

    loading:
      "Cargando pago seguro...",
    monthlyAuthorization:
      "Autorizas una donación mensual de {amount} hasta que la canceles. Puedes cancelar en cualquier momento.",
  },

  ar: {
    back:
      "رجوع",

    heading:
      "الدفع",

    description:
      "أكمل تبرعك بأمان.",

    pay:
      "تبرع",

    processing:
      "جارٍ معالجة الدفع...",

    secure:
      "تتم معالجة الدفع بأمان بواسطة Stripe",

    error:
      "تعذر معالجة الدفع. يرجى المحاولة مرة أخرى.",

    loading:
      "جارٍ تحميل الدفع الآمن...",
    monthlyAuthorization:
      "أنت تفوّض تبرعًا شهريًا بقيمة {amount} حتى الإلغاء. يمكنك الإلغاء في أي وقت.",
  },
} satisfies Record<
  Locale,
  Record<
    string,
    string
  >
>;

type DonationPaymentProps = {
  clientSecret:
    string;

  email: string;

  locale:
    Locale;

  amountLabel:
    string;

  frequency: DonationFrequency;

  onBack:
    () => void;

  preloadOnly?: boolean;

  onReady?: () => void;
};

export function DonationPayment({
  clientSecret,
  email,
  locale,
  amountLabel,
  frequency,
  onBack,
  preloadOnly = false,
  onReady,
}: DonationPaymentProps) {
  return (
    <div
      className={
        preloadOnly
          ? "fixed left-[-10000px] top-0 z-[-1] w-[420px] pointer-events-none opacity-0"
          : ""
      }
      aria-hidden={
        preloadOnly
      }
    >
      <CheckoutElementsProvider
      stripe={
        getStripePromise()
      }
      options={{
        clientSecret,

        elementsOptions: {
          appearance: {
            theme:
              "stripe",

            variables: {
              colorPrimary:
                "#24543d",

              colorText:
                "#182136",

              colorDanger:
                "#dc2626",

              borderRadius:
                "11px",

              fontFamily:
                "Arial, Helvetica, sans-serif",
            },
          },
        },
      }}
    >
        <PaymentForm
          email={email}
          locale={
            locale
          }
          amountLabel={
            amountLabel
          }
          frequency={frequency}
          onBack={
            onBack
          }
          onReady={
            onReady
          }
        />
      </CheckoutElementsProvider>
    </div>
  );
}

function PaymentForm({
  email,
  locale,
  amountLabel,
  frequency,
  onBack,
  onReady,
}: {
  email: string;

  locale:
    Locale;

  amountLabel:
    string;

  frequency: DonationFrequency;

  onBack:
    () => void;

  onReady?:
    () => void;
}) {
  const checkoutResult =
    useCheckoutElements();

  const labels =
    paymentLabels[
      locale
    ];

  const normalizedEmail = email.trim();

  const [
    isSubmitting,
    setIsSubmitting,
  ] =
    useState(
      false,
    );

  const [
    error,
    setError,
  ] =
    useState(
      "",
    );

  useEffect(() => {
    if (
      checkoutResult.type ===
      "success"
    ) {
      onReady?.();
    }
  }, [
    checkoutResult.type,
    onReady,
  ]);

  async function handleSubmit(
    event:
      React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError(
      "",
    );

    if (
      checkoutResult.type !==
      "success"
    ) {
      return;
    }

    try {
      setIsSubmitting(
        true,
      );

      const result =
        await checkoutResult
          .checkout
          .confirm(normalizedEmail ? { email: normalizedEmail } : {});

      if (
        result &&
        "type" in result &&
        result.type ===
          "error"
      ) {
        throw new Error(
          result.error
            ?.message ??
            labels.error,
        );
      }
    } catch (
      paymentError
    ) {
      console.error(
        "Payment confirmation failed:",
        paymentError,
      );

      setError(
        paymentError instanceof
          Error
          ? paymentError.message
          : labels.error,
      );

      setIsSubmitting(
        false,
      );
    }
  }

  if (
    checkoutResult.type ===
      "error"
  ) {
    return (
      <div
        className="
          rounded-xl
          bg-red-50
          px-4
          py-3
          text-sm
          text-red-700
        "
      >
        {
          checkoutResult
            .error
            .message
        }
      </div>
    );
  }

  if (
    checkoutResult.type ===
      "loading"
  ) {
    return (
      <div
        className="
          flex
          min-h-[220px]
          items-center
          justify-center
          text-sm
          text-[#66736b]
        "
      >
        {
          labels.loading
        }
      </div>
    );
  }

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
          isSubmitting
        }
        onClick={
          onBack
        }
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
          labels.back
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
            labels.heading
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
          {
            labels.description
          }
        </p>
      </div>

      <form
        onSubmit={
          handleSubmit
        }
        className="mt-4"
      >
        {!normalizedEmail && (
          <div className="mb-4">
            <ContactDetailsElement />
          </div>
        )}

        <div
          dir="ltr"
          className="
            rounded-[14px]
            bg-white
          "
        >
          <PaymentElement
            // Replace only the card mandate with the localized authorization
            // beside our submit button. Other payment methods keep Stripe terms.
            options={frequency === "monthly" ? { terms: { card: "never" } } : undefined}
          />
        </div>

        {error && (
          <p
            role="alert"
            className="
              mt-3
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

        {frequency === "monthly" && (
          <p className="mt-3 text-[12px] leading-5 text-[#56675e]">
            {labels.monthlyAuthorization.replace("{amount}", amountLabel)}
          </p>
        )}

        <button
          type="submit"
          disabled={
            isSubmitting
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
          {isSubmitting
            ? labels.processing
            : `${labels.pay} ${amountLabel}`}
        </button>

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
            labels.secure
          }
        </p>
      </form>
    </section>
  );
}
