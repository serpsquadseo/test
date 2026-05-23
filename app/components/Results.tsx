import type {
  AuditReport,
  Category,
  Issue,
} from "@/lib/audit/types";
import {
  CATEGORY_LABELS,
  SEVERITY_ORDER,
  formatBytes,
  scoreColor,
} from "./format";
import { downloadCsv, downloadPdf } from "./export";

const CATEGORIES: Category[] = ["links", "seo", "performance", "accessibility"];

export default function Results({ report }: { report: AuditReport }) {
  const { summary } = report;

  return (
    <div className="results">
      <div className="overview">
        <ScoreRing score={summary.overallScore} />
        <div className="overview-meta">
          <div className="target">{report.targetUrl}</div>
          <div className="sub">
            {report.pagesCrawled} page{report.pagesCrawled === 1 ? "" : "s"}{" "}
            crawled · {summary.totalIssues} issue
            {summary.totalIssues === 1 ? "" : "s"} found ·{" "}
            {(report.durationMs / 1000).toFixed(1)}s
          </div>
        </div>
        <div className="export-actions">
          <button
            type="button"
            className="export-btn"
            onClick={() => downloadCsv(report)}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="export-btn"
            onClick={() => {
              void downloadPdf(report);
            }}
          >
            Export PDF
          </button>
        </div>
      </div>

      <div className="cards">
        {CATEGORIES.map((cat) => {
          const c = summary.byCategory[cat];
          return (
            <div className="cat-card" key={cat}>
              <div className="cat-head">
                <span className="cat-name">{CATEGORY_LABELS[cat]}</span>
                <span
                  className="cat-score"
                  style={{ color: scoreColor(c.score) }}
                >
                  {c.score}
                </span>
              </div>
              <div className="bar">
                <span
                  style={{
                    width: `${c.score}%`,
                    background: scoreColor(c.score),
                  }}
                />
              </div>
              <div className="counts">
                <span>
                  <i className="dot error" />
                  {c.errors}
                </span>
                <span>
                  <i className="dot warning" />
                  {c.warnings}
                </span>
                <span>
                  <i className="dot notice" />
                  {c.notices}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="section-title">Issues by category</h2>
      {summary.totalIssues === 0 ? (
        <div className="empty-good">
          No issues detected across the audited pages. Nice work!
        </div>
      ) : (
        CATEGORIES.map((cat) => (
          <IssueGroup
            key={cat}
            category={cat}
            issues={report.issues.filter((i) => i.category === cat)}
          />
        ))
      )}

      <h2 className="section-title">Crawled pages</h2>
      <table className="pages-table">
        <thead>
          <tr>
            <th>URL</th>
            <th>Status</th>
            <th>Load</th>
            <th>Size</th>
            <th>Issues</th>
          </tr>
        </thead>
        <tbody>
          {report.pages.map((p) => {
            const ok = p.status >= 200 && p.status < 400;
            return (
              <tr key={p.url}>
                <td>
                  <a href={p.url} target="_blank" rel="noreferrer">
                    {shortenUrl(p.url, report.targetUrl)}
                  </a>
                </td>
                <td>
                  <span className={`status-pill ${ok ? "ok" : "bad"}`}>
                    {p.status || "ERR"}
                  </span>
                </td>
                <td>{p.loadTimeMs} ms</td>
                <td>{formatBytes(p.sizeBytes)}</td>
                <td>{p.issues.length}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function IssueGroup({
  category,
  issues,
}: {
  category: Category;
  issues: Issue[];
}) {
  if (issues.length === 0) return null;
  const sorted = [...issues].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );
  return (
    <details className="issue-group" open={issues.length <= 12}>
      <summary>
        <span>{CATEGORY_LABELS[category]}</span>
        <span style={{ color: "var(--muted)", fontWeight: 400 }}>
          {issues.length} issue{issues.length === 1 ? "" : "s"}
        </span>
      </summary>
      {sorted.map((issue, idx) => (
        <div className="issue" key={`${issue.rule}-${idx}`}>
          <span className={`badge ${issue.severity}`}>{issue.severity}</span>
          <div className="body">
            <div className="msg">{issue.message}</div>
            <div className="meta">
              on <code>{issue.url}</code>
              {issue.context ? (
                <>
                  {" "}
                  · <code>{issue.context}</code>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ))}
    </details>
  );
}

function ScoreRing({ score }: { score: number }) {
  const color = scoreColor(score);
  return (
    <div
      className="score-ring"
      style={
        {
          "--val": score,
          "--ring-color": color,
        } as React.CSSProperties
      }
    >
      <div className="inner">
        <div className="num" style={{ color }}>
          {score}
        </div>
        <div className="lbl">SCORE</div>
      </div>
    </div>
  );
}

function shortenUrl(url: string, base: string): string {
  try {
    const u = new URL(url);
    const b = new URL(base);
    if (u.host === b.host) return u.pathname + u.search || "/";
    return url;
  } catch {
    return url;
  }
}
