import { describe, expect, it } from "vitest";
import { getMobileDonateBottomOffset } from "@/lib/mobile-donate-viewport";

const iphone = {
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1",
  platform: "iPhone", maxTouchPoints: 5,
};

describe("mobile Donate bottom controls", () => {
  it("reserves space above the browser's bottom touch region without viewport hints", () => {
    expect(getMobileDonateBottomOffset(iphone, 844)).toBe(48);
  });

  it("adds only the toolbar-covered portion of the layout viewport", () => {
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 760, offsetTop: 0, scale: 1 })).toBe(132);
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 760, offsetTop: 24, scale: 1 })).toBe(108);
    expect(getMobileDonateBottomOffset(iphone, 760, { height: 760, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("does not move controls down when viewport rounding extends beyond the layout", () => {
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 844.5, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("keeps the bar near the bottom when the layout viewport is far taller than the visible one", () => {
    // The owner's iPhone screenshot placed the bar roughly 280 CSS pixels above
    // the viewport bottom. No browser toolbar is that tall, so the measurement
    // is a viewport artifact and must not lift the bar over the page content.
    expect(getMobileDonateBottomOffset(iphone, 932, { height: 620, offsetTop: 0, scale: 1 })).toBe(48);
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 548, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("still compensates for a gap no taller than the tallest plausible toolbar", () => {
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 748, offsetTop: 0, scale: 1 })).toBe(144);
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 747, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("does not mistake pinch zoom or invalid measurements for browser chrome", () => {
    expect(getMobileDonateBottomOffset(iphone, 844, { height: 400, offsetTop: 80, scale: 2 })).toBe(48);
    expect(getMobileDonateBottomOffset(iphone, 844, { height: NaN, offsetTop: 0, scale: 1 })).toBe(48);
  });

  it("recognizes iPad Safari's desktop-style user agent", () => {
    expect(getMobileDonateBottomOffset({ ...iphone, platform: "MacIntel", userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15" }, 844)).toBe(48);
  });

  it.each([
    "[FBAN/FBIOS;FBAV/494.0.0.50.98;FBMD/iPhone]",
    "[FBAN/MessengerForiOS;FBAV/437.0.0.39.106;FBMD/iPhone]",
    "[FB_IAB/Messenger;FBAV/437.0.0.39.106;FBMD/iPhone]",
    "[FBAV/500.0;FBMD/iPhone]",
  ])("reserves room in iPhone Facebook and Messenger without Safari tokens: %s", appTokens => {
    const browser = {
      ...iphone,
      userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ${appTokens}`,
    };
    expect(getMobileDonateBottomOffset(browser, 844)).toBe(48);
    expect(getMobileDonateBottomOffset(browser, 844, { height: 760, offsetTop: 0, scale: 1 })).toBe(132);
  });

  it.each([
    { ...iphone, platform: "MacIntel", maxTouchPoints: 0, userAgent: "Mozilla/5.0 (Macintosh) Version/26.1 Safari/605.1.15" },
    { ...iphone, platform: "Linux", userAgent: "Mozilla/5.0 (Android) Chrome/140 Safari/537.36 [FB_IAB/FB4A;FBAV/500]" },
    { ...iphone, userAgent: "Mozilla/5.0 (iPhone) CriOS/140 Mobile/15E148 Safari/604.1" },
    { ...iphone, userAgent: iphone.userAgent + " Instagram 400 [FBAV/500]" },
    { ...iphone, userAgent: iphone.userAgent + " [FBAN/OtherApp;FBAV/500]" },
    { ...iphone, platform: "iPad", userAgent: "Mozilla/5.0 (iPad) Mobile/15E148 [FBAN/FBIOS;FBAV/500]" },
  ])("keeps other mobile browsers and desktop controls unchanged: %j", browser => {
    expect(getMobileDonateBottomOffset(browser, 844, { height: 760, offsetTop: 0, scale: 1 })).toBe(0);
  });
});
