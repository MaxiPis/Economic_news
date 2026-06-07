// Configuración. Se lee del archivo .env de la raíz, si existe, o de las variables del sistema.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENV = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(ENV)) process.loadEnvFile(ENV);

export const LOCAL = 'postgresql://noticias:noticias@127.0.0.1:5433/noticias';

// Con --neon, los comandos escriben en la base de datos publicada.
const enNeon = process.argv.includes('--neon');
if (enNeon && !process.env.NEON_DATABASE_URL) {
  console.error('Falta NEON_DATABASE_URL en el archivo .env.');
  process.exit(1);
}

export const config = {
  puerto: Number(process.env.PORT) || 3000,
  baseDeDatos: (enNeon ? process.env.NEON_DATABASE_URL : process.env.DATABASE_URL) || LOCAL,
  // Cualquier servicio compatible con la API de OpenAI: llama.cpp, Ollama, Groq, Gemini...
  llmUrl: process.env.LLM_URL || 'http://127.0.0.1:8080/v1',
  llmClave: process.env.LLM_API_KEY || '',
  // "ninguno" desactiva el modelo: la web muestra la descripción del medio.
  modelo: process.env.LLM_MODELO || 'gemma-4-e2b',
};
