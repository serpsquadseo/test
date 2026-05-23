"use client";

import { useState } from "react";
import type { AuditReport } from "@/lib/audit/types";
import Results from "./components/Results";

export default function Home() {
  const [url, setUrl] = useState("");
  const [maxPages, setMaxPages] = useState(5);
  const [checkExternal, setCheckExternal] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);

  async function runAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          maxPages,
          checkExternalLinks: checkExternal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Audit failed.");
      } else {
        setReport(data as AuditReport);
      }
    } catch {
      setError("Could not reach the audit service. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container">
      <div className="header">
        <h1>
          <span className="gradient">Site Audit</span>
        </h1>
        <p className="tagline">
          Scan any website for broken links, SEO problems, performance issues,
          and accessibility errors.
        </p>
      </div>

      <form className="audit-form" onSubmit={runAudit}>
        <div className="form-row">
          <input
            type="text"
            placeholder="example.com or https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
            aria-label="Website URL to audit"
          />
          <button type="submit" disabled={loading || !url.trim()}>
            {loading ? "Auditing…" : "Run audit"}
          </button>
        </div>
        <div className="options">
          <label>
            Pages to crawl
            <select
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              disabled={loading}
            >
              <option value={1}>1</option>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={checkExternal}
              onChange={(e) => setCheckExternal(e.target.checked)}
              disabled={loading}
            />
            Check external links
          </label>
        </div>
        {error ? <div className="error-banner">{error}</div> : null}
      </form>

      {loading ? (
        <div className="loading">
          <div className="spinner" />
          <span>Crawling pages and running checks…</span>
        </div>
      ) : null}

      {report ? <Results report={report} /> : null}

      <div className="footer">
        Site Audit · crawls same-domain pages and reports issues across four
        categories.
      </div>
    </main>
  );
}
