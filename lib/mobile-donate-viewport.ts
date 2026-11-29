type MobileBrowser = Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints">;
type VisibleViewport = Pick<VisualViewport, "height" | "offsetTop" | "scale">;

// Leave room above the bottom edge as iOS browser controls expand and collapse.
export const IOS_DONATE_BOTTOM_INSET = 48;

const iphonePattern = /\biPhone\b/i;
const metaAppPattern = /\b(?:FBAN|FB_IAB)\//i;
const metaVersionPattern = /\bFBAV\//i;
const instagramPattern = /Instagram/i;

export function isIPhoneFacebookOrMessenger(userAgent: string): boolean {
  return iphonePattern.test(userAgent) && !instagramPattern.test(userAgent) &&
    (/\b(?:FBAN|FB_IAB)\/(?:FBIOS|Messenger(?:ForiOS)?)\b/i.test(userAgent) ||
      (metaVersionPattern.test(userAgent) && !metaAppPattern.test(userAgent)));
}

export function getMobileDonateBottomOffset(
  browser: MobileBrowser,
  layoutHeight: number,
  viewport?: VisibleViewport | null,
): number {
  const { userAgent, platform, maxTouchPoints } = browser;
  const ios = iphonePattern.test(userAgent) || /iPad|iPod/i.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1);
  if (!ios) return 0;

  const safari = /Version\//.test(userAgent) && /Safari\//.test(userAgent) &&
    !metaAppPattern.test(userAgent) && !metaVersionPattern.test(userAgent) &&
    !instagramPattern.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
  // The embedded browsers can omit Safari's Version/ and Safari/ tokens.
  if (!safari && !isIPhoneFacebookOrMessenger(userAgent)) return 0;

  // A browser-toolbar resize can leave the layout viewport taller than the
  // visible viewport. Pinch zoom is different and must not create a huge inset.
  const covered = viewport?.scale === 1 && Number.isFinite(layoutHeight) &&
    Number.isFinite(viewport.height) && Number.isFinite(viewport.offsetTop)
    ? Math.max(0, Math.ceil(layoutHeight - viewport.height - viewport.offsetTop))
    : 0;
  return IOS_DONATE_BOTTOM_INSET + covered;
}
