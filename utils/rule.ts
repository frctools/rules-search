const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

const CP1252: Record<string, string> = {
  "\x91": "‘",
  "\x92": "’",
  "\x93": "“",
  "\x94": "”",
  "\x96": "–",
  "\x97": "—",
};
export const fixCp1252 = (text: string) =>
  text.replace(/[\x91-\x94\x96\x97]/g, (c) => CP1252[c] ?? c);

export const htmlToText = (html: string) =>
  fixCp1252(
    html
      .replace(/<[^>]+>/g, "")
      .replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e] ?? e)
      .replace(/\s+/g, " ")
      .trim(),
  );

export interface RuleHeading {
  title: string;
  lead: string;
}

export function ruleHeading(html?: string | null): RuleHeading | null {
  if (!html) return null;
  const first = html.match(
    /<p class="RuleNumber[^"]*"[^>]*>([\s\S]*?)<\/p>/,
  )?.[1];
  if (!first) return null;
  const text = htmlToText(first).replace(/^[A-Z]{1,3}\d{2,4}[a-z]?\s*/, "");
  const lead = text.match(/^\*?\s*(.+?[.!?])(?=\s|$)/)?.[0];
  if (!lead || lead.length > 160) return null;
  const title = lead
    .replace(/^\*\s*/, "")
    .replace(/\.$/, "")
    .trim();
  return title ? { title, lead } : null;
}

export function ruleExcerpt(rule: {
  name: string;
  summary?: string;
  text?: string;
}): string {
  const heading = ruleHeading(rule.text);
  let text = fixCp1252((rule.summary ?? "").replace(/\s+/g, " ").trim());
  text = text
    .replace(new RegExp(`^${rule.name}\\s*`), "")
    .replace(/^\*\s*/, "");
  if (heading) {
    const h = heading.title.replace(/\s+/g, " ");
    if (text.toLowerCase().startsWith(h.toLowerCase())) {
      text = text.slice(h.length).replace(/^[.:\s]+/, "");
    }
  }
  return text;
}

export function parseSection(
  section?: string | null,
): { number: string | null; name: string } | null {
  if (!section) return null;
  const m = section.match(/^\s*(\d+)\s*[-–]\s*(.+?)(?:\s*\([A-Z]+\))?\s*$/);
  return m
    ? { number: m[1], name: m[2] }
    : { number: null, name: section.trim() };
}

export function sectionHeading(
  html?: string | null,
): { title: string; body: string } | null {
  if (!html) return null;
  const m = html.match(/^\s*<h(\d)[^>]*>([\s\S]*?)<\/h\1>/);
  if (!m) return null;
  const title = htmlToText(m[2]).replace(/^\d+(\.\d+)*\s*/, "");
  if (!title) return null;
  const body = html.slice(m[0].length);
  return { title, body: htmlToText(body) ? body : "" };
}

export function summaryTitle(entry: {
  name: string;
  type: string;
  summary?: string;
}): string | null {
  const name = entry.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (entry.type == "section") {
    const summary = fixCp1252(entry.summary ?? "").replace(
      /^\s*\d+(\.\d+)*/,
      "",
    );
    return (
      summary
        .split("\n")
        .map((l) => l.trim())
        .find(Boolean) ?? null
    );
  }
  const summary = fixCp1252(entry.summary ?? "").replace(
    new RegExp(`^\\s*${name}`),
    "",
  );
  const lead = summary
    .replace(/\s+/g, " ")
    .trim()
    .match(/^\*?\s*(.+?[.!?])(?=\s|$)/)?.[1];
  return lead && lead.length <= 160 ? lead.replace(/\.$/, "") : null;
}

export function manualAnchor(entry: { name: string; type: string }): string {
  return entry.type == "section"
    ? `section-${entry.name.replace(/\./g, "-")}`
    : entry.name;
}

export function manualLink(
  year: string,
  entry: { name: string; type: string; section?: string | null },
): string {
  const chapter = parseSection(entry.section)?.number;
  return `/${year}/manual${chapter ? `/${chapter}` : ""}#${manualAnchor(entry)}`;
}
