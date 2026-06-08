import { useEffect, useState } from 'react';

export interface Image {
  url: string;
  pageUrl: string;
  alt: string;
  author: string;
  license: string;
  licenseUrl: string | null;
}
export interface Article {
  outlet: string;
  title: string;
  url: string;
  publishedAt: string;
}
export interface Story {
  id: number;
  date: string;
  position: number;
  title: string;
  summary: string | null;
  topic: string;
  countries: string[];
  outletCount: number;
  articleCount: number;
  image: Image | null;
  keywords: string[];
  articles: Article[];
}
export interface StoryDetail extends Story {
  otherDays: { id: number; date: string; title: string }[];
}
export interface Day {
  date: string | null;
  items: Story[];
}
export interface Archive {
  page: number;
  pages: number;
  total: number;
  items: Story[];
}
export interface Trending {
  items: { keyword: string; count: number }[];
}

export type State<T> = { data?: T; error?: 'not-found' | 'failure'; retry: () => void };

/** Reads an API route. When the route changes, the previous response is discarded. */
export function useApi<T>(route: string): State<T> {
  const [response, setResponse] = useState<{ route: string; data?: T; error?: 'not-found' | 'failure' }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const control = new AbortController();
    fetch(`/api${route}`, { signal: control.signal })
      .then(async (r) => {
        if (r.status === 404 || r.status === 400) setResponse({ route, error: 'not-found' });
        else if (!r.ok) throw new Error(`HTTP ${r.status}`);
        else setResponse({ route, data: await r.json() });
      })
      .catch(() => {
        if (!control.signal.aborted) setResponse({ route, error: 'failure' });
      });
    return () => control.abort();
  }, [route, attempt]);
  const current = response?.route === route ? response : undefined;
  return {
    data: current?.data,
    error: current?.error,
    retry: () => {
      setResponse(undefined);
      setAttempt((n) => n + 1);
    },
  };
}

/** "2026-05-25" -> "lunes 25 de mayo de 2026" */
export const longDate = (day: string, withWeekday = true) =>
  new Date(`${day}T12:00:00Z`)
    .toLocaleDateString('es-CL', { timeZone: 'UTC', weekday: withWeekday ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric' })
    .replace(',', '');

export const articleTime = (date: string) =>
  new Date(date).toLocaleString('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });

export const TOPICS: Record<string, string> = {
  conflict: 'Conflicto', diplomacy: 'Diplomacia', elections: 'Elecciones', politics: 'Política', protests: 'Protestas',
  markets: 'Mercados', trade: 'Comercio', energy: 'Energía', other: 'Internacional',
};

/** One article per outlet. */
export const onePerOutlet = (articles: Article[]) => [...new Map([...articles].reverse().map((n) => [n.outlet, n])).values()].reverse();
