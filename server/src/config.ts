// Settings. Read from the .env file in the root, if it exists, or from the system variables.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENV = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(ENV)) process.loadEnvFile(ENV);

export const LOCAL = 'postgresql://noticias:noticias@127.0.0.1:5433/noticias';

// With --neon, the commands write to the published database.
const useNeon = process.argv.includes('--neon');
if (useNeon && !process.env.NEON_DATABASE_URL) {
  console.error('NEON_DATABASE_URL is missing from the .env file.');
  process.exit(1);
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  databaseUrl: (useNeon ? process.env.NEON_DATABASE_URL : process.env.DATABASE_URL) || LOCAL,
  // Any service compatible with the OpenAI API: llama.cpp, Ollama, Groq, Gemini...
  llmUrl: process.env.LLM_URL || 'http://127.0.0.1:8080/v1',
  llmApiKey: process.env.LLM_API_KEY || '',
  // "none" turns the model off: the site shows the outlet's own description.
  model: process.env.LLM_MODEL || 'gemma-4-e2b',
};
