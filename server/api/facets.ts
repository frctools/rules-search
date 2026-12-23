import { Rule } from "../utils";
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event);

  let facet = url.searchParams?.get("facet") ?? "";
  let year = url.searchParams.get("year") ?? new Date().getFullYear();
  const client = useMeili();
  const indexName = `rules-${year}`;
  const index = await client.index(indexName);
  const { facetHits } = await index.searchForFacetValues({ facetName: facet });
  return facetHits;
});
