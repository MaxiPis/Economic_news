import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { type Noticia, porMedio } from './api.ts';
import acuerdo from './ilustraciones/acuerdo.svg';
import ciudad from './ilustraciones/ciudad.svg';
import dolar from './ilustraciones/dolar.svg';
import gobierno from './ilustraciones/gobierno.svg';
import marcha from './ilustraciones/marcha.svg';
import mundo from './ilustraciones/mundo.svg';
import petrolero from './ilustraciones/petrolero.svg';
import urna from './ilustraciones/urna.svg';

const ILUSTRACIONES: Record<string, string> = {
  conflicto: ciudad, diplomacia: acuerdo, elecciones: urna, politica: gobierno, protestas: marcha,
  mercados: dolar, comercio: petrolero, energia: petrolero,
};

/** La foto con su crédito o, si no hay, una ilustración del tema. */
export function Imagen({ noticia, prioridad = false }: { noticia: Noticia; prioridad?: boolean }) {
  const [fallo, setFallo] = useState(false);
  const foto = fallo ? null : noticia.image;
  if (!foto) return <img className="ilustracion" src={ILUSTRACIONES[noticia.topic] ?? mundo} alt="" />;
  return (
    <figure>
      <img src={foto.url} alt={foto.alt} loading={prioridad ? 'eager' : 'lazy'} onError={() => setFallo(true)} />
      <figcaption>
        Foto de archivo: <a href={foto.pageUrl}>{foto.author}</a>,{' '}
        {foto.licenseUrl ? <a href={foto.licenseUrl}>{foto.license}</a> : foto.license}
      </figcaption>
    </figure>
  );
}

export function Medios({ noticia }: { noticia: Noticia }) {
  return (
    <div className="medios">
      <span>Leer en</span>
      {porMedio(noticia.articles).map((n) => (
        <a key={n.url} href={n.url}>
          {n.outlet}
        </a>
      ))}
    </div>
  );
}

export function Palabras({ palabras }: { palabras: string[] }) {
  return (
    <ul className="palabras" aria-label="Palabras clave">
      {palabras.map((p) => (
        <li key={p}>
          <Link to={`/noticias?palabra=${encodeURIComponent(p)}`}>{p}</Link>
        </li>
      ))}
    </ul>
  );
}

/** Cargando. El servidor gratuito puede tardar cerca de un minuto en despertar. */
export function Cargando() {
  const [lento, setLento] = useState(false);
  useEffect(() => {
    const reloj = setTimeout(() => setLento(true), 4000);
    return () => clearTimeout(reloj);
  }, []);
  return (
    <div className="mensaje" role="status">
      <p>Cargando noticias…</p>
      {lento && <p>El servidor estaba en pausa. Puede tardar cerca de un minuto.</p>}
    </div>
  );
}

export function Mensaje({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="mensaje">
      <h1>{titulo}</h1>
      {children}
    </div>
  );
}

export function Falla({ reintentar }: { reintentar: () => void }) {
  return (
    <Mensaje titulo="No pudimos cargar las noticias">
      <p>Revisa tu conexión y vuelve a intentarlo.</p>
      <button type="button" className="boton" onClick={reintentar}>
        Reintentar
      </button>
    </Mensaje>
  );
}

export function AsiSeEligen() {
  return (
    <section className="pasos">
      <div className="ancho">
        <h2>Así se eligen las cinco</h2>
        <ol>
          <li>
            <h3>Leemos</h3>
            <p>Los titulares de cinco medios chilenos, una vez al día.</p>
          </li>
          <li>
            <h3>Comparamos</h3>
            <p>Agrupamos las notas que cuentan el mismo hecho.</p>
          </li>
          <li>
            <h3>Elegimos</h3>
            <p>Quedan las cinco noticias con más medios detrás.</p>
          </li>
          <li>
            <h3>Resumimos</h3>
            <p>Un modelo de lenguaje escribe el resumen y las palabras clave.</p>
          </li>
        </ol>
      </div>
    </section>
  );
}

export function Pie() {
  return (
    <footer className="pie">
      <div className="ancho">
        <p>Economic Maxi News. Cada noticia enlaza al medio original.</p>
        <p>Los resúmenes son automáticos y pueden tener errores.</p>
      </div>
    </footer>
  );
}
