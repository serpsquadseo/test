import { fetchPage } from "../http";
import type { Issue } from "../types";

/**
 * Site-level checks for robots.txt and sitemap.xml. These run once per audit
 * against the target's origin rather than per crawled page.
 */
export async function checkSiteFiles(target: string): Promise<Issue[]> {
  const origin = new URL(target).origin;
  const issues: Issue[] = [];
  const add = (
    category: Issue["category"],
    severity: Issue["severity"],
    rule: string,
    message: string,
    url: string,
    context?: string
  ) => issues.push({ category, severity, rule, message, url, context });

  // ---- robots.txt ----
  const robotsUrl = `${origin}/robots.txt`;
  const robots = await fetchPage(robotsUrl);
  const sitemapsFromRobots: string[] = [];
  let robotsExists = false;

  if (robots.error || robots.status === 0) {
    add("seo", "notice", "robots-unreachable", `Could not fetch robots.txt (${robots.error || "network error"}).`, robotsUrl);
  } else if (robots.status === 404) {
    add("seo", "notice", "missing-robots", "No robots.txt found; search engines can't read crawl directives.", robotsUrl);
  } else if (robots.status >= 400) {
    add("seo", "warning", "robots-error-status", `robots.txt returned HTTP ${robots.status}.`, robotsUrl);
  } else {
    robotsExists = true;
    const lines = robots.body.split(/\r?\n/);
    let globalAgent = false;
    let blocksAll = false;
    for (const raw of lines) {
      const line = raw.replace(/#.*$/, "").trim();
      if (!line) continue;
      const [keyRaw, ...rest] = line.split(":");
      const key = keyRaw.trim().toLowerCase();
      const value = rest.join(":").trim();
      if (key === "user-agent") {
        globalAgent = value === "*";
      } else if (key === "disallow" && globalAgent && value === "/") {
        blocksAll = true;
      } else if (key === "sitemap" && value) {
        sitemapsFromRobots.push(value);
      }
    }
    if (blocksAll) {
      add("seo", "warning", "robots-blocks-all", "robots.txt disallows all crawling for every user-agent (Disallow: /).", robotsUrl);
    }
    if (sitemapsFromRobots.length === 0) {
      add("seo", "notice", "robots-no-sitemap", "robots.txt does not reference a Sitemap directive.", robotsUrl);
    }
  }

  // ---- sitemap.xml ----
  const sitemapUrl = sitemapsFromRobots[0] ?? `${origin}/sitemap.xml`;
  const sitemap = await fetchPage(sitemapUrl);

  if (sitemap.error || sitemap.status === 0) {
    add("seo", "notice", "sitemap-unreachable", `Could not fetch sitemap (${sitemap.error || "network error"}).`, sitemapUrl);
  } else if (sitemap.status === 404) {
    add("seo", "warning", "missing-sitemap", "No XML sitemap found; search engines may miss pages.", sitemapUrl);
  } else if (sitemap.status >= 400) {
    add("seo", "warning", "sitemap-error-status", `Sitemap returned HTTP ${sitemap.status}.`, sitemapUrl);
  } else {
    const body = sitemap.body;
    const isXml = body.includes("<urlset") || body.includes("<sitemapindex");
    if (!isXml) {
      add("seo", "warning", "sitemap-invalid", "Sitemap response is not valid XML (<urlset>/<sitemapindex> not found).", sitemapUrl);
    } else {
      const locCount = (body.match(/<loc>/g) || []).length;
      if (locCount === 0) {
        add("seo", "notice", "sitemap-empty", "Sitemap contains no <loc> URL entries.", sitemapUrl);
      }
      if (robotsExists && sitemapsFromRobots.length === 0) {
        add("seo", "notice", "sitemap-not-in-robots", "Sitemap exists but is not referenced from robots.txt.", sitemapUrl);
      }
    }
  }

  return issues;
}
