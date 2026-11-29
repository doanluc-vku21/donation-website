type MobileBrowser = Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints">;
type VisibleViewport = Pick<VisualViewport, "height" | "offsetTop" | "scale">;

// Leave room above the bottom edge as iOS browser controls expand and collapse.
export const IOS_DONATE_BOTTOM_INSET = 48;

export function getMobileDonateBottomOffset(
  browser: MobileBrowser,
  layoutHeight: number,
  viewport?: VisibleViewport | null,
): number {
  const { userAgent, platform, maxTouchPoints } = browser;
  const iphone = /\biPhone\b/i.test(userAgent);
  const ios = iphone || /iPad|iPod/i.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1);
  if (!ios) return 0;

  const metaApp = /\b(?:FBAN|FB_IAB)\//i.test(userAgent);
  const metaVersion = /\bFBAV\//i.test(userAgent);
  const instagram = /Instagram/i.test(userAgent);
  const safari = /Version\//.test(userAgent) && /Safari\//.test(userAgent) &&
    !metaApp && !metaVersion && !instagram && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
  // The embedded browsers can omit Safari's Version/ and Safari/ tokens.
  const facebookOrMessenger = /\b(?:FBAN|FB_IAB)\/(?:FBIOS|Messenger(?:ForiOS)?)\b/i.test(userAgent) ||
    (metaVersion && !metaApp);
  if (!safari && !(iphone && facebookOrMessenger && !instagram)) return 0;

  // A browser-toolbar resize can leave the layout viewport taller than the
  // visible viewport. Pinch zoom is different and must not create a huge inset.
  const covered = viewport?.scale === 1 && Number.isFinite(layoutHeight) &&
    Number.isFinite(viewport.height) && Number.isFinite(viewport.offsetTop)
    ? Math.max(0, Math.ceil(layoutHeight - viewport.height - viewport.offsetTop))
    : 0;
  return IOS_DONATE_BOTTOM_INSET + covered;
}
