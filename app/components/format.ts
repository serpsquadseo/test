import type { Category, Severity } from "@/lib/audit/types";

export function scoreColor(score: number): string {
  if (score >= 90) return "var(--good)";
  if (score >= 70) return "var(--warning)";
  return "var(--error)";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CATEGORY_LABELS: Record<Category, string> = {
  links: "Links",
  seo: "SEO",
  performance: "Performance",
  accessibility: "Accessibility",
};

export const SEVERITY_ORDER: Record<Severity, number> = {
  error: 0,
  warning: 1,
  notice: 2,
};
