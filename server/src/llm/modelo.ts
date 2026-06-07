// Conexión con el modelo de lenguaje. Usa el formato de la API de OpenAI, que entienden
// llama.cpp, Ollama, Groq, Gemini y otros: para cambiar de proveedor bastan LLM_URL,
// LLM_MODELO y LLM_API_KEY.
import { config } from '../config.ts';

export interface Modelo {
  nombre: string;
  /** Recibe instrucciones y un esquema JSON, y devuelve el texto de la respuesta. */
  generar(instrucciones: string, texto: string, esquema: object): Promise<string>;
}

const LOCAL = /\/\/(localhost|127\.0\.0\.1|llm)[:/]/;

export function modeloCompatible(nombre = config.modelo, url = config.llmUrl, clave = config.llmClave): Modelo {
  return {
    nombre,
    async generar(instrucciones, texto, esquema) {
      const respuesta = await fetch(`${url}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(clave && { Authorization: `Bearer ${clave}` }) },
        body: JSON.stringify({
          model: nombre,
          temperature: 0,
          max_tokens: 700,
          response_format: { type: 'json_schema', json_schema: { name: 'noticia', strict: true, schema: esquema } },
          messages: [{ role: 'system', content: instrucciones }, { role: 'user', content: texto }],
          // En local se desactiva el razonamiento previo, que en CPU es muy lento.
          ...(LOCAL.test(url) && { chat_template_kwargs: { enable_thinking: false } }),
        }),
        signal: AbortSignal.timeout(280_000),
      });
      if (!respuesta.ok) throw new Error(`el modelo respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 200)}`);
      const datos = (await respuesta.json()) as { choices?: { message?: { content?: string } }[] };
      const contenido = datos.choices?.[0]?.message?.content;
      if (!contenido) throw new Error('el modelo no devolvió texto');
      return contenido;
    },
  };
}

/** null si el modelo está desactivado con LLM_MODELO=ninguno. */
export const modeloConfigurado = (): Modelo | null => (config.modelo === 'ninguno' ? null : modeloCompatible());
