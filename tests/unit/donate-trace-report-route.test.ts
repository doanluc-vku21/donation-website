// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/diagnostics/donate-trace/route";
import { DONATE_TRACE_MAX_BYTES, encodeDonateTraceReport } from "@/lib/donate-trace-report";

const secret = "a".repeat(64);
const now = () => Math.floor(Date.now() / 1000);
function invite(expiry: number, key = secret) {
  return `${expiry}.${createHmac("sha256", key).update(`donate-trace:v1:${expiry}`).digest("hex")}`;
}
const snapshot = {
  runId: "0dd57e1a-4e68-4afa-b181-4d5c32834035",
  lines: ["0ms test:started", "58ms click sticky target=donate sinceScroll=2ms", "72ms modal:opened"],
};
const probe = "48ms probe:touchstart point=25,713 dom=page hit=sticky-donate donate=12,690,156,50 scroll=active sinceScroll=48ms y=-514 viewport=0,4,390,791";
function request(body: unknown, bearer = invite(now() + 600)) {
  return new Request("http://localhost/api/diagnostics/donate-trace", {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}` },
    body: JSON.stringify(body),
  });
}
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("Donate timing report receiver", () => {
  it("is disabled without a key and rejects invalid or expired invites", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("DONATE_TRACE_REPORT_SECRET", "");
    expect((await POST(request(snapshot))).status).toBe(404);
    vi.stubEnv("DONATE_TRACE_REPORT_SECRET", secret);
    expect((await POST(request(snapshot, invite(now() + 600, "b".repeat(64))))).status).toBe(403);
    expect((await POST(request(snapshot, invite(now() - 60)))).status).toBe(403);
    expect((await POST(request(snapshot, secret))).status).toBe(403);
    expect(log).not.toHaveBeenCalled();
  });

  it("records only verified timing and rejects arbitrary content in trace lines", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("DONATE_TRACE_REPORT_SECRET", secret);
    expect((await POST(request({ ...snapshot, extra: "discarded" }))).status).toBe(204);
    expect(log).toHaveBeenCalledExactlyOnceWith("[donate-trace-report]", JSON.stringify(snapshot));
    expect((await POST(request({ ...snapshot, lines: ["0ms unknown text"] }))).status).toBe(400);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("accepts the bounded hit-test fields and rejects DOM labels and extra fields", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("DONATE_TRACE_REPORT_SECRET", secret);
    const report = { ...snapshot, lines: [probe, "60ms modal:opened"] };
    expect((await POST(request(report))).status).toBe(204);
    expect(log).toHaveBeenCalledExactlyOnceWith("[donate-trace-report]", JSON.stringify(report));
    for (const line of [
      probe.replace("dom=page", "dom=private-label"),
      probe.replace("point=25,713", "point=10000000,713"),
      `${probe} extra=value`,
    ]) expect((await POST(request({ ...report, lines: [line] }))).status).toBe(400);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("keeps the most recent events within the receiver's byte limit", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("DONATE_TRACE_REPORT_SECRET", secret);
    const lines = Array.from({ length: 80 }, (_, index) => probe.replace(/^48/, String(index)));
    expect((await POST(request({ ...snapshot, lines }))).status).toBe(413);
    const packed = encodeDonateTraceReport(snapshot.runId, lines);
    expect(Buffer.byteLength(packed)).toBeLessThanOrEqual(DONATE_TRACE_MAX_BYTES);
    const report = JSON.parse(packed);
    expect(report.lines).toEqual(lines.slice(-report.lines.length));
    expect(report.lines.length).toBeGreaterThan(40);
    expect((await POST(request(report))).status).toBe(204);
  });
});
