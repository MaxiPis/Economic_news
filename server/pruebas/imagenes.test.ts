import { afterEach, expect, test, vi } from 'vitest';
import { buscarImagen, primeraImagen } from '../src/imagenes/buscar.ts';
import { candidatosDeImagen } from '../src/jobs/procesar.ts';

const responder = (articulo: object, licencia = 'CC BY-SA 4.0') =>
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json({
      query: {
        pages: [
          url.includes('es.wikipedia')
            ? articulo
            : { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/a.jpg?utm=1', descriptionurl: 'https://commons.wikimedia.org/a', extmetadata: { LicenseShortName: { value: licencia }, Artist: { value: '<b>Ana</b>' } } }] },
        ],
      },
    }),
  );
afterEach(() => vi.unstubAllGlobals());
const persona = { nombre: 'Ana Paz', tipo: 'persona' } as const;

test('acepta a una figura pública y guarda el crédito', async () => {
  responder({ title: 'Ana Paz', pageimage: 'Ana.jpg', description: 'política boliviana' });
  expect(await buscarImagen(persona)).toMatchObject({ url: 'https://upload.wikimedia.org/a.jpg', autor: 'Ana', licencia: 'CC BY-SA 4.0' });
});

test('descarta homónimos, objetos, imágenes de guerra y licencias no libres', async () => {
  responder({ title: 'Ana Paz', pageimage: 'Ana.jpg', description: 'futbolista española' });
  expect(await buscarImagen(persona)).toBeNull();
  responder({ title: 'Escudo', pageimage: 'Policia.jpg', description: 'arma defensiva' });
  expect(await buscarImagen({ nombre: 'Escudo', tipo: 'lugar' })).toBeNull();
  responder({ title: 'Gaza', pageimage: 'Images_of_war.jpg', coordinates: [{}] });
  expect(await buscarImagen({ nombre: 'Gaza', tipo: 'lugar' })).toBeNull();
  responder({ title: 'La Habana', pageimage: 'HavanaMontage.png', coordinates: [{}] });
  expect(await buscarImagen({ nombre: 'La Habana', tipo: 'lugar' })).toBeNull();
  responder({ title: 'Ana Paz', pageimage: 'Ana.jpg', description: 'política' }, 'CC BY-NC 4.0');
  expect(await buscarImagen(persona)).toBeNull();
}, 15_000);

test('no repite la foto de otra noticia', async () => {
  const foto = { url: 'a', pagina: '', descripcion: '', autor: '', licencia: '', licenciaUrl: null };
  expect(await primeraImagen([persona], new Set(['a']), async () => foto)).toBeNull();
});

test('solo busca a quienes destacan en los titulares, con palabras completas', () => {
  const nota = (titulo: string) => ({ titulo, medio: 'A', enlace: titulo, descripcion: '', fecha: new Date() });
  const analisis = {
    titulo: 'Argentina rechaza la exploración petrolera', resumen: '', palabras: [], tema: 'energia', paises: [],
    personas: ['Gustavo Petro', 'Javier Milei', 'Ana Paz'], lugares: ['Casa Blanca'],
  } as const;
  const notas = [nota(analisis.titulo), nota('Milei responde'), nota('Milei viaja'), nota('Ana Paz opina')];
  expect(candidatosDeImagen({ ...analisis, palabras: [], paises: [], personas: [...analisis.personas], lugares: [...analisis.lugares] }, notas)).toEqual([
    { nombre: 'Javier Milei', tipo: 'persona' },
  ]);
});

test('descarta el artículo si Wikipedia lleva a otro nombre', async () => {
  responder({ title: 'Casablanca', pageimage: 'Casablanca.jpg', coordinates: [{}] });
  expect(await buscarImagen({ nombre: 'Casa Blanca', tipo: 'lugar' })).toBeNull();
});
