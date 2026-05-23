import type { CheerioAPI } from "cheerio";
import type { Issue } from "../types";

const MAX_REPORTED = 5;

export function checkAccessibility($: CheerioAPI, url: string): Issue[] {
  const issues: Issue[] = [];
  const add = (
    severity: Issue["severity"],
    rule: string,
    message: string,
    context?: string
  ) =>
    issues.push({
      category: "accessibility",
      severity,
      rule,
      message,
      url,
      context,
    });

  // html lang
  const lang = $("html").attr("lang")?.trim();
  if (!lang) {
    add("error", "missing-lang", "The <html> element has no lang attribute; screen readers can't determine the language.");
  }

  // Images without alt
  const imgsNoAlt = $("img").filter((_, el) => $(el).attr("alt") === undefined);
  if (imgsNoAlt.length > 0) {
    add(
      "error",
      "img-missing-alt",
      `${imgsNoAlt.length} image(s) are missing an alt attribute.`,
      sampleSources(imgsNoAlt, $, "src")
    );
  }

  // Links without discernible text
  let emptyLinks = 0;
  $("a[href]").each((_, el) => {
    const node = $(el);
    const text = node.text().trim();
    const aria = node.attr("aria-label")?.trim();
    const titleAttr = node.attr("title")?.trim();
    const hasImgAlt = node.find("img[alt]").filter((_, img) => ($(img).attr("alt") || "").trim() !== "").length > 0;
    if (!text && !aria && !titleAttr && !hasImgAlt) emptyLinks++;
  });
  if (emptyLinks > 0) {
    add("warning", "link-no-text", `${emptyLinks} link(s) have no discernible text or aria-label.`);
  }

  // Form controls without labels
  let unlabeled = 0;
  $("input, select, textarea").each((_, el) => {
    const node = $(el);
    const type = (node.attr("type") || "").toLowerCase();
    if (type === "hidden" || type === "submit" || type === "button") return;
    const id = node.attr("id");
    const hasLabel = id ? $(`label[for="${cssEscape(id)}"]`).length > 0 : false;
    const wrapped = node.closest("label").length > 0;
    const aria = node.attr("aria-label")?.trim() || node.attr("aria-labelledby")?.trim();
    if (!hasLabel && !wrapped && !aria) unlabeled++;
  });
  if (unlabeled > 0) {
    add("warning", "control-no-label", `${unlabeled} form control(s) have no associated label.`);
  }

  // Buttons without accessible name
  let emptyButtons = 0;
  $("button").each((_, el) => {
    const node = $(el);
    const text = node.text().trim();
    const aria = node.attr("aria-label")?.trim();
    if (!text && !aria) emptyButtons++;
  });
  if (emptyButtons > 0) {
    add("warning", "button-no-text", `${emptyButtons} button(s) have no text or aria-label.`);
  }

  // Heading order
  const levels: number[] = [];
  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    levels.push(Number(el.tagName.substring(1)));
  });
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] - levels[i - 1] > 1) {
      add("notice", "heading-skip", `Heading levels skip from h${levels[i - 1]} to h${levels[i]}, which can confuse assistive tech.`);
      break;
    }
  }

  return issues;
}

function sampleSources(
  selection: ReturnType<CheerioAPI>,
  $: CheerioAPI,
  attr: string
): string {
  const srcs: string[] = [];
  selection.each((_, el) => {
    if (srcs.length >= MAX_REPORTED) return;
    const v = $(el).attr(attr);
    if (v) srcs.push(v);
  });
  const suffix = selection.length > srcs.length ? ", …" : "";
  return srcs.join(", ") + suffix;
}

function cssEscape(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}
