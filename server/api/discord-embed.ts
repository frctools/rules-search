import { Rule } from "../utils";

const MAX_BYTES = 3000;
const ACCENT_COLOR = 0x56a1db;

const byteLength = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).length;

const escapeMarkdown = (text: string) =>
  text.replace(/([\\*_~`|[\]])/g, "\\$1").replace(/^(\s*)([#>-])/gm, "$1\\$2");

const normalize = (text: string) =>
  text
    .replace(/\u00a0+/g, " ")
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .replace(/\s*\n\s*/g, " ")
        .replace(/ {2,}/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n");

const buildBody = (rule: Rule) =>
  rule.additionalContent
    .filter((c) => c.type === "text" || c.type === "box")
    .map((c) => {
      const text = escapeMarkdown(normalize(c.text));
      return c.type === "box"
        ? text
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n")
        : text;
    })
    .filter(Boolean)
    .join("\n\n");

export default defineEventHandler(async (event) => {
  const { year, query } = getQuery(event);
  if (typeof year !== "string" || typeof query !== "string") {
    throw createError({
      statusCode: 400,
      statusMessage: "year and query are required",
    });
  }

  const rule = await $fetch<Rule>("/api/rule", {
    query: { year, query },
  }).catch(() => null);
  if (!rule?.name) {
    throw createError({ statusCode: 404, statusMessage: "No such rule" });
  }

  const origin = getRequestURL(event).origin;
  const ruleUrl = `${origin}/${year}/rule/${rule.name}`;
  const title = `${rule.type.charAt(0).toUpperCase()}${rule.type.slice(1)} ${rule.name}`;
  const image = rule.additionalContent.find((c) => c.type === "image") as
    { src?: string; alt?: string } | undefined;

  const bodyDisplay = { type: 10, content: "" };
  const components: Record<string, unknown>[] = [
    { type: 10, content: `## ${title}\n-# ${year} manual` },
    bodyDisplay,
  ];
  if (image?.src?.startsWith("https://")) {
    components.push({
      type: 12,
      items: [
        {
          media: { url: image.src },
          ...(image.alt ? { description: image.alt.trim().slice(0, 256) } : {}),
        },
      ],
    });
  }
  components.push(
    { type: 14, spacing: 1 },
    {
      type: 1,
      components: [
        { type: 2, style: 5, label: "View rule", url: ruleUrl },
        { type: 2, style: 5, label: "Search rules", url: `${origin}/${year}` },
      ],
    },
  );

  const payload = {
    component: { type: 17, accent_color: ACCENT_COLOR, components },
  };

  const body = (
    buildBody(rule) || escapeMarkdown(normalize(rule.summary ?? ""))
  ).replace(new RegExp(`^${rule.name}\\s*`), "");
  bodyDisplay.content = body;
  if (byteLength(payload) > MAX_BYTES) {
    let lo = 0;
    let hi = body.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      bodyDisplay.content = `${body.slice(0, mid).trimEnd()}…`;
      if (byteLength(payload) <= MAX_BYTES) lo = mid;
      else hi = mid - 1;
    }
    bodyDisplay.content = `${body.slice(0, lo).replace(/\\$/, "").trimEnd()}…`;
  }

  setResponseHeader(event, "content-type", "application/json");
  setResponseHeader(event, "cache-control", "public, max-age=3600");
  return JSON.stringify(payload);
});
