"use client";

import {
  Heart,
} from "lucide-react";

import type {
  Locale,
} from "@/lib/i18n";

import {
  getUiTranslations,
} from "@/lib/ui-translations";

import {
  requestDonationModal,
} from "./donation-modal-events";

type DonationModalTriggerProps = {
  locale: Locale;

  className?: string;

  label?: string;

  showHeart?: boolean;
};

export function DonationModalTrigger({
  locale,
  className = "",
  label,
  showHeart = true,
}: DonationModalTriggerProps) {
  const t =
    getUiTranslations(
      locale,
    );

  function openDonationModal(event: React.MouseEvent<HTMLButtonElement>) {
    requestDonationModal(event.nativeEvent);
  }

  return (
    <button
      type="button"
      data-donation-trigger
      onClick={
        openDonationModal
      }
      className={
        `${className} touch-manipulation`
      }
    >
      {showHeart && (
        <Heart
          aria-hidden="true"
          className="size-[18px]"
        />
      )}

      {label ??
        t.donate}
    </button>
  );
}
