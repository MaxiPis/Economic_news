// Pruebas de los archivos históricos, con datos inventados y sin internet.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { finDelDia } from '../src/noticias/fechas.ts';
import { notasBioBio, notasCNN, notasDF, tituloDesdeEnlace } from '../src/noticias/historico.ts';

test('el fin del día respeta el horario de invierno y de verano de Chile', () => {
  assert.equal(finDelDia('2026-05-25').toISOString(), '2026-05-26T03:59:59.000Z');
  assert.equal(finDelDia('2026-12-25').toISOString(), '2026-12-26T02:59:59.000Z');
  assert.throws(() => finDelDia('25-05-2026'), /no es una fecha válida/);
  assert.throws(() => finDelDia('2026-02-31'), /no es una fecha válida/);
});

test('Diario Financiero: usa el título de la imagen y el día de publicación', () => {
  const url = (dia: string, mod: string) => `<url><loc>https://df.cl/internacional/x</loc><lastmod>${mod}</lastmod>
    <image:image><image:loc>https://df.cl/artic/${dia}/imag/a.jpg</image:loc><image:title><![CDATA[Irán &quot;avanza&quot;]]></image:title></image:image></url>`;
  const [mismoDia, editada] = notasDF(url('20260525', '2026-05-25T21:00:00Z') + url('20260525', '2026-06-04T15:00:00Z'));
  assert.equal(mismoDia!.titulo, 'Irán "avanza"');
  assert.equal(mismoDia!.fecha.toISOString(), '2026-05-25T21:00:00.000Z');
  assert.equal(editada!.fecha.toISOString(), '2026-05-25T16:00:00.000Z');
});

test('BioBioChile y CNN Chile: el título sale del enlace', () => {
  assert.equal(tituloDesdeEnlace('https://a.cl/mundo/eeuu-e-iran-firman/'), 'Eeuu e iran firman');
  const bio = notasBioBio('<url><loc>https://b.cl/noticias/internacional/eeuu/2026/05/25/trump-llama.shtml</loc><lastmod>2026-05-25T23:30:00-04:00</lastmod></url>');
  assert.equal(bio[0]!.titulo, 'Trump llama');
  assert.equal(bio[0]!.fecha.toISOString(), '2026-05-26T03:30:00.000Z');
  assert.equal(notasCNN('<url><loc>https://c.cl/mundo/paz/</loc><lastmod>2026-05-25T10:00:00+00:00</lastmod></url>')[0]!.titulo, 'Paz');
});
