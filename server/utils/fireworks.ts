export const fireworksEnabled = () => !!useRuntimeConfig().fireworksKey;

export async function fireworksJson<T>(options: {
  messages: { role: "system" | "user"; content: string }[];
  schema: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<T> {
  const config = useRuntimeConfig();
  const res = await $fetch<any>(
    "https://api.fireworks.ai/inference/v1/chat/completions",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${config.fireworksKey}` },
      body: {
        model: config.fireworksModel,
        messages: options.messages,
        max_tokens: options.maxTokens ?? 400,
        temperature: options.temperature ?? 0.2,
        reasoning_effort: "none",
        response_format: {
          type: "json_schema",
          json_schema: { name: "response", schema: options.schema },
        },
      },
      timeout: options.timeoutMs ?? 5000,
    },
  );

  const choice = res?.choices?.[0];
  if (choice?.finish_reason == "length")
    throw new Error("Fireworks response truncated (max_tokens)");
  return JSON.parse(choice?.message?.content ?? "") as T;
}
