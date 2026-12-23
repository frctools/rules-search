import { Rule } from "../utils";
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event);

  let id = url.searchParams?.get("id") ?? "";
  let year = url.searchParams.get("year") ?? new Date().getFullYear();
  const client = useMeili();
  const indexName = `rules-${year}`;
  const index = client.index(indexName);
  const searchResults = await index.searchSimilarDocuments<Rule>({
    id: id,
    embedder: "default",
  });
  if (searchResults.hits.length === 0) {
    throw { error: "no such rule" };
  }
  return searchResults.hits.slice(0, 4);
});
