export const DONATE_TRACE_MAX_BYTES = 8_192;
export const DONATE_TRACE_MAX_LINES = 80;

export function encodeDonateTraceReport(runId: string, lines: string[]): string {
  // Trace lines use ASCII. Reserve the JSON envelope, quotes and separators
  // so long hit-test snapshots still fit the receiver's byte limit.
  let size = JSON.stringify({ runId, lines: [] }).length;
  let start = lines.length;
  while (start > 0) {
    const lineSize = JSON.stringify(lines[start - 1]).length + 1;
    if (size + lineSize > DONATE_TRACE_MAX_BYTES) break;
    size += lineSize;
    start -= 1;
  }
  return JSON.stringify({ runId, lines: lines.slice(start) });
}
