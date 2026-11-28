type MobileBrowser = Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints">;
type VisibleViewport = Pick<VisualViewport, "height" | "offsetTop" | "scale">;

// Safari may consume taps near the viewport edge to reveal its browser chrome.
// Keep the controls above the documented 44px region, with a small margin.
export const SAFARI_TOOLBAR_TOUCH_INSET = 48;

export function getMobileSafariBottomOffset(
  browser: MobileBrowser,
  layoutHeight: number,
  viewport?: VisibleViewport | null,
): number {
  const ios = /iPhone|iPad|iPod/i.test(browser.userAgent) ||
    (browser.platform === "MacIntel" && browser.maxTouchPoints > 1);
  const safari = /Version\//.test(browser.userAgent) && /Safari\//.test(browser.userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|FBAV|Instagram/i.test(browser.userAgent);
  if (!ios || !safari) return 0;

  // A browser-toolbar resize can leave the layout viewport taller than the
  // visible viewport. Pinch zoom is different and must not create a huge inset.
  const covered = viewport?.scale === 1 && Number.isFinite(layoutHeight) &&
    Number.isFinite(viewport.height) && Number.isFinite(viewport.offsetTop)
    ? Math.max(0, Math.ceil(layoutHeight - viewport.height - viewport.offsetTop))
    : 0;
  return SAFARI_TOOLBAR_TOUCH_INSET + covered;
}
