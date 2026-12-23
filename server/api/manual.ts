import { z } from "zod";
import { parseSection, summaryTitle } from "../../utils/rule";

interface Entry {
  id: string;
  name: string;
  type: string;
  section?: string;
  summary?: string;
  order?: number;
  text?: string;
}

export interface ManualTocSection {
  name: string;
  title: string;
  depth: number;
}

export interface ManualChapter {
  slug: string;
  number: string | null;
  name: string;
  label: string;
  rules: number;
  sections: ManualTocSection[];
}

const sectionPath = (name: string) =>
  /^\d+(\.\d+)*$/.test(name) ? name.split(".").map(Number) : null;

const comparePaths = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] != b[i]) return a[i]! - b[i]!;
  }
  return a.length - b.length;
};

function manualOrder(hits: Entry[]): Entry[] {
  if (hits.length && hits.every((hit) => typeof hit.order == "number")) {
    return [...hits].sort((a, b) => a.order! - b.order!);
  }
  const chapterIndex = new Map<string, number>();
  const keys = new Map<
    Entry,
    { chapter: number; path: number[]; rule: number; index: number }
  >();
  let chapter: string | undefined;
  let path: number[] = [];
  hits.forEach((hit, index) => {
    const label = hit.section ?? "";
    if (!chapterIndex.has(label)) chapterIndex.set(label, index);
    if (label != chapter) {
      chapter = label;
      path = [];
    }
    const own = hit.type == "section" ? sectionPath(hit.name) : null;
    if (own) path = own;
    const number = parseSection(label)?.number;
    keys.set(hit, {
      chapter: number ? Number(number) : 1000 + chapterIndex.get(label)!,
      path: own ?? path,
      rule: own ? 0 : 1,
      index,
    });
  });
  return [...hits].sort((a, b) => {
    const ka = keys.get(a)!;
    const kb = keys.get(b)!;
    return (
      ka.chapter - kb.chapter ||
      comparePaths(ka.path, kb.path) ||
      ka.rule - kb.rule ||
      ka.index - kb.index
    );
  });
}

export default defineEventHandler(async (event) => {
  const query = await getValidatedQuery(event, (data) =>
    z
      .object({
        year: z
          .string({ coerce: true })
          .default(new Date().getFullYear().toString()),
        chapter: z.string().optional(),
      })
      .parse(data),
  );

  const client = useMeili();
  const index = client.index(`rules-${query.year}`);

  const result = await index
    .search<Entry>("", {
      limit: 5000,
      attributesToRetrieve: [
        "id",
        "name",
        "type",
        "section",
        "summary",
        "order",
      ],
    })
    .catch(() => null);
  const hits = result?.hits ?? [];
  if (!hits.length) {
    throw createError({
      statusCode: 404,
      statusMessage: "No manual for this year",
    });
  }
  const ordered = manualOrder(hits);

  const chapters: ManualChapter[] = [];
  const usedSlugs = new Set<string>();
  const slugFor = (name: string) => {
    const slugified =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "manual";
    const base = /^\d/.test(slugified) ? `ch-${slugified}` : slugified;
    let slug = base;
    for (let i = 2; usedSlugs.has(slug); i++) slug = `${base}-${i}`;
    return slug;
  };
  for (const entry of ordered) {
    const number = parseSection(entry.section ?? "")?.number;
    if (number) usedSlugs.add(number);
  }
  const chapterEntries = new Map<string, Entry[]>();
  for (const entry of ordered) {
    const label = entry.section ?? "";
    let chapter = chapters.find((c) => c.label == label);
    if (!chapter) {
      const parsed = parseSection(label);
      const name = parsed?.name.trim() || "Manual";
      const number = parsed?.number ?? null;
      const slug = number ?? slugFor(name);
      usedSlugs.add(slug);
      chapter = {
        slug,
        number,
        name,
        label,
        rules: 0,
        sections: [],
      };
      chapters.push(chapter);
      chapterEntries.set(label, []);
    }
    chapterEntries.get(label)!.push(entry);
    if (entry.type == "section") {
      if (!entry.name.includes(".")) continue;
      chapter.sections.push({
        name: entry.name,
        title: summaryTitle(entry) ?? entry.name,
        depth: entry.name.split(".").length - 1,
      });
    } else {
      chapter.rules++;
    }
  }

  const chapter = chapters.find((c) => c.slug == query.chapter) ?? chapters[0]!;
  const wanted = chapterEntries.get(chapter.label)!;

  const escaped = chapter.label.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const { hits: withText } = await index.search<Entry>("", {
    limit: 5000,
    filter: `section = '${escaped}'`,
    attributesToRetrieve: ["id", "name", "type", "text"],
  });
  const text = new Map(withText.map((hit) => [hit.id, hit.text ?? ""]));

  return {
    chapters,
    chapter: chapter.slug,
    entries: wanted.map((entry) => ({
      id: entry.id,
      name: entry.name,
      type: entry.type,
      text: text.get(entry.id) ?? "",
    })),
  };
});
