import { expect, test } from 'vitest';
import type { Nota } from '../src/noticias/feeds.ts';
import { analizar, prepararTexto, revisar, unificar } from '../src/llm/resumir.ts';

const nota = (titulo: string, descripcion = ''): Nota => ({ medio: 'A', titulo, descripcion, enlace: 'https://a.cl', fecha: new Date() });
const notas = [nota('Trump llama a iran a firmar', 'Estados Unidos espera un acuerdo en 5 días por el Estrecho de Ormuz')];
const respuesta = (cambios = {}) =>
  JSON.stringify({
    titulo: 'Trump llama a Irán a firmar', resumen: 'Estados Unidos espera que Irán firme un acuerdo dentro de 5 días.',
    palabras: ['EE.UU.', 'Irán', 'Ormuz', 'Rusia'], tema: 'diplomacia', paises: ['Irán', 'China'], personas: ['Donald Trump', 'Vladimir Putin'],
    lugares: ['Estrecho de Ormuz'], ...cambios,
  });

test('acepta una respuesta fiel y quita lo que no está en las notas', () => {
  expect(revisar(respuesta(), notas)).toMatchObject({
    titulo: 'Trump llama a Irán a firmar', palabras: ['EE.UU.', 'Irán', 'Ormuz'], paises: ['Irán'], personas: ['Donald Trump'],
  });
});

test('conserva el título original si el modelo cambió las palabras', () => {
  expect(revisar(respuesta({ titulo: 'Trump amenaza a Irán' }), notas).titulo).toBe('Trump llama a iran a firmar');
});

test('rechaza un número inventado y reintenta una vez', async () => {
  expect(() => revisar(respuesta({ resumen: 'Estados Unidos espera que Irán firme dentro de 9 días.' }), notas)).toThrow(/número/);
  const respuestas = ['{}', respuesta()];
  const pedidos: string[] = [];
  const modelo = { nombre: 'x', generar: async (i: string) => (pedidos.push(i), respuestas.shift()!) };
  expect((await analizar(modelo, notas)).tema).toBe('diplomacia');
  expect(pedidos[1]).toMatch(/rechazada/);
});

test('limita el texto a 8 notas y mantiene primero la principal', () => {
  const texto = prepararTexto([nota('Principal'), ...Array.from({ length: 12 }, (_, i) => nota(`Nota ${i}`, i === 11 ? 'con descripción' : ''))]);
  expect(texto.match(/^- /gm)).toHaveLength(8);
  expect(texto.split('\n')[0]).toBe('- Principal');
  expect(texto).toContain('con descripción');
});

test('une las formas de escribir EE.UU.', () => {
  expect(['EEUU', 'EE.UU.', 'EE UU', 'Estados Unidos'].map(unificar)).toEqual(Array(4).fill('EE.UU.'));
  expect(unificar('Embajada de Estados Unidos')).toBe('Embajada de Estados Unidos');
});
