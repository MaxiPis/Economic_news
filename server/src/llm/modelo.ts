// Conexión con el modelo de lenguaje. Para usar otro proveedor, basta con crear otra
// función que cumpla la interfaz Modelo.
import { config } from '../config.ts';

export interface Modelo {
  nombre: string;
  /** Recibe instrucciones y un esquema JSON, y devuelve el texto de la respuesta. */
  generar(instrucciones: string, texto: string, esquema: object): Promise<string>;
}

export function ollama(nombre = config.modelo, url = config.ollama): Modelo {
  return {
    nombre,
    async generar(instrucciones, texto, esquema) {
      const respuesta = await fetch(`${url}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: nombre,
          stream: false,
          think: false,
          format: esquema,
          options: { temperature: 0, num_ctx: 4096, num_predict: 700 },
          messages: [{ role: 'system', content: instrucciones }, { role: 'user', content: texto }],
        }),
        signal: AbortSignal.timeout(240_000),
      });
      if (!respuesta.ok) throw new Error(`Ollama respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 200)}`);
      return ((await respuesta.json()) as { message: { content: string } }).message.content;
    },
  };
}

/** null si el modelo está desactivado con LLM_MODELO=ninguno. */
export const modeloConfigurado = (): Modelo | null => (config.modelo === 'ninguno' ? null : ollama());
