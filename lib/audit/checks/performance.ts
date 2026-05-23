import type { CheerioAPI } from "cheerio";
import type { Issue } from "../types";
import type { FetchedPage } from "../http";

const SLOW_MS = 3000;
const NOTICE_MS = 1200;
const LARGE_BYTES = 1_000_000;
const NOTICE_BYTES = 500_000;

export function checkPerformance(
  $: CheerioAPI,
  page: FetchedPage,
  url: string
): Issue[] {
  const issues: Issue[] = [];
  const add = (
    severity: Issue["severity"],
    rule: string,
    message: string,
    context?: string
  ) =>
    issues.push({
      category: "performance",
      severity,
      rule,
      message,
      url,
      context,
    });

  // Load time
  if (page.loadTimeMs > SLOW_MS) {
    add("warning", "slow-response", `Server responded slowly (${page.loadTimeMs} ms).`);
  } else if (page.loadTimeMs > NOTICE_MS) {
    add("notice", "moderate-response", `Response time is moderate (${page.loadTimeMs} ms).`);
  }

  // HTML size
  if (page.sizeBytes > LARGE_BYTES) {
    add("warning", "large-html", `HTML document is large (${formatBytes(page.sizeBytes)}).`);
  } else if (page.sizeBytes > NOTICE_BYTES) {
    add("notice", "moderate-html", `HTML document is fairly large (${formatBytes(page.sizeBytes)}).`);
  }

  // Compression
  const encoding = page.headers.get("content-encoding")?.toLowerCase() ?? "";
  if (!encoding && page.sizeBytes > 50_000) {
    add("notice", "no-compression", "Response is not compressed (no gzip/br Content-Encoding header).");
  }

  // Caching
  const cacheControl = page.headers.get("cache-control");
  if (!cacheControl) {
    add("notice", "no-cache-control", "No Cache-Control header; static responses won't be cached efficiently.");
  }

  // Render-blocking / asset volume (best-effort, parsed from HTML only)
  const scripts = $("script[src]").length;
  const styles = $('link[rel="stylesheet"]').length;
  if (scripts > 30) {
    add("notice", "many-scripts", `Page references ${scripts} external scripts, which can slow loading.`);
  }
  if (styles > 10) {
    add("notice", "many-stylesheets", `Page references ${styles} stylesheets.`);
  }
  const blockingScripts = $("head script[src]").filter(
    (_, el) => $(el).attr("async") === undefined && $(el).attr("defer") === undefined
  ).length;
  if (blockingScripts > 0) {
    add("notice", "render-blocking-js", `${blockingScripts} script(s) in <head> are render-blocking (no async/defer).`);
  }

  return issues;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
