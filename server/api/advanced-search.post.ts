import type { MeiliSearch, SearchParams } from "meilisearch";
import { z } from "zod";
import type { Rule } from "../utils";
import { htmlToText } from "../../utils/rule";

const requestSchema = z.object({
  query: z.string().min(1),
  year: z.string().default(new Date().getFullYear().toString()),
  sections: z.array(z.string()).default([]),
});

const decisionSchema = z.object({
  satisfied: z.boolean().default(false),
  followupSearches: z.array(z.string()).default([]),
  rerankInstruction: z.string().default(""),
  filterInstruction: z.string().default(""),
});

const rankingSchema = z.object({
  rankedIds: z.array(z.string()).default([]),
  droppedIds: z.array(z.string()).default([]),
  highlights: z
    .array(
      z.object({
        id: z.string(),
        phrases: z.array(z.string()).default([]),
      }),
    )
    .default([]),
});

type Decision = z.infer<typeof decisionSchema>;
type Ranking = z.infer<typeof rankingSchema>;

const escapeFilterValue = (value: string) => value.replace(/'/g, "\\'");

const cleanText = (value: string) =>
  value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const compactHit = (hit: Rule) => ({
  id: hit.id,
  name: hit.name,
  type: hit.type,
  section: (hit as Rule & { section?: string }).section || "",
  summary: cleanText(hit.summary || hit.textContent || "").slice(0, 280),
});

const rankingCandidateHit = (hit: Rule) => ({
  id: hit.id,
  name: hit.name,
  type: hit.type,
  section: (hit as Rule & { section?: string }).section || "",
  text: htmlToText(hit.text || ""),
});

const decisionJsonSchema = {
  type: "object",
  properties: {
    satisfied: { type: "boolean" },
    followupSearches: {
      type: "array",
      maxItems: 4,
      items: { type: "string", maxLength: 120 },
    },
    rerankInstruction: { type: "string", maxLength: 400 },
    filterInstruction: { type: "string", maxLength: 400 },
  },
  required: [
    "satisfied",
    "followupSearches",
    "rerankInstruction",
    "filterInstruction",
  ],
  additionalProperties: false,
};

const rankingJsonSchema = {
  type: "object",
  properties: {
    rankedIds: { type: "array", items: { type: "string" } },
    droppedIds: { type: "array", items: { type: "string" } },
    highlights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          phrases: {
            type: "array",
            maxItems: 5,
            items: { type: "string", maxLength: 160 },
          },
        },
        required: ["id", "phrases"],
        additionalProperties: false,
      },
    },
  },
  required: ["rankedIds", "droppedIds", "highlights"],
  additionalProperties: false,
};

const callFireworks = async (
  step: string,
  options: Parameters<typeof fireworksJson>[0],
): Promise<unknown> => {
  try {
    return await fireworksJson(options);
  } catch (error) {
    const details =
      error instanceof Error ? error.message : "Unknown Fireworks error";
    throw createError({
      statusCode: 502,
      statusMessage: `Fireworks ${step} request failed: ${details.slice(0, 300)}`,
    });
  }
};

const decide = (prompt: string) =>
  callFireworks("decision", {
    messages: [{ role: "user", content: prompt }],
    schema: decisionJsonSchema,
  });

const rank = (prompt: string) =>
  callFireworks("ranking", {
    messages: [{ role: "user", content: prompt }],
    schema: rankingJsonSchema,
    maxTokens: 2500,
    timeoutMs: 8000,
  });

const getGlossary = async (index: ReturnType<MeiliSearch["index"]>) => {
  try {
    const { facetHits } = await index.searchForFacetValues({
      facetName: "section",
      facetQuery: "glossary",
    });
    const sections = [
      ...new Set(
        facetHits
          .map((hit) => hit.value)
          .filter((value) => /glossary/i.test(value)),
      ),
    ];

    const filter = sections.length
      ? sections
          .map((value) => `section = '${escapeFilterValue(value)}'`)
          .join(" OR ")
      : undefined;

    const glossarySearch = await index.search<Rule>("", {
      ...(filter ? { filter } : {}),
      limit: 140,
    });

    const terms = glossarySearch.hits
      .filter((hit) =>
        /glossary/i.test(
          (hit as Rule & { section?: string }).section || hit.summary || "",
        ),
      )
      .slice(0, 80)
      .map(
        (hit) =>
          `- ${hit.name}: ${cleanText(hit.summary || hit.textContent || "").slice(0, 180)}`,
      );

    return terms.join("\n").slice(0, 9000);
  } catch {
    return "";
  }
};

const searchRules = async (
  index: ReturnType<MeiliSearch["index"]>,
  term: string,
  sections: string[],
) => {
  const options: SearchParams = {
    limit: 8,
  };

  options.hybrid = {
    embedder: "default",
    semanticRatio: 0.5,
  };

  if (sections.length) {
    options.filter = sections
      .map((section) => `section = '${escapeFilterValue(section)}'`)
      .join(" OR ");
  }

  const results = await index.search<Rule>(term, options);
  return results.hits;
};

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const query = requestSchema.parse(body || {});

  if (!fireworksEnabled()) {
    throw createError({
      statusCode: 500,
      statusMessage: "FIREWORKS_KEY is missing",
    });
  }

  const client = useMeili();

  const timings: string[] = [];
  const timed = async <T>(name: string, work: () => Promise<T>): Promise<T> => {
    const start = Date.now();
    try {
      return await work();
    } finally {
      timings.push(`${name};dur=${Date.now() - start}`);
    }
  };

  const index = client.index(`rules-${query.year}`);
  const glossary = await timed("glossary", () => getGlossary(index));

  const hitMap = new Map<string, Rule>();
  const usedSearches = new Set<string>();
  let pendingSearches = [query.query];
  let lastDecision: Decision = {
    satisfied: false,
    followupSearches: [],
    rerankInstruction: "",
    filterInstruction: "",
  };
  const maxRounds = 2;

  for (let round = 1; round <= maxRounds; round++) {
    const currentSearches = [
      ...new Set(
        pendingSearches.map((search) => search.trim()).filter(Boolean),
      ),
    ]
      .filter((search) => !usedSearches.has(search))
      .slice(0, 4);

    if (!currentSearches.length) {
      break;
    }

    const roundDetails: Array<{
      search: string;
      hits: ReturnType<typeof compactHit>[];
    }> = [];
    let newHits = 0;

    currentSearches.forEach((search) => usedSearches.add(search));
    const results = await timed(`search${round}`, () =>
      Promise.all(
        currentSearches.map((search) =>
          searchRules(index, search, query.sections),
        ),
      ),
    );
    results.forEach((hits, i) => {
      for (const hit of hits) {
        if (!hitMap.has(hit.id)) {
          newHits += 1;
        }
        hitMap.set(hit.id, hit);
      }
      roundDetails.push({
        search: currentSearches[i],
        hits: hits.map(compactHit),
      });
    });

    const allCompactHits = [...hitMap.values()].slice(0, 30).map(compactHit);

    const decisionPrompt = [
      "You are helping with advanced FRC/FTC manual search quality control.",
      "Decide if we already have enough high-quality results for the original user query.",
      "If not satisfied, suggest up to 4 next search queries that should improve recall/precision.",
      "At least half of followup searches must target implication-related terms: downstream effects, constraints, edge cases, penalties, safety impacts, interactions with other rules, or compliance risks.",
      "When satisfied, provide rerank/filter instructions for a final pass.",
      "Return JSON only using this shape:",
      '{"satisfied":boolean,"followupSearches":string[],"rerankInstruction":string,"filterInstruction":string}',
      "",
      `Original query: ${query.query}`,
      `Round: ${round}/${maxRounds}`,
      `Glossary context:\n${glossary || "No glossary context found."}`,
      `Round search results: ${JSON.stringify(roundDetails)}`,
      `Accumulated hits: ${JSON.stringify(allCompactHits)}`,
      "Be strict: satisfied should be true only if the accumulated hits already answer the query well.",
    ].join("\n");

    const parsedDecision = await timed(`decision${round}`, () =>
      decide(decisionPrompt),
    );
    lastDecision = decisionSchema.parse(parsedDecision);

    if (lastDecision.satisfied) {
      break;
    }

    pendingSearches = lastDecision.followupSearches;
  }

  const collectedHits = [...hitMap.values()];
  let rankedHits = collectedHits;
  let ranking: Ranking = {
    rankedIds: [],
    droppedIds: [],
    highlights: [],
  };

  if (collectedHits.length) {
    const rankingPrompt = [
      "You are finalizing advanced search results for a rules manual query.",
      "Rerank and filter the candidate hits to prioritize relevance and remove low-value results.",
      "Be strict: keep only hits that directly answer or constrain the query (usually 1-6). Put every other hit in droppedIds, list each ID once, and give highlights only for kept hits.",
      "Use any provided instructions from the previous step.",
      "For each relevant kept hit, provide short verbatim highlight phrases from the candidate text.",
      "These should not cross punctuation boundaries and capture key meaningful snippets that justify the ranking- not just top-level summary statements.",
      "Please prioritize highlights that capture implications, constraints, edge cases, penalties, safety impacts, interactions with other rules, or compliance risks mentioned in the hits.",
      "If the specific reason a hit is relavent is later in the hit text or in a list, it is **crucial** to include a highlight phrase that captures that reason, even in blue boxes.",
      "When assessing this, think about the user's original query and what they are likely looking for, and which parts of the hit text best match that intent.",
      "Each phrase should be <= 120 characters and there should be at most 5 phrases per hit.",
      "Return JSON only using this shape:",
      '{"rankedIds":string[],"droppedIds":string[],"highlights":[{"id":string,"phrases":string[]}]}',
      "Only include IDs that exist in the candidate list.",
      "",
      `Original query: ${query.query}`,
      `Rerank instruction: ${lastDecision.rerankInstruction || "none"}`,
      `Filter instruction: ${lastDecision.filterInstruction || "none"}`,
      `Candidate hits with full rule text: ${JSON.stringify(collectedHits.map(rankingCandidateHit))}`,
    ].join("\n");

    try {
      ranking = rankingSchema.parse(
        await timed("ranking", () => rank(rankingPrompt)),
      );
    } catch {
      ranking = {
        rankedIds: collectedHits.map((hit) => hit.id),
        droppedIds: [],
        highlights: [],
      };
    }

    const byId = new Map(collectedHits.map((hit) => [hit.id, hit]));
    const droppedSet = new Set(ranking.droppedIds);
    const ranked = [...new Set(ranking.rankedIds)]
      .map((id) => byId.get(id))
      .filter((hit): hit is Rule => Boolean(hit))
      .filter((hit) => !droppedSet.has(hit.id));

    rankedHits = (
      ranked.length
        ? ranked
        : collectedHits.filter((hit) => !droppedSet.has(hit.id))
    ).slice(0, 12);
  }

  const allowedHighlightIds = new Set(rankedHits.map((hit) => hit.id));
  const highlightsById = new Map(
    ranking.highlights
      .filter((entry) => allowedHighlightIds.has(entry.id))
      .map((entry) => [
        entry.id,
        [
          ...new Set(
            entry.phrases.map((phrase) => phrase.trim()).filter(Boolean),
          ),
        ]
          .slice(0, 5)
          .map((phrase) => phrase.slice(0, 120)),
      ]),
  );

  setResponseHeader(event, "Server-Timing", timings.join(", "));
  return {
    hits: rankedHits.map((hit) => ({
      id: hit.id,
      name: hit.name,
      type: hit.type,
      text: hit.text,
      summary: hit.summary,
      section: (hit as Rule & { section?: string }).section || "",
      highlights: highlightsById.get(hit.id) || [],
    })),
  };
});
