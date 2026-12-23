import { MeiliSearch } from "meilisearch";

export function useMeili() {
  const { meiliHost, meiliReadKey } = useRuntimeConfig();
  return new MeiliSearch({ host: meiliHost, apiKey: meiliReadKey });
}
