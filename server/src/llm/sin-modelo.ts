// Alternativa cuando no hay modelo o su respuesta no sirve: reglas simples sobre el texto.
import type { Nota } from '../noticias/feeds.ts';
import { nombra, normalizar } from '../noticias/seleccion.ts';
import { type Analisis, type Tema, unificar } from './resumir.ts';

// En orden: gana el primero que aparezca en los titulares.
const REGLAS: [Tema, RegExp][] = [
  ['mercados', /\b(wall street|bolsas?|dolar|ipsa|acciones|mercados?|fed|tasas?|inflacion)\b/],
  ['elecciones', /\b(eleccion\w*|elector\w*|encuestas?|presidenciales|candidat\w*|balotaje|segunda vuelta)\b/],
  ['protestas', /\b(protestas?|manifesta\w*|huelgas?|paro nacional|bloqueos)\b/],
  ['conflicto', /\b(ataques?|bombarde\w*|misil\w*|guerra|drones?|ofensiva|militar\w*|tropas|muertos|fallecidos)\b/],
  ['comercio', /\b(arancel\w*|comercio|comercial\w*|exporta\w*|importaci\w*)\b/],
  ['energia', /\b(petrole\w*|crudo|gas|energ\w*|opep|ormuz)\b/],
  ['diplomacia', /\b(acuerdos?|pacto|cumbre|onu|canciller\w*|embaja\w*|diploma\w*|tregua|sanciones)\b/],
  ['politica', /\b(president\w*|gobierno|congreso|senado|parlament\w*|ministr\w*)\b/],
];

// Artículos de Wikipedia de los nombres más frecuentes, para poder buscar una foto sin adivinar.
const PERSONAS: Record<string, string> = {
  trump: 'Donald Trump', putin: 'Vladímir Putin', zelenski: 'Volodímir Zelenski', netanyahu: 'Benjamín Netanyahu', milei: 'Javier Milei',
  lula: 'Luiz Inácio Lula da Silva', petro: 'Gustavo Petro', sheinbaum: 'Claudia Sheinbaum', macron: 'Emmanuel Macron', rubio: 'Marco Rubio',
  'rodrigo paz': 'Rodrigo Paz Pereira', 'evo morales': 'Evo Morales', guterres: 'António Guterres', kast: 'José Antonio Kast', 'xi jinping': 'Xi Jinping',
};
const LUGARES: Record<string, string> = {
  'wall street': 'Wall Street', ormuz: 'Estrecho de Ormuz', kiev: 'Kiev', habana: 'La Habana', taiwan: 'Taipéi', teheran: 'Teherán',
  moscu: 'Moscú', bruselas: 'Bruselas', pekin: 'Pekín', caracas: 'Caracas',
};

export function analizarSinModelo(notas: Nota[], palabras: string[]): Analisis {
  // El título principal pesa más que los demás.
  const buscar = (texto: string) => REGLAS.find(([, regla]) => regla.test(normalizar(texto)))?.[0];
  const titulo = normalizar(notas[0]!.titulo);
  const conocidos = (lista: Record<string, string>) => Object.keys(lista).filter((n) => nombra(titulo, n)).map((n) => lista[n]!);
  const nombres = palabras.map(unificar).filter((p) => /^\p{Lu}/u.test(p));
  return {
    titulo: notas[0]!.titulo,
    resumen: notas.find((n) => n.descripcion)?.descripcion ?? '',
    palabras: (nombres.length >= 2 ? nombres : palabras).slice(0, 4),
    tema: buscar(notas[0]!.titulo) ?? buscar(notas.map((n) => n.titulo).join('. ')) ?? 'otro',
    paises: [],
    personas: conocidos(PERSONAS),
    lugares: conocidos(LUGARES),
  };
}
