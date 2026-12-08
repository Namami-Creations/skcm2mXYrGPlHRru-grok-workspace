export type AppPageId = "forecast" | "chaupal" | "geo" | "debate" | "pro-desk";

export const PAGE_ROUTES: Record<AppPageId, string> = {
  forecast: "/",
  chaupal: "/chaupal",
  geo: "/geo",
  debate: "/debate",
  "pro-desk": "/pro-desk",
};

export const PAGE_ORDER: AppPageId[] = ["forecast", "chaupal", "geo", "debate", "pro-desk"];

export function parsePageFromLocation(pathname: string, search: string): AppPageId {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/chaupal" || clean === "/jan-chaupal" || clean === "/wall") return "chaupal";
  if (clean === "/geo" || clean === "/city-geo") return "geo";
  if (clean === "/debate" || clean === "/debate-rank" || clean === "/leaderboard") return "debate";
  if (clean === "/pro-desk" || clean === "/terminal") return "pro-desk";

  // Deep-link compatibility for group invites like /?group=grp-up-ground
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get("group")) return "chaupal";
  }
  return "forecast";
}

export function buildPageUrl(page: AppPageId, selectedPollId?: string | null): string {
  const basePath = PAGE_ROUTES[page] ?? "/";
  if (!selectedPollId) return basePath;
  const params = new URLSearchParams();
  params.set("poll", selectedPollId);
  return `${basePath}?${params.toString()}`;
}
