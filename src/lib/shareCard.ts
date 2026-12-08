import QRCode from "qrcode";
import type { CityBreakdown, Language, MarketSummary, UserProfile } from "@/lib/types";

type ShareCardOptions = {
  market: MarketSummary;
  user?: UserProfile | null;
  topCity?: CityBreakdown;
  lang: Language;
  shareUrl: string;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Renders a 1200x630 WhatsApp / Social PNG prediction card with a real scannable QR code.
 */
export async function renderPredictionCardDataUrl({
  market,
  user,
  topCity,
  lang,
  shareUrl,
}: ShareCardOptions): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const grad = ctx.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, "#f3f9f8");
  grad.addColorStop(0.55, "#e3f4f1");
  grad.addColorStop(1, "#d5eee9");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 630);

  ctx.strokeStyle = "#0d9488";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 1152, 582);

  // Header Badge
  ctx.fillStyle = "#0d9488";
  ctx.fillRect(52, 52, 224, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 17px 'JetBrains Mono', monospace";
  ctx.fillText("ORACLE ARENA", 74, 77);

  ctx.fillStyle = "#0c2926";
  ctx.font = "bold 15px 'JetBrains Mono', monospace";
  ctx.fillText(`${market.verifiedPct}% OTP-VERIFIED · ZERO MONEY · BRIER SCORED`, 296, 77);

  // Status indicator
  const statusLabel = market.status === "settled" ? "VERIFIED" : market.blackoutMasked ? "SEC 126" : "LIVE";
  const statusColor = market.status === "settled" ? "#0d9488" : market.blackoutMasked ? "#d97706" : "#e11d48";
  ctx.fillStyle = statusColor;
  ctx.font = "bold 16px 'JetBrains Mono', monospace";
  ctx.fillText(statusLabel, 1068, 77);

  // Market Question (up to 2 lines)
  const qText = lang === "hi" && market.questionHi ? market.questionHi : market.question;
  ctx.fillStyle = "#0c2926";
  ctx.font = "800 32px 'Plus Jakarta Sans', system-ui, sans-serif";
  const words = qText.split(" ");
  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if ((line1 + " " + w).length <= 46 && !line2) {
      line1 = line1 ? `${line1} ${w}` : w;
    } else {
      line2 = line2 ? `${line2} ${w}` : w;
    }
  }
  ctx.fillText(line1, 52, 146);
  if (line2) ctx.fillText(line2.slice(0, 50), 52, 188);

  if (topCity && !market.blackoutMasked) {
    ctx.fillStyle = "#ea580c";
    ctx.font = "bold 17px 'JetBrains Mono', monospace";
    ctx.fillText(
      `CITY PULSE: ${topCity.city.toUpperCase()} (${topCity.totalVotes} verified calls)`,
      52,
      228,
    );
  }

  // Contender Bars (or ECI Sec. 126 Masked Notice)
  const sorted = [...market.outcomes].sort((a, b) => b.pct - a.pct).slice(0, 3);
  if (market.blackoutMasked) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(52, 260, 830, 175);
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 260, 830, 175);
    ctx.fillStyle = "#d97706";
    ctx.font = "bold 20px 'JetBrains Mono', monospace";
    ctx.fillText("ECI SECTION 126 QUIET WINDOW ACTIVE", 84, 326);
    ctx.fillStyle = "#4b6e6a";
    ctx.font = "16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Live tallies are masked in compliance with RPA Sec. 126.", 84, 366);
    ctx.fillText("Scan to join civic discussion on Oracle Arena.", 84, 396);
  } else {
    let barY = 266;
    for (const o of sorted) {
      const label = lang === "hi" && o.labelHi ? o.labelHi : o.label;
      ctx.fillStyle = "#0c2926";
      ctx.font = "bold 19px 'JetBrains Mono', monospace";
      ctx.fillText(label.slice(0, 34), 52, barY);

      ctx.fillStyle = o.color;
      ctx.font = "bold 22px 'JetBrains Mono', monospace";
      ctx.fillText(`${o.pct.toFixed(1)}%`, 810, barY);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(52, barY + 12, 830, 20);
      ctx.strokeStyle = "#cce3de";
      ctx.lineWidth = 1;
      ctx.strokeRect(52, barY + 12, 830, 20);

      ctx.fillStyle = o.color;
      ctx.fillRect(52, barY + 12, Math.max(16, (o.pct / 100) * 830), 20);

      barY += 74;
    }
  }

  // Right-side Forecast & Scannable QR Card
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(912, 124, 236, 366);
  ctx.strokeStyle = "#0d9488";
  ctx.lineWidth = 2;
  ctx.strokeRect(912, 124, 236, 366);

  const myCall = market.myOutcomeId
    ? market.outcomes.find((o) => o.id === market.myOutcomeId)
    : sorted[0];

  ctx.fillStyle = "#4b6e6a";
  ctx.font = "bold 13px 'JetBrains Mono', monospace";
  ctx.fillText(market.myOutcomeId ? "MY FORECAST" : "ARENA LEADER", 932, 156);

  ctx.fillStyle = myCall?.color ?? "#0d9488";
  ctx.font = "800 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText((myCall?.label ?? "OPEN").slice(0, 17), 932, 188);

  if (market.myConfidencePct) {
    ctx.fillStyle = "#0c2926";
    ctx.font = "bold 13px 'JetBrains Mono', monospace";
    ctx.fillText(`CERTAINTY: ${market.myConfidencePct}% · ZERO STAKE`, 932, 218);
  }

  ctx.fillStyle = "#0c2926";
  ctx.font = "bold 13px 'JetBrains Mono', monospace";
  ctx.fillText(`ACC: ${(user?.accuracyPct ?? 72.5).toFixed(1)}% · BRIER ${(user?.avgBrier ?? 0.22).toFixed(2)}`, 932, 246);

  ctx.fillStyle = "#ea580c";
  ctx.fillText(`STREAK: ${user?.streakDays ?? 1}D ACTIVE`, 932, 272);

  // Real scannable QR code encoded to exact poll shareUrl
  try {
    const qrDataUrl = await QRCode.toDataURL(shareUrl, {
      width: 156,
      margin: 1,
      color: { dark: "#0c2926", light: "#ffffff" },
    });
    const qrImg = await loadImage(qrDataUrl);
    ctx.drawImage(qrImg, 952, 294, 156, 156);
  } catch {
    // Fallback text if QR render fails in headless env
    ctx.fillStyle = "#4b6e6a";
    ctx.font = "bold 12px monospace";
    ctx.fillText("SCAN LINK", 985, 376);
  }

  ctx.fillStyle = "#4b6e6a";
  ctx.font = "bold 11px 'JetBrains Mono', monospace";
  ctx.fillText("SCAN TO FORECAST", 968, 474);

  // Footer
  ctx.fillStyle = "#0c2926";
  ctx.font = "bold 15px 'JetBrains Mono', monospace";
  ctx.fillText(
    "12-bit SHA-256 Anti-Sybil Shield · MRP Balanced · What is your call?",
    52,
    574,
  );
  ctx.fillStyle = "#0d9488";
  ctx.fillText("Oracle Arena", 1020, 574);

  return canvas.toDataURL("image/png");
}

export function downloadCardPng(dataUrl: string, filename: string) {
  if (!dataUrl) return;
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
