// Connection to the language model. Uses the OpenAI API format, understood by
// llama.cpp, Ollama, Groq, Gemini and others: to change provider, set LLM_URL,
// LLM_MODEL and LLM_API_KEY.
import { config } from '../config.ts';

export interface Model {
  name: string;
  /** Takes instructions and a JSON schema, and returns the text of the answer. */
  generate(instructions: string, text: string, schema: object): Promise<string>;
}

const LOCAL = /\/\/(localhost|127\.0\.0\.1|llm)[:/]/;

export function compatibleModel(name = config.model, url = config.llmUrl, apiKey = config.llmApiKey): Model {
  return {
    name,
    async generate(instructions, text, schema) {
      const response = await fetch(`${url}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiKey && { Authorization: `Bearer ${apiKey}` }) },
        body: JSON.stringify({
          model: name,
          temperature: 0,
          max_tokens: 700,
          response_format: { type: 'json_schema', json_schema: { name: 'story', strict: true, schema: schema } },
          messages: [{ role: 'system', content: instructions }, { role: 'user', content: text }],
          // Locally, reasoning before the answer is turned off because it is very slow on a CPU.
          ...(LOCAL.test(url) && { chat_template_kwargs: { enable_thinking: false } }),
        }),
        signal: AbortSignal.timeout(280_000),
      });
      if (!response.ok) throw new Error(`the model responded ${response.status}: ${(await response.text()).slice(0, 200)}`);
      const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error('the model returned no text');
      return content;
    },
  };
}

/** null if the model is turned off with LLM_MODEL=none. */
export const configuredModel = (): Model | null => (config.model === 'none' ? null : compatibleModel());
