import type { AuditReport, Category } from "@/lib/audit/types";
import { CATEGORY_LABELS } from "./format";

const CATEGORIES: Category[] = ["links", "seo", "performance", "accessibility"];

function baseName(report: AuditReport): string {
  let host = "site";
  try {
    host = new URL(report.targetUrl).hostname;
  } catch {
    /* keep default */
  }
  const date = report.startedAt.slice(0, 10);
  return `site-audit_${host}_${date}`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value: string): string {
  const v = value ?? "";
  if (/[",\r\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function downloadCsv(report: AuditReport): void {
  const rows: string[][] = [
    ["Category", "Severity", "Rule", "Page / Resource", "Detail", "Message"],
  ];
  for (const issue of report.issues) {
    rows.push([
      CATEGORY_LABELS[issue.category],
      issue.severity,
      issue.rule,
      issue.url,
      issue.context ?? "",
      issue.message,
    ]);
  }
  // Prepend a UTF-8 BOM so Excel detects encoding correctly.
  const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  triggerDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
    `${baseName(report)}.csv`
  );
}

export async function downloadPdf(report: AuditReport): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 40;
  let y = 48;

  doc.setFontSize(20);
  doc.setTextColor(20, 24, 40);
  doc.text("Site Audit Report", marginX, y);

  y += 22;
  doc.setFontSize(11);
  doc.setTextColor(90, 100, 120);
  doc.text(report.targetUrl, marginX, y);

  y += 16;
  doc.setFontSize(10);
  doc.text(
    `Generated ${new Date(report.startedAt).toLocaleString()}  ·  ${report.pagesCrawled} page(s) crawled  ·  ${report.summary.totalIssues} issue(s)`,
    marginX,
    y
  );

  y += 22;
  doc.setFontSize(14);
  doc.setTextColor(20, 24, 40);
  doc.text(`Overall score: ${report.summary.overallScore} / 100`, marginX, y);

  // Category summary table
  autoTable(doc, {
    startY: y + 12,
    head: [["Category", "Score", "Errors", "Warnings", "Notices"]],
    body: CATEGORIES.map((c) => {
      const s = report.summary.byCategory[c];
      return [
        CATEGORY_LABELS[c],
        String(s.score),
        String(s.errors),
        String(s.warnings),
        String(s.notices),
      ];
    }),
    headStyles: { fillColor: [91, 140, 255] },
    styles: { fontSize: 10 },
    margin: { left: marginX, right: marginX },
  });

  // Issues table
  const afterSummary =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y + 60;

  doc.setFontSize(13);
  doc.text("Issues", marginX, afterSummary + 28);

  autoTable(doc, {
    startY: afterSummary + 36,
    head: [["Severity", "Category", "Page / Resource", "Message"]],
    body: report.issues.map((i) => [
      i.severity,
      CATEGORY_LABELS[i.category],
      i.context ? `${i.url}\n${i.context}` : i.url,
      i.message,
    ]),
    headStyles: { fillColor: [91, 140, 255] },
    styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 70 },
      2: { cellWidth: 200 },
    },
    margin: { left: marginX, right: marginX },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 0) {
        const sev = String(data.cell.raw);
        if (sev === "error") data.cell.styles.textColor = [200, 40, 60];
        else if (sev === "warning") data.cell.styles.textColor = [180, 110, 20];
        else data.cell.styles.textColor = [40, 110, 180];
      }
    },
  });

  doc.save(`${baseName(report)}.pdf`);
}
