import { dualPixelHost, metaPixelId, secondaryMetaPixelId } from "@/lib/meta/config";

// Queue only: this script never requests anything over the network. fbevents.js
// replays window.fbq's queue once it arrives, so init/PageView order and the
// event payloads stay exactly as the single-snippet bootstrap produced them.
export const metaPixelQueueScript = `!function(f){
  if (f.fbq) return;
  var n = f.fbq = function () {
    n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
  };
  if (!f._fbq) f._fbq = n;
  n.push = n;
  n.loaded = !0;
  n.version = '2.0';
  n.queue = [];
}(window);
fbq('init', ${JSON.stringify(metaPixelId)});
if (window.location.hostname === ${JSON.stringify(dualPixelHost)} && ${JSON.stringify(metaPixelId)} !== ${JSON.stringify(secondaryMetaPixelId)}) {
  fbq('init', ${JSON.stringify(secondaryMetaPixelId)});
}
fbq('track', 'PageView');
`;

// 246 KB of Pixel SDK plus remote configuration used to compete with the first
// paint and hydration wave on slow mobile connections, so it is not in the
// initial HTML. It loads right after hydration (afterInteractive), not after
// the window load event: waiting for load and an idle callback fired PageView
// about 3.8 s after the click even on desktop, and Meta only counts a landing
// page view once the SDK sends it. The queue above keeps every event.
export const metaPixelLoaderScript = `!function(w, d){
  if (w.__metaPixelSdkRequested) return;
  w.__metaPixelSdkRequested = true;
  var t = d.createElement('script');
  t.async = !0;
  t.src = 'https://connect.facebook.net/en_US/fbevents.js';
  var s = d.getElementsByTagName('script')[0];
  if (s && s.parentNode) s.parentNode.insertBefore(t, s);
  else (d.head || d.body).appendChild(t);
}(window, document);
`;
