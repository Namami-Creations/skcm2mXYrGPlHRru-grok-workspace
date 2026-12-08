import { Check, Code2, Copy, Download, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { downloadCardPng, renderPredictionCardDataUrl } from "@/lib/shareCard";
import type { CityBreakdown, Language, MarketSummary, UserProfile } from "@/lib/types";

export function BattlegroundModal({
  market,
  user,
  topCity,
  lang = "en",
  onClose,
}: {
  market: MarketSummary;
  user?: UserProfile | null;
  topCity?: CityBreakdown;
  lang?: Language;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [embedTheme, setEmbedTheme] = useState<"light" | "dark">("light");
  const [cardPngUrl, setCardPngUrl] = useState<string>("");

  const sorted = [...market.outcomes].sort((a, b) => b.pct - a.pct);
  const first = sorted[0];
  const second = sorted[1];
  const myOutcome = market.myOutcomeId
    ? market.outcomes.find((o) => o.id === market.myOutcomeId)
    : null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://oracle-arena.app";
  const shareUrl = `${origin}/?poll=${encodeURIComponent(market.id)}`;

  const cityPrefix = topCity && !market.blackoutMasked ? `${topCity.city} says ` : "Live Consensus: ";
  const myCallSnippet = myOutcome
    ? `My call: ${myOutcome.label} (${market.myConfidencePct ?? 70}% conf)! `
    : "";
  const shareLine = market.blackoutMasked
    ? `ECI Section 126 Quiet Window active on "${market.question}" — join civic discussion on Oracle Arena.`
    : `${myCallSnippet}${cityPrefix}${first?.pct.toFixed(1)}% ${first?.label ?? ""} vs ${second?.pct.toFixed(1) ?? "0"}% ${second?.label ?? ""} — "${market.question}" What's your call on Oracle Arena?`;

  const embedHtml = `<iframe src="${origin}/embed/${market.id}?theme=${embedTheme}" width="100%" height="280" style="border:1px solid #cce3de;border-radius:12px;" title="${market.question}"></iframe>`;

  useEffect(() => {
    let active = true;
    void renderPredictionCardDataUrl({ market, user, topCity, lang, shareUrl }).then((url) => {
      if (active) setCardPngUrl(url);
    });
    return () => {
      active = false;
    };
  }, [market, user, topCity, lang, shareUrl]);

  function copyText() {
    navigator.clipboard?.writeText(`${shareLine}\n${shareUrl}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copyEmbed() {
    navigator.clipboard?.writeText(embedHtml);
    setCopiedEmbed(true);
    setTimeout(() => setCopiedEmbed(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-primary/40 bg-surface p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-primary">
            <Share2 className="size-4" />
            Share Forecast Card & Live Embed
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded p-1 text-muted hover:bg-bg hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Rendered 1200x630 PNG Preview with Real Scannable QR Code */}
        {cardPngUrl ? (
          <div className="mt-3 overflow-hidden rounded-lg border border-primary/30 shadow-sm">
            <img
              src={cardPngUrl}
              alt="Oracle Arena Forecast Card Preview"
              className="aspect-[1200/630] w-full object-cover"
            />
          </div>
        ) : (
          <div className="mt-3 flex aspect-[1200/630] items-center justify-center rounded-lg border border-line bg-bg font-mono text-xs text-muted">
            Generating 1200x630 card with scannable QR code...
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-bg/80 px-3 py-2 font-mono text-[11px]">
          <span className="text-fg">
            {myOutcome ? (
              <>
                My Forecast:{" "}
                <strong style={{ color: myOutcome.color }}>
                  {myOutcome.label} ({market.myConfidencePct ?? 70}%)
                </strong>
              </>
            ) : (
              "Cast a forecast to stamp your prediction onto the card."
            )}
          </span>
          <span className="font-bold text-primary tabular-nums">
            Acc {(user?.accuracyPct ?? 72.5).toFixed(1)}% · Brier {(user?.avgBrier ?? 0.22).toFixed(2)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-4">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${shareLine} ${shareUrl}`)}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-md border border-primary/50 bg-primary py-2 font-bold text-white hover:brightness-110"
          >
            WhatsApp
          </a>
          <button
            type="button"
            disabled={!cardPngUrl}
            onClick={() => downloadCardPng(cardPngUrl, `oracle-arena-${market.id}.png`)}
            className="flex items-center justify-center gap-1.5 rounded-md border border-accent/50 bg-accent/15 py-2 font-bold text-accent hover:bg-accent/25 disabled:opacity-50"
          >
            <Download className="size-3.5" />
            PNG Card
          </button>
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareLine)}&url=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-md border border-cyan/50 bg-cyan/15 py-2 font-bold text-cyan hover:bg-cyan/25"
          >
            Post on X
          </a>
          <button
            type="button"
            onClick={copyText}
            className="flex items-center justify-center gap-1.5 rounded-md border border-line bg-bg py-2 text-fg hover:border-primary"
          >
            {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        {/* Journalist Embed Widget */}
        <div className="mt-3 rounded-md border border-line bg-bg/70 p-2.5 font-mono text-[10px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-bold uppercase text-fg">
              <Code2 className="size-3.5 text-primary" />
              Journalist Live Embed (&lt;iframe&gt;)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEmbedTheme(embedTheme === "light" ? "dark" : "light")}
                className="rounded border border-line bg-surface px-2 py-0.5 text-fg hover:border-primary"
              >
                Theme: {embedTheme}
              </button>
              <button
                type="button"
                onClick={copyEmbed}
                className="rounded border border-line bg-surface px-2 py-0.5 font-bold text-primary hover:border-primary"
              >
                {copiedEmbed ? "Copied Code" : "Copy Embed"}
              </button>
            </div>
          </div>
          <code className="mt-1.5 block truncate rounded bg-surface px-2 py-1 text-[10px] text-muted">
            {embedHtml}
          </code>
        </div>
      </div>
    </div>
  );
}
