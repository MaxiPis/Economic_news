// Decide qué notas interesan, qué palabras se repiten y qué notas cuentan el mismo hecho.
import type { Nota } from './feeds.ts';
import * as listas from './palabras.ts';
import { AJUSTES } from './palabras.ts';

// ---------- Texto ----------

/** "Irán" -> "iran" */
export const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const separar = (lista: string) => lista.split(',').map((p) => p.trim()).filter(Boolean);

// Quita la "s" final para que "ataque" y "ataques" sean la misma palabra.
const singular = (palabra: string) => (palabra.length > 3 ? palabra.replace(/s$/, '') : palabra);

const conjunto = (lista: string) => new Set(separar(lista).flatMap((p) => [p, singular(p)]));
const VACIAS = conjunto(listas.VACIAS);
const GENERICAS = conjunto(listas.GENERICAS);
const ACTORES = conjunto(listas.ACTORES_FRECUENTES);

const EQUIVALENCIAS = listas.EQUIVALENCIAS.map(
  ([patron, forma]) => [new RegExp(`(?<!\\p{L})(?:${patron})(?!\\p{L})`, 'giu'), forma] as const,
);

function unificar(texto: string): string {
  return EQUIVALENCIAS.reduce((t, [patron, forma]) => t.replace(patron, forma), texto);
}

// ---------- 1. Filtro por tema ----------

function crearBuscador(lista: string) {
  const patrones = separar(lista).map((p) => p.replace(/\*$/, '[a-z]*'));
  const regex = new RegExp(`\\b(?:${patrones.join('|')})\\b`, 'g');
  return (texto: string) => [...new Set(normalizar(unificar(texto)).match(regex))];
}
const buscarInternacional = crearBuscador(listas.INTERNACIONAL);
const buscarTemas = crearBuscador(listas.TEMAS);

/**
 * Indica si la nota se usa y por qué, para que puedas revisar las descartadas.
 * - Señal internacional: en el título o en la sección del enlace.
 * - Tema: una palabra en el título, o dos en la descripción. Si el título nombra a dos actores
 *   internacionales ("Trump advierte a Cuba"), basta con una en la descripción.
 */
export function filtrar(nota: Nota): { usar: boolean; motivo: string } {
  const excluida = listas.SECCIONES_EXCLUIDAS.find((s) => nota.enlace.includes(s));
  if (excluida) return { usar: false, motivo: `sección excluida: ${excluida}` };

  const seccion = listas.SECCIONES_INTERNACIONALES.find((s) => nota.enlace.includes(s));
  const actores = buscarInternacional(nota.titulo);
  const internacional = actores.join(', ') || seccion;
  const temasTitulo = buscarTemas(nota.titulo);
  const temas = temasTitulo.length ? temasTitulo : buscarTemas(nota.descripcion);
  const hayTema = temasTitulo.length > 0 || temas.length >= (actores.length >= 2 ? 1 : 2);

  const detalle = `internacional: ${internacional ?? 'no'} | tema: ${temas.join(', ') || 'no'}`;
  if (internacional && hayTema) return { usar: true, motivo: detalle };
  if (internacional) return { usar: false, motivo: `falta tema claro (${detalle})` };
  if (hayTema) return { usar: false, motivo: `falta señal internacional en el título (${detalle})` };
  return { usar: false, motivo: `sin señales claras (${detalle})` };
}

// ---------- 2. Palabras clave ----------

/** Devuelve clave normalizada -> forma original. Incluye pares como "Consejo de Seguridad". */
export function extraerPalabras(textoOriginal: string, conPares = true): Map<string, string> {
  const texto = unificar(textoOriginal);
  const palabras = new Map<string, string>();
  let anterior: { clave: string; inicio: number; fin: number } | undefined;

  for (const m of texto.matchAll(/\p{L}[\p{L}\p{N}]*/gu)) {
    const clave = singular(normalizar(m[0]));
    if (clave.length < 2 || VACIAS.has(clave) || VACIAS.has(normalizar(m[0])) || GENERICAS.has(clave)) continue;
    const actual = { clave, inicio: m.index, fin: m.index + m[0].length };
    if (!palabras.has(clave)) palabras.set(clave, m[0]);
    // Dos palabras seguidas, o unidas por "de", forman un par.
    if (conPares && anterior && /^( |-| de | del | de la )$/.test(texto.slice(anterior.fin, actual.inicio))) {
      palabras.set(`${anterior.clave} ${clave}`, texto.slice(anterior.inicio, actual.fin));
    }
    anterior = actual;
  }
  return palabras;
}

export interface PalabraClave {
  palabra: string;
  medios: string[];
  notas: Nota[];
}

/** Reúne, para cada palabra o par, las notas y los medios que la usan. */
function indexar(notas: Nota[], sirve: (p: PalabraClave) => boolean): PalabraClave[] {
  const indice = new Map<string, PalabraClave>();
  for (const nota of notas) {
    for (const [clave, palabra] of extraerPalabras(`${nota.titulo}. ${nota.descripcion}`)) {
      const dato = indice.get(clave) ?? { palabra, medios: [], notas: [] };
      dato.notas.push(nota);
      if (!dato.medios.includes(nota.medio)) dato.medios.push(nota.medio);
      indice.set(clave, dato);
    }
  }
  for (const [clave, dato] of indice) if (!sirve(dato)) indice.delete(clave);
  // Si "Wall Street" aparece tanto como "wall", basta con el par.
  for (const [clave, par] of indice) {
    if (!clave.includes(' ')) continue;
    for (const suelta of clave.split(' ')) {
      if (indice.get(suelta)?.notas.length === par.notas.length) indice.delete(suelta);
    }
  }
  return [...indice.values()];
}

/** Ordena por cantidad de medios DISTINTOS; la cantidad de notas solo desempata. */
export function palabrasClave(notas: Nota[]): PalabraClave[] {
  return indexar(notas, (p) => p.medios.length >= 2).sort(
    (a, b) => b.medios.length - a.medios.length || b.notas.length - a.notas.length || a.palabra.localeCompare(b.palabra, 'es'),
  );
}

// ---------- 3. Similitud entre notas ----------

/** Cuenta en cuántas notas aparece cada palabra. */
function contarNotas(notas: Nota[]): Map<string, number> {
  const veces = new Map<string, number>();
  for (const nota of notas) {
    for (const clave of extraerPalabras(`${nota.titulo}. ${nota.descripcion}`, false).keys()) {
      veces.set(clave, (veces.get(clave) ?? 0) + 1);
    }
  }
  return veces;
}

/** Desde cuántas notas una palabra es tan común que ya no distingue un hecho de otro. */
const limiteComun = (total: number) => Math.max(5, total * AJUSTES.fraccionComun);

/**
 * Crea una función que compara dos notas (0 = nada en común, 1 = iguales).
 * Es la "similitud coseno": las palabras raras pesan más, y las del título el doble.
 */
export function crearComparador(notas: Nota[]) {
  const veces = contarNotas(notas);
  const vectores = new Map<Nota, Map<string, number>>();
  for (const nota of notas) {
    const enTitulo = extraerPalabras(nota.titulo, false);
    const vector = new Map<string, number>();
    for (const clave of extraerPalabras(`${nota.titulo}. ${nota.descripcion}`, false).keys()) {
      const n = veces.get(clave) ?? 1;
      if (ACTORES.has(clave) || n > limiteComun(notas.length)) continue;
      vector.set(clave, Math.log(1 + notas.length / n) * (enTitulo.has(clave) ? 2 : 1));
    }
    const largo = Math.hypot(...vector.values()) || 1;
    for (const [clave, peso] of vector) vector.set(clave, peso / largo);
    vectores.set(nota, vector);
  }
  return (a: Nota, b: Nota): number => {
    const [va, vb] = [vectores.get(a)!, vectores.get(b)!];
    const comunes = [...va.keys()].filter((clave) => vb.has(clave));
    if (comunes.length < AJUSTES.palabrasEnComun) return 0;
    return comunes.reduce((suma, clave) => suma + va.get(clave)! * vb.get(clave)!, 0);
  };
}

type Comparador = ReturnType<typeof crearComparador>;

const promedio = (a: Nota[], b: Nota[], comparar: Comparador) =>
  a.reduce((suma, x) => suma + b.reduce((s, y) => s + comparar(x, y), 0), 0) / (a.length * b.length);

/** Dos grupos solo se pueden unir si más de la mitad de sus pares de notas tienen algo en común. */
const hayAcuerdo = (a: Nota[], b: Nota[], comparar: Comparador) =>
  a.flatMap((x) => b.filter((y) => comparar(x, y) > 0)).length > (a.length * b.length) / 2;

// ---------- 4. Grupos y Top 5 ----------

export interface Grupo {
  notas: Nota[]; // la primera es la más representativa
  medios: string[];
  palabras: string[];
  ultima: Date;
}

/**
 * A veces un hecho llena los diarios. Sus palabras son tan comunes ese día que no sirven para
 * comparar, así que se detecta aparte: son las dos palabras más usadas, si pasan el límite.
 * La segunda puede ser un actor frecuente si no hay otra: "Irán" y "EEUU".
 */
function buscarMegatema(notas: Nota[]): [string, string] | undefined {
  const comunes = [...contarNotas(notas)]
    .filter(([, n]) => n > limiteComun(notas.length))
    .sort((x, y) => y[1] - x[1])
    .map(([clave]) => clave);
  const [a, b] = comunes.filter((clave) => !ACTORES.has(clave));
  const segunda = b ?? comunes.find((clave) => ACTORES.has(clave));
  return a && segunda ? [a, segunda] : undefined;
}

/** ¿Más de la mitad de las notas mencionan todas estas palabras? */
function tratanDe(notas: Nota[], palabras: string[]): boolean {
  const cuantas = notas.filter((n) => {
    const propias = extraerPalabras(`${n.titulo}. ${n.descripcion}`, false);
    return palabras.every((p) => propias.has(p));
  }).length;
  return cuantas > notas.length / 2;
}

/**
 * Une de a poco los dos grupos más parecidos. Se comparan TODAS sus notas entre sí:
 * así A no termina con C solo porque ambas se parecen a B.
 */
export function agrupar(notas: Nota[]): Grupo[] {
  const comparar = crearComparador(notas);
  let grupos = notas.map((nota) => [nota]);
  for (;;) {
    let mejor = { valor: AJUSTES.similitudMinima, i: -1, j: -1 };
    for (let i = 0; i < grupos.length; i++) {
      for (let j = i + 1; j < grupos.length; j++) {
        const valor = promedio(grupos[i]!, grupos[j]!, comparar);
        if (valor > mejor.valor && hayAcuerdo(grupos[i]!, grupos[j]!, comparar)) mejor = { valor, i, j };
      }
    }
    if (mejor.i < 0) break;
    grupos[mejor.i]!.push(...grupos[mejor.j]!);
    grupos.splice(mejor.j, 1);
  }

  // Las notas del megatema que quedaron en grupos de un solo medio pasan a un grupo general.
  // Los aspectos que cubren varios medios (por ejemplo, una sesión de la ONU) siguen aparte.
  const megatema = buscarMegatema(notas);
  if (megatema) {
    const general = grupos.filter((g) => new Set(g.map((n) => n.medio)).size === 1 && tratanDe(g, megatema));
    if (general.length) grupos = [...grupos.filter((g) => !general.includes(g)), general.flat()];
  }
  return grupos.map((g) => describirGrupo(g, comparar)).sort(ordenarGrupos);
}

/** Las 8 palabras más repetidas del grupo. Los pares solo entran si parecen nombre propio. */
function palabrasDelGrupo(notas: Nota[]): string[] {
  const sirve = (p: PalabraClave) => !/[ -]/.test(p.palabra) || /^\p{Lu}.*[ -]\p{Lu}[^ -]*$/u.test(p.palabra);
  return indexar(notas, sirve)
    .sort((a, b) => b.notas.length - a.notas.length)
    .slice(0, 8)
    .map((p) => p.palabra);
}

function describirGrupo(notas: Nota[], comparar: Comparador): Grupo {
  const palabras = palabrasDelGrupo(notas);
  // Representa mejor al grupo un título con muchas de sus palabras clave y poco de lo demás.
  const claves = new Set(palabras.flatMap((p) => [...extraerPalabras(p, false).keys()]));
  const puntaje = (n: Nota) => {
    const aciertos = [...extraerPalabras(n.titulo, false).keys()].filter((c) => claves.has(c)).length;
    return aciertos / Math.sqrt(n.titulo.split(' ').length) + promedio([n], notas, comparar);
  };
  return {
    notas: [...notas].sort((a, b) => puntaje(b) - puntaje(a)),
    medios: [...new Set(notas.map((n) => n.medio))],
    palabras,
    ultima: new Date(Math.max(...notas.map((n) => n.fecha.getTime()))),
  };
}

/** Más medios distintos, luego más notas, luego lo más reciente. */
const ordenarGrupos = (a: Grupo, b: Grupo) =>
  b.medios.length - a.medios.length || b.notas.length - a.notas.length || b.ultima.getTime() - a.ultima.getTime();

/** Toma los primeros 5 grupos, con un máximo sobre el megatema para que no ocupe todo el Top 5. */
export function elegirTop(grupos: Grupo[], cantidad = 5): Grupo[] {
  const megatema = buscarMegatema(grupos.flatMap((g) => g.notas));
  let delMegatema = 0;
  const elegidos = grupos.filter((grupo) => {
    if (!megatema || !tratanDe(grupo.notas, [megatema[0]])) return true;
    return ++delMegatema <= AJUSTES.maximoPorTema;
  });
  return elegidos.slice(0, cantidad);
}

/**
 * ¿Este grupo sigue un hecho de ayer? Sí, si comparten una nota o al menos 3 palabras clave
 * (sin contar a los actores frecuentes, como Trump).
 */
export function esRepetido(grupo: Grupo, gruposDeAyer: Nota[][]): boolean {
  const clavesDe = (palabras: string[]) =>
    [...extraerPalabras(palabras.join('. '), false).keys()].filter((c) => !ACTORES.has(c));
  const enlaces = new Set(grupo.notas.map((n) => n.enlace));
  const claves = new Set(clavesDe(grupo.palabras));
  return gruposDeAyer.some(
    (ayer) =>
      ayer.some((n) => enlaces.has(n.enlace)) ||
      clavesDe(palabrasDelGrupo(ayer)).filter((c) => claves.has(c)).length >= 3,
  );
}

/** ¿El texto nombra esto, con palabras completas? "petrolera" no nombra a Petro. */
export function nombra(texto: string, nombre: string): boolean {
  const palabras = (t: string) => ` ${normalizar(t).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return palabras(nombre).trim() !== '' && palabras(texto).includes(palabras(nombre));
}
