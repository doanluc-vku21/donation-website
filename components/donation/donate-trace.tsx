"use client";

import { useEffect, useRef, useState } from "react";
import { DONATION_MODAL_OPEN_EVENT } from "./donation-modal-events";
import { useDonateTraceReport } from "./use-donate-trace-report";
import type { Locale } from "@/lib/i18n";
import { DONATE_TRACE_MAX_LINES } from "@/lib/donate-trace-report";

const labels = {
  en: { title: "Donate trace", clear: "Clear", copy: "Copy trace", copied: "Copied" },
  fr: { title: "Diagnostic du don", clear: "Effacer", copy: "Copier le journal", copied: "Copié" },
  de: { title: "Spenden-Diagnose", clear: "Leeren", copy: "Protokoll kopieren", copied: "Kopiert" },
  es: { title: "Diagnóstico del botón de donación", clear: "Borrar", copy: "Copiar registro", copied: "Copiado" },
  ar: { title: "تشخيص زر التبرع", clear: "مسح", copy: "نسخ السجل", copied: "تم النسخ" },
} satisfies Record<Locale, { title: string; clear: string; copy: string; copied: string }>;

const reportLabels = {
  en: { start: "Start test and send timing", missed: "First tap didn’t open", sent: "Timing sent", failed: "Timing could not be sent" },
  fr: { start: "Lancer le test et envoyer les mesures", missed: "Le premier appui n’a pas ouvert le formulaire", sent: "Mesures envoyées", failed: "Envoi des mesures impossible" },
  de: { start: "Test starten und Zeitmessung senden", missed: "Erstes Tippen hat das Formular nicht geöffnet", sent: "Messdaten gesendet", failed: "Messdaten konnten nicht gesendet werden" },
  es: { start: "Iniciar prueba y enviar tiempos", missed: "El primer toque no abrió el formulario", sent: "Tiempos enviados", failed: "No se pudieron enviar los tiempos" },
  ar: { start: "بدء الاختبار وإرسال قياسات الوقت", missed: "لم يفتح النموذج عند اللمسة الأولى", sent: "تم إرسال القياسات", failed: "تعذّر إرسال القياسات" },
} satisfies Record<Locale, { start: string; missed: string; sent: string; failed: string }>;

const buttonSelector = "button[data-donation-trigger]";
const stickyBarSelector = "[data-mobile-donate-bar]";
const traceSelector = "[data-donate-trace]";
const dialogSelector = '[role="dialog"][aria-labelledby="donation-modal-title"]';
const scrollIdleMs = 200;
const inputEvents = [
  "touchstart", "touchend", "touchcancel",
  "pointerdown", "pointerup", "pointercancel", "click",
] as const;

function locationOf(button: Element) {
  if (button.closest(stickyBarSelector)) return "sticky";
  return button.closest("#mobile-inline-donate") ? "inline" : "other";
}

function buttonAt(x: number, y: number) {
  for (const button of document.querySelectorAll(buttonSelector)) {
    const rect = button.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) {
      return button;
    }
  }
}

function describeTarget(element: Element | null) {
  if (!element) return "none";
  const button = element.closest(buttonSelector);
  if (button) return `${locationOf(button)}-donate`;
  if (element.closest(stickyBarSelector)) return "bar";
  if (element.closest(traceSelector)) return "trace";
  return "page";
}

function pixels(...values: number[]) {
  // Keep measurements bounded and omit non-finite or unavailable coordinates.
  return values.every((value) => Math.abs(value) <= 9_999_999)
    ? values.map(Math.round).join(",")
    : "none";
}

function hitTestSnapshot(
  target: Element | null,
  point: Pick<MouseEvent, "clientX" | "clientY">,
  scrollAge: number | undefined,
) {
  const { clientX, clientY } = point;
  const coordinates = pixels(clientX, clientY);
  const hit = coordinates === "none" ? null : document.elementFromPoint(clientX, clientY);
  const rect = document.querySelector(`${stickyBarSelector} ${buttonSelector}`)?.getBoundingClientRect();
  const donate = rect && rect.width > 0 && rect.height > 0
    ? pixels(rect.left, rect.top, rect.width, rect.height)
    : "none";
  const viewport = window.visualViewport;
  const visible = viewport ? pixels(viewport.offsetLeft, viewport.offsetTop, viewport.width, viewport.height) : "none";
  const scroll = scrollAge === undefined ? "unknown" : scrollAge < scrollIdleMs ? "active" : "idle";

  return `point=${coordinates} dom=${describeTarget(target)} hit=${describeTarget(hit)} donate=${donate} ` +
    `scroll=${scroll} sinceScroll=${scrollAge === undefined ? "none" : `${Math.round(scrollAge)}ms`} ` +
    `y=${pixels(window.scrollY)} viewport=${visible}`;
}

export function DonateTrace({ locale, reportToken }: { locale: Locale; reportToken?: string }) {
  const t = labels[locale];
  const [lines, setLines] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const output = useRef<HTMLTextAreaElement>(null);
  const reset = useRef<() => void>(null);
  const mark = useRef<(message: string) => void>(null);
  const panel = useRef<HTMLDetailsElement>(null);
  const collectHitTests = useRef(false);
  const { reporting, delivery, startReporting } = useDonateTraceReport(reportToken, lines);

  useEffect(() => {
    const controller = new AbortController();
    // Observe only. Passive listeners let Safari handle scrolling and gestures.
    const options = { capture: true, passive: true, signal: controller.signal };
    const gestures = new Map<string, Element>();
    let started = performance.now();
    let lastScroll: number | undefined;
    let scrollTimer: number | undefined;
    let dialogOpen = false;

    function record(message: string) {
      const line = `${Math.round(performance.now() - started)}ms ${message}`;
      setLines((previous) => [...previous.slice(-(DONATE_TRACE_MAX_LINES - 1)), line]);
    }

    function onScroll() {
      const now = performance.now();
      if (scrollTimer === undefined) record("scroll:start");
      lastScroll = now;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollTimer = undefined;
        record(`scroll:idle (${scrollIdleMs}ms)`);
      }, scrollIdleMs);
    }

    function onInput(event: Event) {
      const target = event.target instanceof Element ? event.target : null;
      if (dialogOpen || target?.closest(traceSelector)) return;
      const touch = "changedTouches" in event ? (event as TouchEvent).changedTouches[0] : undefined;
      const point = touch ?? (event as MouseEvent);
      const scrollAge = lastScroll === undefined ? undefined : performance.now() - lastScroll;

      if (collectHitTests.current) {
        // Include presses outside Donate. Capture and the geometric hit can
        // disagree after scrolling or when a touch is implicitly captured.
        record(`probe:${event.type} ${hitTestSnapshot(target, point, scrollAge)}`);
        return;
      }

      const hit = target?.closest(buttonSelector);
      const start = event.type === "touchstart" || event.type === "pointerdown";
      const key = touch ? `touch:${touch.identifier}` : `pointer:${(event as PointerEvent).pointerId}`;
      const button = hit ?? gestures.get(key) ?? (
        start || event.type === "click" ? buttonAt(point.clientX, point.clientY) : undefined
      );
      if (start && button) gestures.set(key, button);
      if (!start) gestures.delete(key);
      if (!button) return;
      const sinceScroll = scrollAge === undefined ? "none" : `${Math.round(scrollAge)}ms`;
      record(`${event.type} ${locationOf(button)} target=${hit === button ? "donate" : "other"} sinceScroll=${sinceScroll}`);
    }

    function syncDialog() {
      const isOpen = document.querySelector(dialogSelector)?.getAttribute("aria-modal") === "true";
      if (isOpen === dialogOpen) return;
      dialogOpen = isOpen;
      record(isOpen ? "modal:opened" : "modal:closed");
    }

    const observer = new MutationObserver(syncDialog);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-modal"] });
    document.addEventListener("scroll", onScroll, { passive: true, signal: controller.signal });
    for (const type of inputEvents) window.addEventListener(type, onInput, options);
    window.addEventListener(DONATION_MODAL_OPEN_EVENT, () => record("modal:request"), options);
    mark.current = record;

    reset.current = () => {
      started = performance.now();
      gestures.clear();
      window.clearTimeout(scrollTimer);
      scrollTimer = undefined;
      lastScroll = undefined;
      setLines([`0ms ready earlyClickCapture=${window.__mealSupportDonationCaptureInstalled === true}`]);
      setCopied(false);
    };
    reset.current();
    syncDialog();
    return () => {
      controller.abort();
      observer.disconnect();
      window.clearTimeout(scrollTimer);
      reset.current = null;
      mark.current = null;
    };
  }, []);

  async function copyTrace() {
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
    } catch {
      output.current?.focus();
      output.current?.select();
    }
  }

  function startTest() {
    reset.current?.();
    mark.current?.("test:started");
    collectHitTests.current = true;
    startReporting();
    if (panel.current) panel.current.open = false;
  }

  return (
    <details ref={panel} data-donate-trace dir={locale === "ar" ? "rtl" : "ltr"} className="fixed start-2 top-[max(8px,env(safe-area-inset-top))] z-[140] max-w-[calc(100%-1rem)] rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow">
      <summary className="cursor-pointer font-semibold">{t.title}</summary>
      <div className="mt-2 w-[min(22rem,calc(100vw-3rem))]">
        <textarea ref={output} aria-label={t.title} dir="ltr" readOnly value={lines.join("\n")} rows={9}
          className="w-full resize-none rounded border bg-slate-50 p-2 font-mono text-xs" />
        <div className="mt-1 flex flex-wrap gap-2">
          {!reporting && <button type="button" onClick={() => reset.current?.()} className="rounded border px-3 py-2">{t.clear}</button>}
          <button type="button" onClick={copyTrace} className="rounded border px-3 py-2">{copied ? t.copied : t.copy}</button>
          {reportToken && (
            <button type="button" className="rounded border px-3 py-2"
              onClick={reporting ? () => mark.current?.("test:first-tap-missed") : startTest}>
              {reporting ? reportLabels[locale].missed : reportLabels[locale].start}
            </button>
          )}
        </div>
        {delivery && <p role="status" className="mt-1 text-xs">{reportLabels[locale][delivery]}</p>}
      </div>
    </details>
  );
}
