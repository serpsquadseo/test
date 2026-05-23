import * as cheerio from "cheerio";
import {
  fetchPage,
  checkLink,
  mapWithConcurrency,
  type FetchedPage,
} from "./http";
import { normalizeInputUrl, sameHost } from "./url";
import { extractLinks } from "./checks/links";
import { checkSeo } from "./checks/seo";
import { checkAccessibility } from "./checks/accessibility";
import { checkPerformance } from "./checks/performance";
import { checkSiteFiles } from "./checks/site";
import type {
  AuditOptions,
  AuditReport,
  BrokenLink,
  Category,
  CategorySummary,
  Issue,
  PageResult,
} from "./types";

const CRAWL_CONCURRENCY = 4;
const LINK_CHECK_CONCURRENCY = 8;
const MAX_PAGES_CAP = 25;
const MAX_LINKS_TO_CHECK = 200;

const SEVERITY_WEIGHT = { error: 12, warning: 5, notice: 2 } as const;
const CATEGORIES: Category[] = ["links", "seo", "performance", "accessibility"];

export async function runAudit(options: AuditOptions): Promise<AuditReport> {
  const startedAt = new Date();
  const target = normalizeInputUrl(options.url);
  if (!target) {
    throw new Error("Please provide a valid http(s) URL.");
  }
  const maxPages = Math.min(Math.max(1, options.maxPages || 1), MAX_PAGES_CAP);

  // Site-level robots.txt / sitemap.xml checks run in parallel with the crawl.
  const siteFilesPromise = checkSiteFiles(target).catch(() => [] as Issue[]);

  // ---- Crawl (BFS within the same host) ----
  const queue: string[] = [target];
  const queued = new Set<string>([target]);
  const pages: PageResult[] = [];
  // link target -> set of pages that reference it
  const linkSources = new Map<string, Set<string>>();

  while (queue.length > 0 && pages.length < maxPages) {
    const batch = queue.splice(0, Math.min(CRAWL_CONCURRENCY, maxPages - pages.length));
    const fetched = await mapWithConcurrency(batch, CRAWL_CONCURRENCY, fetchPage);

    for (const page of fetched) {
      const { result, links } = analyzePage(page);
      pages.push(result);

      for (const link of links) {
        let set = linkSources.get(link);
        if (!set) {
          set = new Set();
          linkSources.set(link, set);
        }
        set.add(result.url);

        // Enqueue same-host HTML links we haven't seen.
        if (
          sameHost(link, target) &&
          !queued.has(link) &&
          pages.length + queue.length < maxPages
        ) {
          queued.add(link);
          queue.push(link);
        }
      }
    }
  }

  // ---- Broken link checking ----
  const brokenLinks = await findBrokenLinks(
    linkSources,
    target,
    options.checkExternalLinks
  );

  // Surface broken links as issues on the pages that reference them.
  for (const broken of brokenLinks) {
    for (const source of broken.foundOn) {
      const page = pages.find((p) => p.url === source);
      const issue: Issue = {
        category: "links",
        severity: "error",
        rule: "broken-link",
        message: `Broken link returns ${broken.status}.`,
        url: source,
        context: broken.url,
      };
      if (page) page.issues.push(issue);
    }
  }

  const siteIssues = await siteFilesPromise;

  const finishedAt = new Date();
  const allIssues = [...pages.flatMap((p) => p.issues), ...siteIssues];

  return {
    targetUrl: target,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    pagesCrawled: pages.length,
    pages,
    siteIssues,
    issues: allIssues,
    brokenLinks,
    summary: summarize(allIssues),
  };
}

function analyzePage(page: FetchedPage): {
  result: PageResult;
  links: string[];
} {
  const base = page.finalUrl || page.url;

  if (page.error || page.status === 0) {
    return {
      result: {
        url: base,
        status: page.status,
        loadTimeMs: page.loadTimeMs,
        sizeBytes: page.sizeBytes,
        issues: [
          {
            category: "links",
            severity: "error",
            rule: "page-unreachable",
            message: `Page could not be fetched: ${page.error || "unknown error"}.`,
            url: base,
          },
        ],
        error: page.error,
      },
      links: [],
    };
  }

  const issues: Issue[] = [];

  if (page.status >= 400) {
    issues.push({
      category: "links",
      severity: "error",
      rule: "page-error-status",
      message: `Page returned HTTP ${page.status}.`,
      url: base,
    });
  } else if (page.status >= 300) {
    issues.push({
      category: "links",
      severity: "notice",
      rule: "page-redirect",
      message: `Page returned a redirect status (${page.status}).`,
      url: base,
    });
  }

  const contentType = page.headers.get("content-type") ?? "";
  const isHtml = contentType.includes("text/html") || page.body.trimStart().startsWith("<");

  let links: string[] = [];
  let title: string | undefined;

  if (isHtml && page.body) {
    const $ = cheerio.load(page.body);
    title = $("head > title").first().text().trim() || undefined;
    issues.push(...checkSeo($, base));
    issues.push(...checkAccessibility($, base));
    issues.push(...checkPerformance($, page, base));
    links = extractLinks($, base);
  }

  return {
    result: {
      url: base,
      status: page.status,
      loadTimeMs: page.loadTimeMs,
      sizeBytes: page.sizeBytes,
      title,
      issues,
    },
    links,
  };
}

async function findBrokenLinks(
  linkSources: Map<string, Set<string>>,
  target: string,
  checkExternal: boolean
): Promise<BrokenLink[]> {
  let candidates = [...linkSources.keys()];
  if (!checkExternal) {
    candidates = candidates.filter((link) => sameHost(link, target));
  }
  candidates = candidates.slice(0, MAX_LINKS_TO_CHECK);

  const statuses = await mapWithConcurrency(
    candidates,
    LINK_CHECK_CONCURRENCY,
    async (link) => ({ link, ...(await checkLink(link)) })
  );

  const broken: BrokenLink[] = [];
  for (const s of statuses) {
    if (!s.ok) {
      broken.push({
        url: s.link,
        status: s.status,
        foundOn: [...(linkSources.get(s.link) ?? [])],
      });
    }
  }
  return broken;
}

function summarize(issues: Issue[]): AuditReport["summary"] {
  const byCategory = Object.fromEntries(
    CATEGORIES.map((c) => [c, { errors: 0, warnings: 0, notices: 0, score: 100 }])
  ) as Record<Category, CategorySummary>;

  for (const issue of issues) {
    const bucket = byCategory[issue.category];
    if (issue.severity === "error") bucket.errors++;
    else if (issue.severity === "warning") bucket.warnings++;
    else bucket.notices++;
  }

  for (const c of CATEGORIES) {
    const b = byCategory[c];
    const penalty =
      b.errors * SEVERITY_WEIGHT.error +
      b.warnings * SEVERITY_WEIGHT.warning +
      b.notices * SEVERITY_WEIGHT.notice;
    b.score = Math.max(0, 100 - penalty);
  }

  const overallScore = Math.round(
    CATEGORIES.reduce((sum, c) => sum + byCategory[c].score, 0) / CATEGORIES.length
  );

  return {
    byCategory,
    totalIssues: issues.length,
    overallScore,
  };
}
