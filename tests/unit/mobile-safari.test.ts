import { describe, expect, it } from "vitest";
import { getMobileSafariBottomOffset } from "@/lib/mobile-safari";

const iphone = {
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1",
  platform: "iPhone", maxTouchPoints: 5,
};

describe("mobile Safari bottom controls", () => {
  it("reserves space above the browser's bottom touch region without viewport hints", () => {
    expect(getMobileSafariBottomOffset(iphone, 844)).toBe(48);
  });

  it("adds only the toolbar-covered portion of the layout viewport", () => {
    expect(getMobileSafariBottomOffset(iphone, 844, { height: 760, offsetTop: 0, scale: 1 })).toBe(132);
    expect(getMobileSafariBottomOffset(iphone, 844, { height: 760, offsetTop: 24, scale: 1 })).toBe(108);
    expect(getMobileSafariBottomOffset(iphone, 760, { height: 760, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("does not move controls down when viewport rounding extends beyond the layout", () => {
    expect(getMobileSafariBottomOffset(iphone, 844, { height: 844.5, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("does not mistake pinch zoom or invalid measurements for browser chrome", () => {
    expect(getMobileSafariBottomOffset(iphone, 844, { height: 400, offsetTop: 80, scale: 2 })).toBe(48);
    expect(getMobileSafariBottomOffset(iphone, 844, { height: NaN, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("recognizes iPad Safari's desktop-style user agent", () => {
    expect(getMobileSafariBottomOffset({ ...iphone, platform: "MacIntel", userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15" }, 844)).toBe(48);
  });

  it.each([
    { ...iphone, platform: "MacIntel", maxTouchPoints: 0, userAgent: "Mozilla/5.0 (Macintosh) Version/26.1 Safari/605.1.15" },
    { ...iphone, platform: "Linux", userAgent: "Mozilla/5.0 (Android) Chrome/140 Safari/537.36" },
    { ...iphone, userAgent: "Mozilla/5.0 (iPhone) CriOS/140 Mobile/15E148 Safari/604.1" },
    { ...iphone, userAgent: iphone.userAgent + " FBAV/500" },
  ])("keeps non-Safari or desktop controls unchanged: %j", browser => {
    expect(getMobileSafariBottomOffset(browser, 844, { height: 760, offsetTop: 0, scale: 1 })).toBe(0);
  });
});
