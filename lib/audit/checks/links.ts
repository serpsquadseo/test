import type { CheerioAPI } from "cheerio";
import { resolveUrl } from "../url";

/** Extract all resolved, http(s) link targets from a parsed page. */
export function extractLinks($: CheerioAPI, baseUrl: string): string[] {
  const links = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const resolved = resolveUrl(href, baseUrl);
    if (resolved) links.add(resolved);
  });
  return [...links];
}
