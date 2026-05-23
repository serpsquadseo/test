export type Category = "links" | "seo" | "performance" | "accessibility";

export type Severity = "error" | "warning" | "notice";

export interface Issue {
  category: Category;
  severity: Severity;
  rule: string;
  message: string;
  /** Page URL where the issue was found */
  url: string;
  /** Optional extra detail: the offending link, image src, header, etc. */
  context?: string;
}

export interface PageResult {
  url: string;
  /** HTTP status code, or 0 when the request failed at the network level */
  status: number;
  loadTimeMs: number;
  sizeBytes: number;
  title?: string;
  issues: Issue[];
  /** Set when the page itself could not be fetched/parsed */
  error?: string;
}

export interface BrokenLink {
  url: string;
  status: number | string;
  foundOn: string[];
}

export interface CategorySummary {
  errors: number;
  warnings: number;
  notices: number;
  score: number;
}

export interface AuditReport {
  targetUrl: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  pagesCrawled: number;
  pages: PageResult[];
  /** Site-level issues not tied to a single page (robots.txt, sitemap.xml). */
  siteIssues: Issue[];
  issues: Issue[];
  brokenLinks: BrokenLink[];
  summary: {
    byCategory: Record<Category, CategorySummary>;
    totalIssues: number;
    overallScore: number;
  };
}

export interface AuditOptions {
  url: string;
  maxPages: number;
  checkExternalLinks: boolean;
}
