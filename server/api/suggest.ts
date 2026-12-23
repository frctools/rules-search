import { z } from "zod";

export default defineEventHandler(async (event) => {
  const query = await getValidatedQuery(event, (data) =>
    z
      .object({
        query: z.string().trim().default(""),
        year: z
          .string({ coerce: true })
          .default(new Date().getFullYear().toString()),
        sections: z.string().optional(),
      })
      .parse(data),
  );
  if (!query.query) return { hits: [] };

  const client = useMeili();

  const { hits } = await client
    .index(`rules-${query.year}`)
    .search(query.query, {
      limit: 6,
      filter: query.sections || undefined,
      attributesToRetrieve: ["id", "name", "type", "summary", "section"],
      attributesToCrop: ["textContent"],
      cropLength: 14,
      attributesToHighlight: ["textContent"],
      highlightPreTag: "\u0001",
      highlightPostTag: "\u0002",
    });

  setResponseHeader(event, "Cache-Control", "public, max-age=300");
  return {
    hits: hits.map((hit) => {
      const snippet = (
        (hit._formatted?.textContent as string | undefined) ?? ""
      )
        .replace(/\s+/g, " ")
        .trim();
      const repeatsTitle = snippet
        .replace(/[\u0001\u0002]/g, "")
        .startsWith(hit.name);
      return {
        id: hit.id,
        name: hit.name,
        type: hit.type,
        section: hit.section,
        summary: hit.summary,
        snippet: snippet.includes("\u0001") && !repeatsTitle ? snippet : null,
      };
    }),
  };
});
