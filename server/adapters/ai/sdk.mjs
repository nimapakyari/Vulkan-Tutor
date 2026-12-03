import { streamText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export async function runSdk(connection, prompt, onUpdate, options) {
  const { kind, baseURL, apiKey } = connection;
  const provider = kind === "openai" ? createOpenAI({ apiKey }) : kind === "anthropic"
    ? createAnthropic({ apiKey }) : createOpenAICompatible({ name: connection.id, baseURL, apiKey });
  const model = kind === "openai" ? provider.responses(options.model) : provider(options.model);
  const input = options.image ? { messages: [{ role: "user", content: [{ type: "text", text: prompt },
    { type: "image", image: Buffer.from(options.image.bytes, "base64"), mediaType: options.image.mediaType }] }] } : { prompt };
  const result = streamText({
    model, ...input, abortSignal: options.signal, maxRetries: 0,
    maxOutputTokens: options.maxOutputTokens,
    ...(options.effort ? { reasoning: options.effort } : {}),
    ...(kind === "openai" ? { providerOptions: { openai: { store: false, ...(options.speed === "fast" ? { serviceTier: "priority" } : {}) } } } : {}),
  });
  let text = "";
  for await (const delta of result.textStream) {
    text += delta;
    onUpdate(text);
  }
  const usage = await result.usage;
  options.onUsage?.({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
    cachedInputTokens: usage.inputTokenDetails?.cacheReadTokens });
  if (!text.trim()) throw new Error("The model did not return any text.");
  return text;
}
