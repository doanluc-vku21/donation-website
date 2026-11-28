// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/diagnostics/donate-trace/route";

const secret = "a".repeat(64);
const now = () => Math.floor(Date.now() / 1000);
function invite(expiry: number, key = secret) {
  return `${expiry}.${createHmac("sha256", key).update(`donate-trace:v1:${expiry}`).digest("hex")}`;
}
const snapshot = {
  runId: "0dd57e1a-4e68-4afa-b181-4d5c32834035",
  lines: ["0ms test:started", "58ms click sticky target=donate sinceScroll=2ms", "72ms modal:opened"],
};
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
});
