import { createHmac, timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";

const maxBytes = 8_192;
const secretFormat = /^[a-f0-9]{64}$/;
const inviteFormat = /^Bearer (\d{10})\.([a-f0-9]{64})$/;
const runIdFormat = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const lineFormat = /^\d{1,9}ms (?:ready earlyClickCapture=(?:true|false)|scroll:(?:start|idle \(200ms\))|modal:(?:request|opened|closed)|test:(?:started|first-tap-missed)|(?:touchstart|touchend|touchcancel|pointerdown|pointerup|pointercancel|click) (?:sticky|inline|other) target=(?:donate|other) sinceScroll=(?:none|\d{1,9}ms))$/;

function isTimingLog(value: unknown): value is { runId: string; lines: string[] } {
  if (!value || typeof value !== "object" || !("runId" in value) || !("lines" in value)) return false;
  return typeof value.runId === "string" && runIdFormat.test(value.runId) &&
    Array.isArray(value.lines) && value.lines.length > 0 && value.lines.length <= 80 &&
    value.lines.every((line) => typeof line === "string" && lineFormat.test(line));
}

export async function POST(request: Request) {
  const secret = process.env.DONATE_TRACE_REPORT_SECRET;
  if (!secret || !secretFormat.test(secret)) return new Response(null, { status: 404 });

  const invite = inviteFormat.exec(request.headers.get("authorization") ?? "");
  if (!invite || Number(invite[1]) <= Math.floor(Date.now() / 1000)) {
    return new Response(null, { status: 403 });
  }
  const signature = createHmac("sha256", secret).update(`donate-trace:v1:${invite[1]}`).digest();
  if (!timingSafeEqual(Buffer.from(invite[2], "hex"), signature)) {
    return new Response(null, { status: 403 });
  }

  if (Number(request.headers.get("content-length")) > maxBytes) return new Response(null, { status: 413 });
  const body = await request.text();
  if (Buffer.byteLength(body) > maxBytes) return new Response(null, { status: 413 });

  let report: unknown;
  try {
    report = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!isTimingLog(report)) return new Response(null, { status: 400 });

  // Only the allowlisted fields go to the private function log.
  console.info("[donate-trace-report]", JSON.stringify({ runId: report.runId, lines: report.lines }));
  return new Response(null, { status: 204 });
}
