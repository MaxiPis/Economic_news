// Descargas con un reintento, para que un corte breve no deje fuera a un medio.
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

// Node espera solo 250 ms antes de abandonar una dirección: es poco en una red lenta.
setDefaultAutoSelectFamilyAttemptTimeout(3000);

export async function pedir(url: string, opciones: { agente?: string; limite?: number } = {}): Promise<Response> {
  const { agente = 'Mozilla/5.0 (compatible; lector-rss/1.0)', limite = 20_000 } = opciones;
  for (let intento = 1; ; intento++) {
    let motivo: string;
    let espera = 2000;
    try {
      const respuesta = await fetch(url, { headers: { 'User-Agent': agente }, signal: AbortSignal.timeout(limite) });
      if (respuesta.ok) return respuesta;
      motivo = `HTTP ${respuesta.status}`;
      // 429: el sitio pide esperar. Otros 4xx son un rechazo: insistir no ayuda.
      if (respuesta.status === 429) espera = Math.min(Number(respuesta.headers.get('retry-after')) || 10, 60) * 1000;
      else if (respuesta.status < 500) intento = 2;
    } catch (error) {
      const causa = error instanceof Error ? ((error.cause as { code?: string } | undefined)?.code ?? error.message) : String(error);
      motivo = `sin conexión: ${causa}`;
    }
    if (intento >= 2) throw new Error(motivo);
    await new Promise((listo) => setTimeout(listo, espera));
  }
}
