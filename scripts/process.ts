// Joins the steps: filter, group, compare with yesterday and save. Uses no internet, so it can be tested.
import type { Article } from '../server/src/news/feeds.ts';
import { recentUnique } from '../server/src/news/feeds.ts';
import { chileDay, chileTime, addDays } from '../server/src/news/dates.ts';
import { SETTINGS } from '../server/src/news/word-lists.ts';
import { groupArticles, pickTop, isRepeated, filterArticle, repeatedKeywords } from '../server/src/news/selection.ts';
import type { Row } from './excel.ts';
import { DATE_COLUMN, KEYWORDS, HEADLINES, TOP, openWorkbook, link, saveWorkbook, readRows, replaceDay, text } from './excel.ts';

const rowToArticle = (row: Row): Article => ({
  outlet: text(row.Medio),
  title: text(row.Título),
  link: text(row.Enlace),
  date: new Date(0), // not used when comparing
  description: text(row.Descripción),
});

export async function processHeadlines(all: Article[], now: Date, file: string) {
  const today = chileDay(now);
  const workbook = await openWorkbook(file);

  const recent = recentUnique(all, now, SETTINGS.hours);
  const checked = recent.map((article) => ({ article, ...filterArticle(article) }));
  const used = checked.filter((r) => r.use).map((r) => r.article);
  const keywords = repeatedKeywords(used);
  const groups = groupArticles(used);
  const top = pickTop(groups);

  // What was saved before: the groups in one day's Top 5, with their articles.
  const oldHeadlines = readRows(workbook, HEADLINES);
  const oldTop = readRows(workbook, TOP);
  const articlesOfGroup = (day: string, group: string) =>
    oldHeadlines.filter((f) => text(f[DATE_COLUMN]) === day && text(f.Grupo) === group).map(rowToArticle);
  const yesterday = addDays(today, -1);
  const yesterdayGroups = oldTop
    .filter((f) => text(f[DATE_COLUMN]) === yesterday)
    .map((f) => articlesOfGroup(yesterday, text(f.Grupo)));

  const chosen = top.map((group) => ({
    ...group,
    number: groups.indexOf(group) + 1,
    repeated: isRepeated(group, yesterdayGroups),
  }));

  const headlineRows = checked.map(({ article, use, reason }): Row => ({
    [DATE_COLUMN]: today,
    Medio: article.outlet,
    Título: article.title,
    Enlace: link(article.link),
    Publicada: chileTime(article.date),
    Descripción: article.description,
    '¿Se usa?': use ? 'Sí' : 'No',
    Motivo: reason,
    Grupo: use ? groups.findIndex((g) => g.articles.includes(article)) + 1 : null,
  }));
  const keywordRows = keywords.map((p): Row => ({
    [DATE_COLUMN]: today,
    Palabra: p.keyword,
    'N° medios': p.outlets.length,
    'N° notas': p.articles.length,
    Medios: p.outlets.join(', '),
    Ejemplo: p.articles[0]!.title,
  }));
  const topRows = chosen.map((g, i): Row => ({
    [DATE_COLUMN]: today,
    Puesto: i + 1,
    Título: g.articles[0]!.title,
    Enlace: link(g.articles[0]!.link),
    'N° medios': g.outlets.length,
    Medios: g.outlets.join(', '),
    'N° notas': g.articles.length,
    'Palabras clave': g.keywords.join(', '),
    'Última nota': chileTime(g.latest),
    'Repetida de ayer': g.repeated ? 'Sí' : 'No',
    Grupo: g.number,
    'Titulares del grupo': g.articles.map((n) => `• ${n.outlet}: ${n.title}`).join('\n'),
  }));

  const sameColumn = (column: string) => (newRow: Row, oldRows: Row[]) =>
    oldRows.find((v) => text(v[column]) === text(newRow[column]));

  // A Top 5 event "did not change" if it shares at least half of its articles with the previous one.
  const sameEvent = (newRow: Row, oldRows: Row[]) => {
    const links = groups[Number(newRow.Grupo) - 1]!.articles.map((n) => n.link);
    return oldRows.find((v) => {
      const before = articlesOfGroup(today, text(v.Grupo)).map((n) => n.link);
      const common = before.filter((e) => links.includes(e)).length;
      return common / new Set([...before, ...links]).size >= 0.5;
    });
  };

  const lost =
    replaceDay(workbook, HEADLINES, today, headlineRows, sameColumn('Enlace')) +
    replaceDay(workbook, KEYWORDS, today, keywordRows, sameColumn('Palabra')) +
    replaceDay(workbook, TOP, today, topRows, sameEvent);
  await saveWorkbook(workbook, file);

  return { today, recent, used, keywords, top: chosen, lost };
}
