import { useEffect, useState } from 'react';

export interface Imagen {
  url: string;
  pageUrl: string;
  alt: string;
  author: string;
  license: string;
  licenseUrl: string | null;
}
export interface Nota {
  outlet: string;
  title: string;
  url: string;
  publishedAt: string;
}
export interface Noticia {
  id: number;
  date: string;
  position: number;
  title: string;
  summary: string | null;
  topic: string;
  countries: string[];
  outletCount: number;
  articleCount: number;
  image: Imagen | null;
  keywords: string[];
  articles: Nota[];
}
export interface NoticiaCompleta extends Noticia {
  otherDays: { id: number; date: string; title: string }[];
}
export interface Dia {
  date: string | null;
  items: Noticia[];
}
export interface Archivo {
  page: number;
  pages: number;
  total: number;
  items: Noticia[];
}
export interface Tendencias {
  items: { keyword: string; count: number }[];
}

export type Estado<T> = { datos?: T; error?: 'no-existe' | 'falla'; reintentar: () => void };

/** Lee una ruta de la API. Al cambiar de ruta, descarta la respuesta anterior. */
export function useApi<T>(ruta: string): Estado<T> {
  const [respuesta, setRespuesta] = useState<{ ruta: string; datos?: T; error?: 'no-existe' | 'falla' }>();
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    const control = new AbortController();
    fetch(`/api${ruta}`, { signal: control.signal })
      .then(async (r) => {
        if (r.status === 404 || r.status === 400) setRespuesta({ ruta, error: 'no-existe' });
        else if (!r.ok) throw new Error(`HTTP ${r.status}`);
        else setRespuesta({ ruta, datos: await r.json() });
      })
      .catch(() => {
        if (!control.signal.aborted) setRespuesta({ ruta, error: 'falla' });
      });
    return () => control.abort();
  }, [ruta, intento]);
  const vigente = respuesta?.ruta === ruta ? respuesta : undefined;
  return {
    datos: vigente?.datos,
    error: vigente?.error,
    reintentar: () => {
      setRespuesta(undefined);
      setIntento((n) => n + 1);
    },
  };
}

/** "2026-05-25" -> "lunes 25 de mayo de 2026" */
export const fechaLarga = (dia: string, conDia = true) =>
  new Date(`${dia}T12:00:00Z`)
    .toLocaleDateString('es-CL', { timeZone: 'UTC', weekday: conDia ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric' })
    .replace(',', '');

export const horaDeNota = (fecha: string) =>
  new Date(fecha).toLocaleString('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });

export const TEMAS: Record<string, string> = {
  conflicto: 'Conflicto', diplomacia: 'Diplomacia', elecciones: 'Elecciones', politica: 'Política', protestas: 'Protestas',
  mercados: 'Mercados', comercio: 'Comercio', energia: 'Energía', otro: 'Internacional',
};

/** Una nota por medio. */
export const porMedio = (notas: Nota[]) => [...new Map([...notas].reverse().map((n) => [n.outlet, n])).values()].reverse();
