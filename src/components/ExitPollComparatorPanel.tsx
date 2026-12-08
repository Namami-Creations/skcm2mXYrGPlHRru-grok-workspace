import { useEffect, useState } from "react";
import { Award, CheckCircle2, Clock } from "lucide-react";
import type { CalibrationLedgerRecord, Language } from "@/lib/types";

export function ExitPollComparatorPanel({ lang = "en" }: { lang?: Language }) {
  const [records, setRecords] = useState<CalibrationLedgerRecord[]>([]);
  const [avgCrowdBrier, setAvgCrowdBrier] = useState<number | null>(null);
  const [settledCount, setSettledCount] = useState(0);

  useEffect(() => {
    fetch("/api/ledger")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.records) setRecords(data.records);
        if (typeof data?.avgCrowdBrier === "number") setAvgCrowdBrier(data.avgCrowdBrier);
        if (typeof data?.settledCount === "number") setSettledCount(data.settledCount);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="mt-4 rounded-lg border border-line bg-bg/75 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-fg">
          <Award className="size-4 text-primary" />
          <span>
            {lang === "hi"
              ? "सत्यापित Brier स्कोर व परिणाम रिकॉर्ड"
              : "Live Calibration & Verified Outcome Ledger"}
          </span>
        </div>
        <span className="font-mono text-[10px] font-semibold text-primary tabular-nums">
          {settledCount} Verified · Avg Brier {avgCrowdBrier !== null ? avgCrowdBrier.toFixed(3) : "—"}
        </span>
      </div>

      <p className="mt-2 text-xs text-muted">
        Every forecast question verified on Oracle Arena is permanently logged below directly from SQLite—comparing Crowd, Top 5% Superforecasters, and MRP Balanced probabilities against the official public outcome.
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse font-mono text-[11px]">
          <thead>
            <tr className="border-b border-line text-left text-[10px] uppercase text-muted">
              <th className="py-2 pr-3">Question</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Crowd</th>
              <th className="py-2 pr-3 text-cyan">Top 5%</th>
              <th className="py-2 pr-3 text-primary">MRP Balanced</th>
              <th className="py-2 pr-3">Official Result</th>
              <th className="py-2 text-right">Crowd Brier</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} className="border-b border-line/60 last:border-0">
                <td className="max-w-[210px] py-2.5 pr-3 font-sans text-xs font-semibold text-fg">
                  <span className="line-clamp-2">{r.question}</span>
                </td>
                <td className="py-2.5 pr-3">
                  {r.status === "settled" ? (
                    <span className="inline-flex items-center gap-1 font-bold text-primary">
                      <CheckCircle2 className="size-3" /> Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted">
                      <Clock className="size-3" /> Live
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-fg tabular-nums">{r.crowdCall}</td>
                <td className="py-2.5 pr-3 text-cyan tabular-nums">{r.superCall}</td>
                <td className="py-2.5 pr-3 text-primary tabular-nums">{r.balancedCall}</td>
                <td className="py-2.5 pr-3 font-semibold text-fg">{r.officialOutcome}</td>
                <td className="py-2.5 text-right font-bold tabular-nums text-fg">
                  {r.crowdBrier !== null ? r.crowdBrier.toFixed(3) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
