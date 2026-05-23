import type { CheerioAPI } from "cheerio";
import type { Issue } from "../types";

export function checkSeo($: CheerioAPI, url: string): Issue[] {
  const issues: Issue[] = [];
  const add = (
    severity: Issue["severity"],
    rule: string,
    message: string,
    context?: string
  ) => issues.push({ category: "seo", severity, rule, message, url, context });

  // Title
  const title = $("head > title").first().text().trim();
  if (!title) {
    add("error", "missing-title", "Page has no <title> tag.");
  } else if (title.length < 10) {
    add("warning", "short-title", `Title is very short (${title.length} chars).`, title);
  } else if (title.length > 60) {
    add("warning", "long-title", `Title is long (${title.length} chars); may be truncated in search results.`, title);
  }

  // Meta description
  const desc = $('meta[name="description"]').attr("content")?.trim() ?? "";
  if (!desc) {
    add("warning", "missing-meta-description", "Page has no meta description.");
  } else if (desc.length < 50) {
    add("notice", "short-meta-description", `Meta description is short (${desc.length} chars).`);
  } else if (desc.length > 160) {
    add("notice", "long-meta-description", `Meta description is long (${desc.length} chars); may be truncated.`);
  }

  // H1
  const h1s = $("h1");
  if (h1s.length === 0) {
    add("warning", "missing-h1", "Page has no <h1> heading.");
  } else if (h1s.length > 1) {
    add("notice", "multiple-h1", `Page has ${h1s.length} <h1> headings; prefer a single primary heading.`);
  }

  // Canonical
  if ($('link[rel="canonical"]').length === 0) {
    add("notice", "missing-canonical", "No canonical link tag found.");
  }

  // Viewport
  if ($('meta[name="viewport"]').length === 0) {
    add("warning", "missing-viewport", "No responsive viewport meta tag; page may not be mobile-friendly.");
  }

  // Open Graph
  if ($('meta[property="og:title"]').length === 0) {
    add("notice", "missing-og-title", "No Open Graph title (og:title) for social sharing.");
  }
  if ($('meta[property="og:description"]').length === 0) {
    add("notice", "missing-og-description", "No Open Graph description (og:description) for social sharing.");
  }

  // Robots noindex
  const robots = $('meta[name="robots"]').attr("content")?.toLowerCase() ?? "";
  if (robots.includes("noindex")) {
    add("notice", "noindex", "Page is marked noindex and will be excluded from search engines.");
  }

  return issues;
}
