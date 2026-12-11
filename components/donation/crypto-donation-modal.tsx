"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, Coins, Copy, X } from "lucide-react";
import type { Currency } from "@/lib/currency";
import { getDirection, type Locale } from "@/lib/i18n";
import { formatMoney, toMajorUnits } from "@/lib/money";
import {
  availableCryptoCoins,
  availableCryptoWallets,
  cryptoAmountForUsd,
  type CryptoCoinId,
} from "@/lib/crypto-wallets";

const QRCodeSVG = dynamic(() => import("qrcode.react").then(module => module.QRCodeSVG), {
  ssr: false,
  loading: () => <div aria-busy="true" className="size-[180px] animate-pulse rounded-xl bg-[#2b3139]" />,
});

type CryptoCopy = {
  title: string;
  subtitle: string;
  gift: string;
  toTransfer: string;
  selectCrypto: string;
  network: string;
  scan: string;
  address: string;
  exactAmount: string;
  copy: string;
  copyAmount: string;
  copied: string;
  warning: string;
  priceUnavailable: string;
  transferred: string;
  back: string;
  close: string;
};

const copyByLocale: Record<Locale, CryptoCopy> = {
  en: {
    title: "Donate with crypto",
    subtitle: "Send from any crypto wallet or exchange",
    gift: "Donation gift",
    toTransfer: "Amount to transfer",
    selectCrypto: "Select crypto",
    network: "Deposit network",
    scan: "Scan with your crypto wallet",
    address: "Deposit address",
    exactAmount: "Exact crypto amount",
    copy: "Copy",
    copyAmount: "Copy amount",
    copied: "Copied",
    warning: "Send only {coin} on the {network} network to this address. Other coins or networks will be lost.",
    priceUnavailable: "Live price unavailable. Please try again shortly.",
    transferred: "I have transferred",
    back: "Back to card payment",
    close: "Close",
  },
  fr: {
    title: "Faire un don en crypto",
    subtitle: "Envoyez depuis n’importe quel portefeuille ou plateforme crypto",
    gift: "Montant du don",
    toTransfer: "Montant à transférer",
    selectCrypto: "Choisir la crypto",
    network: "Réseau de dépôt",
    scan: "Scannez avec votre portefeuille crypto",
    address: "Adresse de dépôt",
    exactAmount: "Montant exact en crypto",
    copy: "Copier",
    copyAmount: "Copier le montant",
    copied: "Copié",
    warning: "Envoyez uniquement des {coin} sur le réseau {network} à cette adresse. Toute autre crypto ou tout autre réseau sera perdu.",
    priceUnavailable: "Prix en direct indisponible. Veuillez réessayer bientôt.",
    transferred: "J’ai effectué le transfert",
    back: "Retour au paiement par carte",
    close: "Fermer",
  },
  de: {
    title: "Mit Krypto spenden",
    subtitle: "Senden Sie von jeder Krypto-Wallet oder Börse",
    gift: "Spendenbetrag",
    toTransfer: "Zu überweisender Betrag",
    selectCrypto: "Krypto wählen",
    network: "Einzahlungsnetzwerk",
    scan: "Mit Ihrer Krypto-Wallet scannen",
    address: "Einzahlungsadresse",
    exactAmount: "Genauer Krypto-Betrag",
    copy: "Kopieren",
    copyAmount: "Betrag kopieren",
    copied: "Kopiert",
    warning: "Senden Sie nur {coin} über das Netzwerk {network} an diese Adresse. Andere Coins oder Netzwerke gehen verloren.",
    priceUnavailable: "Live-Kurs nicht verfügbar. Bitte versuchen Sie es gleich erneut.",
    transferred: "Ich habe überwiesen",
    back: "Zurück zur Kartenzahlung",
    close: "Schließen",
  },
  es: {
    title: "Donar con cripto",
    subtitle: "Envía desde cualquier billetera o plataforma de criptomonedas",
    gift: "Importe de la donación",
    toTransfer: "Importe a transferir",
    selectCrypto: "Elige la cripto",
    network: "Red de depósito",
    scan: "Escanea con tu billetera cripto",
    address: "Dirección de depósito",
    exactAmount: "Importe exacto en cripto",
    copy: "Copiar",
    copyAmount: "Copiar importe",
    copied: "Copiado",
    warning: "Envía solo {coin} por la red {network} a esta dirección. Otras monedas o redes se perderán.",
    priceUnavailable: "Precio en vivo no disponible. Inténtalo de nuevo en breve.",
    transferred: "Ya hice la transferencia",
    back: "Volver al pago con tarjeta",
    close: "Cerrar",
  },
  ar: {
    title: "تبرع بالعملات الرقمية",
    subtitle: "أرسل من أي محفظة أو منصة عملات رقمية",
    gift: "قيمة التبرع",
    toTransfer: "المبلغ المطلوب تحويله",
    selectCrypto: "اختر العملة",
    network: "شبكة الإيداع",
    scan: "امسح الرمز بمحفظتك الرقمية",
    address: "عنوان الإيداع",
    exactAmount: "المبلغ الدقيق بالعملة الرقمية",
    copy: "نسخ",
    copyAmount: "نسخ المبلغ",
    copied: "تم النسخ",
    warning: "أرسل {coin} فقط عبر شبكة {network} إلى هذا العنوان. أي عملة أو شبكة أخرى ستضيع.",
    priceUnavailable: "السعر المباشر غير متاح. يرجى المحاولة بعد قليل.",
    transferred: "لقد قمت بالتحويل",
    back: "العودة إلى الدفع بالبطاقة",
    close: "إغلاق",
  },
};

export function getCryptoButtonLabel(locale: Locale): string {
  return copyByLocale[locale].title;
}

type CryptoDonationModalProps = {
  open: boolean;
  onClose: () => void;
  amountMinor: number;
  currency: Currency;
  // Units of `currency` per 1 USD.
  exchangeRate: number;
  locale: Locale;
};

export function CryptoDonationModal({ open, onClose, amountMinor, currency, exchangeRate, locale }: CryptoDonationModalProps) {
  const t = copyByLocale[locale];
  const coins = useMemo(() => availableCryptoCoins(), []);
  const wallets = useMemo(() => availableCryptoWallets(), []);
  const [coinId, setCoinId] = useState<CryptoCoinId | null>(coins[0]?.id ?? null);
  const coinWallets = wallets.filter(wallet => wallet.coin === coinId);
  const [walletIndex, setWalletIndex] = useState(0);
  const wallet = coinWallets[walletIndex] ?? coinWallets[0];
  const coin = coins.find(item => item.id === coinId) ?? coins[0];
  const [prices, setPrices] = useState<Partial<Record<CryptoCoinId, number | null>>>({});
  const [copied, setCopied] = useState<"address" | "amount" | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const majorAmount = toMajorUnits(amountMinor, currency);
  const usd = exchangeRate > 0 ? majorAmount / exchangeRate : 0;
  const cryptoAmount = coin ? cryptoAmountForUsd(usd, coin, prices[coin.id] ?? null) : null;

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || coins.every(item => item.stable)) return;
    let cancelled = false;
    fetch("/api/crypto/price")
      .then(response => response.json() as Promise<{ prices?: Partial<Record<CryptoCoinId, number | null>> }>)
      .then(data => {
        if (!cancelled && data.prices) setPrices(data.prices);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, coins]);

  if (!open || !coin || !wallet) return null;

  async function copyText(value: string, what: "address" | "amount") {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const field = document.createElement("textarea");
      field.value = value;
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setCopied(what);
    window.setTimeout(() => setCopied(current => (current === what ? null : current)), 1800);
  }

  function selectCoin(id: CryptoCoinId) {
    setCoinId(id);
    setWalletIndex(0);
  }

  const gift = formatMoney(amountMinor, currency, locale, { hideZeroDecimals: true, currencyDisplay: "narrowSymbol" });
  const thankYouHref = `/thank-you?method=crypto&lang=${locale}`;

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="crypto-donation-title"
        dir={getDirection(locale)}
        onClick={event => event.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[22px] bg-[#1e2329] text-[#eaecef] shadow-2xl sm:rounded-[22px]"
      >
        <div className="flex items-center gap-3 border-b border-[#2b3139] px-5 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f0b90b] text-[#1e2329]">
            <Coins aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="crypto-donation-title" className="text-[17px] font-bold">{t.title}</h2>
            <p className="text-[13px] text-[#848e9c]">{t.subtitle}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t.close} className="grid size-9 place-items-center rounded-full text-[#848e9c] hover:bg-[#2b3139] hover:text-white">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#2b3139] bg-[#2b3139]/60 px-4 py-3.5">
            <div>
              <p className="text-[12px] text-[#848e9c]">{t.gift}</p>
              <p dir="ltr" className="text-[18px] font-bold">{gift}</p>
            </div>
            <div className="text-end">
              <p className="text-[12px] font-semibold text-[#f0b90b]">{t.toTransfer}</p>
              <p dir="ltr" className="text-[18px] font-bold text-[#f0b90b]">{cryptoAmount ? `${cryptoAmount} ${coin.name}` : "—"}</p>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-[#848e9c]">{t.selectCrypto}</p>
            <div role="radiogroup" aria-label={t.selectCrypto} className="grid grid-cols-4 gap-2">
              {coins.map(item => {
                const selected = item.id === coin.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectCoin(item.id)}
                    className={`rounded-xl border px-2 py-3 text-[14px] font-bold transition ${selected ? "border-[#f0b90b] bg-[#f0b90b]/10 text-[#f0b90b]" : "border-[#2b3139] bg-[#2b3139] text-[#eaecef] hover:border-[#474d57]"}`}
                  >
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-[#848e9c]">{t.network}</p>
            <div role="radiogroup" aria-label={t.network} className="grid grid-cols-2 gap-2">
              {coinWallets.map((item, index) => {
                const selected = item === wallet;
                return (
                  <button
                    key={`${item.coin}-${item.network}`}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setWalletIndex(index)}
                    className={`rounded-xl border px-3 py-2.5 text-start transition ${selected ? "border-[#f0b90b] bg-[#f0b90b]/10" : "border-[#2b3139] bg-[#2b3139] hover:border-[#474d57]"}`}
                  >
                    <span className={`block text-[13px] font-bold ${selected ? "text-[#f0b90b]" : "text-[#eaecef]"}`}>{item.network}</span>
                    <span className="block text-[11px] text-[#848e9c]">{item.networkNote}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#2b3139] bg-[#2b3139]/40 p-4">
            <div className="rounded-xl bg-white p-3">
              <QRCodeSVG value={wallet.address} size={180} level="M" />
            </div>
            <p className="text-[12px] text-[#848e9c]">{t.scan}</p>
          </div>

          <div className="rounded-2xl border border-[#2b3139] bg-[#2b3139]/60 px-4 py-3">
            <p className="text-[12px] text-[#848e9c]">{t.address} · {wallet.network}</p>
            <div className="mt-1.5 flex items-center gap-3">
              <p dir="ltr" className="min-w-0 flex-1 break-all font-mono text-[13px]">{wallet.address}</p>
              <button type="button" onClick={() => copyText(wallet.address, "address")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#474d57] px-3 py-1.5 text-[13px] font-semibold hover:bg-[#5e6673]">
                {copied === "address" ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                {copied === "address" ? t.copied : t.copy}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#2b3139] bg-[#2b3139]/60 px-4 py-3">
            <p className="text-[12px] text-[#848e9c]">{t.exactAmount}</p>
            <div className="mt-1.5 flex items-center gap-3">
              <p dir="ltr" className="min-w-0 flex-1 font-mono text-[15px] font-bold">{cryptoAmount ? `${cryptoAmount} ${coin.name}` : t.priceUnavailable}</p>
              {cryptoAmount && (
                <button type="button" onClick={() => copyText(cryptoAmount, "amount")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#474d57] px-3 py-1.5 text-[13px] font-semibold hover:bg-[#5e6673]">
                  {copied === "amount" ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                  {copied === "amount" ? t.copied : t.copyAmount}
                </button>
              )}
            </div>
          </div>

          <p className="flex gap-2.5 rounded-2xl border border-[#f0b90b]/30 bg-[#f0b90b]/10 px-4 py-3 text-[13px] leading-5 text-[#f0b90b]">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t.warning.replace("{coin}", coin.name).replace("{network}", wallet.network)}</span>
          </p>
        </div>

        <div className="space-y-2 border-t border-[#2b3139] px-5 py-4">
          <a href={thankYouHref} className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#f0b90b] px-4 text-[15px] font-bold text-[#1e2329] hover:bg-[#f8d12f]">
            <Check aria-hidden="true" className="size-4" />
            {t.transferred}
          </a>
          <button type="button" onClick={onClose} className="w-full py-1.5 text-[13px] text-[#848e9c] underline-offset-2 hover:text-white hover:underline">
            {t.back}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
