import { z } from "zod";
import { useYears, useYearsNav } from "../../composables";
import { summaryTitle } from "../../utils/rule";

const requestSchema = z.object({
  text: z.string().trim().min(8).max(200),
  year: z.string().refine((year) => useYears().includes(year)),
});

const SUGGESTIONS_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: { type: "string", minLength: 2, maxLength: 160 },
    },
  },
  required: ["suggestions"],
  additionalProperties: false,
};
const suggestionsSchema = z.object({ suggestions: z.array(z.string()) });

const getRuleIndex = defineCachedFunction(
  async (year: string) => {
    const client = useMeili();
    const { hits } = await client.index(`rules-${year}`).search("", {
      filter: "type = 'rule'",
      limit: 1000,
      attributesToRetrieve: ["name", "type", "summary"],
    });
    return hits
      .map((hit) => `${hit.name} ${summaryTitle(hit as any) ?? ""}`.trim())
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .join("\n");
  },
  { name: "rule-index", maxAge: 60 * 60 * 24, getKey: (year: string) => year },
);

function systemPrompt(year: string, ruleIndex: string) {
  const game = useYearsNav().find((y) => y.value == year);
  const program = year.includes("ftc")
    ? "FIRST Tech Challenge (FTC)"
    : "FIRST Robotics Competition (FRC)";
  const gameName = game?.label.replace(/^\d{4}\s*-\s*/, "") ?? year;
  return `You autocomplete questions that ${program} students and mentors type into a search box for the ${gameName} game manual (${game?.label ?? year} season).

Given the start of a question, suggest the 3 most likely ways the user will finish it.
- Return ONLY the continuation: the text that comes right after what they typed. Do not repeat their text.
- Continue from their exact last character: start with a space if the next word is new, or finish a partly typed word without a space.
- Use this game's real terminology (game pieces, field elements, zones, match periods) as it appears in the rule index below.
- Each finished question is natural, specific, about the rules, under 25 words total, and ends with "?".
- Make the 3 continuations meaningfully different from each other.
- Respond with JSON: {"suggestions": ["<continuation>", "<continuation>", "<continuation>"]}

Rule index for this manual (rule number and headline):
${ruleIndex}`;
}

const suggest = defineCachedFunction(
  async (year: string, text: string): Promise<string[]> => {
    const ruleIndex = await getRuleIndex(year);

    const result = await fireworksJson<unknown>({
      messages: [
        { role: "system", content: systemPrompt(year, ruleIndex) },
        { role: "user", content: text },
      ],
      schema: SUGGESTIONS_SCHEMA,
      maxTokens: 200,
      temperature: 0.4,
      timeoutMs: 2500,
    }).catch(() => ({}));
    const parsed = suggestionsSchema.safeParse(result);
    if (!parsed.success) return [];

    const typed = text.toLowerCase();
    return [
      ...new Set(
        parsed.data.suggestions
          .map((s) =>
            s.trim().toLowerCase().startsWith(typed)
              ? text + s.trim().slice(text.length)
              : text + s,
          )
          .map((s) => s.replace(/\s+/g, " ").trim())
          .filter((s) => s.length > text.length + 2),
      ),
    ].slice(0, 3);
  },
  {
    name: "question-suggest",
    maxAge: 60 * 60,
    validate: (entry) => Array.isArray(entry.value) && entry.value.length > 0,
    getKey: (year: string, text: string) =>
      `${year}:${text.toLowerCase().replace(/\s+/g, " ")}`,
  },
);

export default defineEventHandler(async (event) => {
  if (!fireworksEnabled()) return { suggestions: [], enabled: false };

  if (!isSameOrigin(event)) throw createError({ statusCode: 403 });
  if (
    !(await underRateLimit(event, {
      binding: "QUESTION_SUGGEST_LIMITER",
      limit: 30,
      windowMs: 60_000,
    }))
  ) {
    return { suggestions: [], enabled: true };
  }

  const body = requestSchema.safeParse(await readBody(event));
  if (!body.success) return { suggestions: [], enabled: true };

  try {
    return {
      suggestions: await suggest(body.data.year, body.data.text),
      enabled: true,
    };
  } catch (error) {
    console.error("question-suggest failed", error);
    return { suggestions: [], enabled: true };
  }
});
