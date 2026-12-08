import { GoogleGenAI } from "@google/genai";
import type { SearchGroundingBrief, SearchGroundingSource } from "../src/lib/types.ts";

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

const groundingCache = new Map<string, { ts: number; data: SearchGroundingBrief }>();
const GROUNDING_TTL_MS = 5 * 60_000;

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

/**
 * Fetches an up-to-date, Google Search-grounded briefing for a forecast question
 * or custom research query using gemini-4-hydrogen with the googleSearch tool.
 */
export async function fetchSearchGroundedBrief(params: {
  marketId: string;
  question: string;
  oracleName: string;
  oracleRule: string;
  queryText?: string;
  forceRefresh?: boolean;
}): Promise<{ brief: SearchGroundingBrief | null; error?: string }> {
  const queryClean = (params.queryText ?? "").trim().slice(0, 200);
  const cacheKey = `${params.marketId}:${queryClean.toLowerCase()}`;

  if (!params.forceRefresh) {
    const cached = groundingCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < GROUNDING_TTL_MS) {
      return { brief: cached.data };
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    return {
      brief: null,
      error:
        "Google Search Grounding is not configured yet. Please check your Gemini API key in Settings > Secrets.",
    };
  }

  const prompt = queryClean
    ? `Research the latest verified facts and recent developments relevant to this Indian forecasting question: "${params.question}". Focus specifically on the user's query: "${queryClean}". Official verification source: ${params.oracleName} (${params.oracleRule}). Provide a concise, neutral, evidence-based brief (3-4 short sentences followed by 3 concise bulleted key facts with dates/numbers where available).`
    : `Research the latest verified news, official announcements, and recent data for this forecasting question: "${params.question}". Official verification source: ${params.oracleName} (${params.oracleRule}). Provide a concise, neutral, evidence-based brief (3-4 short sentences followed by 3 concise bulleted key facts with dates/numbers where available).`;

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "You are a neutral civic research analyst for Oracle Arena India. Ground every statement in up-to-date Google Search results. Never give trading or financial advice. Keep output concise, factual, and easy to scan.",
          tools: [{ googleSearch: {} }],
        },
      });

      const answer = (response.text ?? "").trim();
      const metadata = response.candidates?.[0]?.groundingMetadata;
      const rawChunks = metadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: SearchGroundingSource[] = [];

      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri?.trim();
        const title = chunk?.web?.title?.trim();
        if (!uri || !isSafeHttpUrl(uri) || seenUris.has(uri)) continue;
        seenUris.add(uri);
        sources.push({
          title: title || extractDomain(uri),
          uri,
          domain: extractDomain(uri),
        });
      }

      const webSearchQueries = Array.isArray(metadata?.webSearchQueries)
        ? metadata.webSearchQueries.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, 5)
        : [];

      if (!answer) {
        return {
          brief: null,
          error: "Search Grounding returned an empty response. Please try again.",
        };
      }

      const brief: SearchGroundingBrief = {
        model: "gemini-4-hydrogen",
        query: queryClean || params.question,
        answer,
        sources,
        searchQueries: webSearchQueries,
        generatedAt: Date.now(),
      };

      groundingCache.set(cacheKey, { ts: Date.now(), data: brief });
      return { brief };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|500|503|UNAVAILABLE|DEADLINE_EXCEEDED|timeout/i.test(msg);
      if (!isTransient || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }

  const rawMsg = lastError instanceof Error ? lastError.message : "Unknown upstream error";
  const friendlyError = /API_KEY_INVALID|PERMISSION_DENIED|403/i.test(rawMsg)
    ? "Google Search Grounding could not authenticate with the Gemini API key. Check Settings > Secrets."
    : /RESOURCE_EXHAUSTED|429/i.test(rawMsg)
      ? "Google Search Grounding rate limit reached. Please retry shortly."
      : `Google Search Grounding request failed: ${rawMsg.slice(0, 160)}`;

  return { brief: null, error: friendlyError };
}
