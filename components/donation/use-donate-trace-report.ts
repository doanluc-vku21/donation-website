import { useEffect, useState } from "react";
import { encodeDonateTraceReport } from "@/lib/donate-trace-report";

export function useDonateTraceReport(token: string | undefined, lines: string[]) {
  const [runId, setRunId] = useState<string>();
  const [delivery, setDelivery] = useState<"sent" | "failed">();

  useEffect(() => {
    if (!token || !runId || !lines.length) return;
    const body = encodeDonateTraceReport(runId, lines);
    let current = true;
    function send() {
      void fetch("/api/diagnostics/donate-trace", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body,
        credentials: "omit",
        referrerPolicy: "no-referrer",
        keepalive: true,
      }).then(
        (response) => { if (current) setDelivery(response.ok ? "sent" : "failed"); },
        () => { if (current) setDelivery("failed"); },
      );
    }
    // Group related input and modal records. Send the current snapshot on exit too.
    const timeout = window.setTimeout(send, 400);
    window.addEventListener("pagehide", send);
    return () => {
      current = false;
      window.clearTimeout(timeout);
      window.removeEventListener("pagehide", send);
    };
  }, [token, runId, lines]);

  return { reporting: Boolean(runId), delivery, startReporting: () => setRunId(crypto.randomUUID()) };
}
