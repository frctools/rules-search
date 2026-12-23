import { Rule } from "../utils";
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event);

  let query = url.searchParams?.get("query")?.toUpperCase() ?? "";
  let year = url.searchParams.get("year") ?? new Date().getFullYear();
  const client = useMeili();
  if (!/^[A-Z0-9.]+$/.test(query) || !/^[a-z0-9-]+$/.test(String(year))) {
    throw createError({ statusCode: 404, statusMessage: "No such rule" });
  }
  const indexName = `rules-${year}`;
  const index = await client.index(indexName);
  const searchResults = await index
    .search<Rule>(query, { filter: `name = '${query}'` })
    .catch(() => null);
  if (!searchResults?.hits.length) {
    throw createError({ statusCode: 404, statusMessage: "No such rule" });
  }
  const rule = searchResults.hits[0];
  return rule;
});
