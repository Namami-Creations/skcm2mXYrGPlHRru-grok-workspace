import type { ChartPoint, ChartTimeframe, Outcome } from "./types.ts";

/**
 * Escapes a single CSV value per RFC 4180 and neutralizes spreadsheet
 * formula injection (CWE-1236) for cells starting with =, +, -, @, tab, or CR.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "oracle-market";
}

function formatIstTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return new Date(ts).toISOString();
  }
}

/**
 * Serializes a market's historical consensus trajectory (Crowd, Top 5% Superforecasters,
 * MRP Census-Balanced, and news catalyst annotations) into an RFC-4180 CSV string.
 */
export function buildConsensusHistoryCsv(params: {
  marketId: string;
  question: string;
  timeframe: ChartTimeframe;
  outcomes: Outcome[];
  points: ChartPoint[];
}): string {
  const { marketId, question, timeframe, outcomes, points } = params;

  const headers: string[] = [
    "Market_ID",
    "Question",
    "Timeframe",
    "Timestamp_UTC",
    "Timestamp_IST",
    "Event_Catalyst",
  ];

  for (const o of outcomes) {
    headers.push(`${o.label} [Crowd %]`);
    headers.push(`${o.label} [Top 5% Superforecasters %]`);
    headers.push(`${o.label} [MRP Balanced %]`);
  }

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const pt of points) {
    const row: Array<string | number> = [
      marketId,
      question,
      timeframe,
      new Date(pt.t).toISOString(),
      formatIstTimestamp(pt.t),
      pt.eventMarker ?? "",
    ];

    for (const o of outcomes) {
      row.push(Number((pt.crowd[o.id] ?? 0).toFixed(2)));
      row.push(Number((pt.superforecaster[o.id] ?? 0).toFixed(2)));
      row.push(Number((pt.balanced[o.id] ?? 0).toFixed(2)));
    }

    lines.push(row.map(escapeCsvCell).join(","));
  }

  return lines.join("\r\n") + "\r\n";
}

/**
 * Triggers an immediate browser download of the historical consensus CSV.
 */
export function downloadConsensusHistoryCsv(params: {
  marketId: string;
  question: string;
  timeframe: ChartTimeframe;
  outcomes: Outcome[];
  points: ChartPoint[];
}): string {
  const csv = buildConsensusHistoryCsv(params);
  const filename = `${sanitizeFilename(params.marketId)}-consensus-${params.timeframe.toLowerCase()}.csv`;
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
