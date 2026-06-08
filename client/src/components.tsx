import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { type Story, onePerOutlet } from './api.ts';
import agreement from './illustrations/agreement.svg';
import city from './illustrations/city.svg';
import dollar from './illustrations/dollar.svg';
import government from './illustrations/government.svg';
import march from './illustrations/march.svg';
import world from './illustrations/world.svg';
import tanker from './illustrations/tanker.svg';
import ballot from './illustrations/ballot.svg';

const ILLUSTRATIONS: Record<string, string> = {
  conflict: city, diplomacy: agreement, elections: ballot, politics: government, protests: march,
  markets: dollar, trade: tanker, energy: tanker,
};

/** The photo with its credit or, if there is none, an illustration of the topic. */
export function Image({ story, priority = false }: { story: Story; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : story.image;
  if (!photo) return <img className="illustration" src={ILLUSTRATIONS[story.topic] ?? world} alt="" />;
  return (
    <figure>
      <img src={photo.url} alt={photo.alt} loading={priority ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
      <figcaption>
        Foto de archivo: <a href={photo.pageUrl}>{photo.author}</a>,{' '}
        {photo.licenseUrl ? <a href={photo.licenseUrl}>{photo.license}</a> : photo.license}
      </figcaption>
    </figure>
  );
}

export function Outlets({ story }: { story: Story }) {
  return (
    <div className="outlets">
      <span>Leer en</span>
      {onePerOutlet(story.articles).map((n) => (
        <a key={n.url} href={n.url}>
          {n.outlet}
        </a>
      ))}
    </div>
  );
}

export function Keywords({ keywords }: { keywords: string[] }) {
  return (
    <ul className="tags" aria-label="Palabras clave">
      {keywords.map((p) => (
        <li key={p}>
          <Link to={`/noticias?palabra=${encodeURIComponent(p)}`}>{p}</Link>
        </li>
      ))}
    </ul>
  );
}

/** Loading. The free server can take about a minute to wake up. */
export function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="message" role="status">
      <p>Cargando noticias…</p>
      {slow && <p>El servidor estaba en pausa. Puede tardar cerca de un minuto.</p>}
    </div>
  );
}

export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="message">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Failure({ retry }: { retry: () => void }) {
  return (
    <Message title="No pudimos cargar las noticias">
      <p>Revisa tu conexión y vuelve a intentarlo.</p>
      <button type="button" className="button" onClick={retry}>
        Reintentar
      </button>
    </Message>
  );
}

export function HowWeChoose() {
  return (
    <section className="steps">
      <div className="container">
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

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <p>Economic Maxi News. Cada noticia enlaza al medio original.</p>
        <p>Los resúmenes son automáticos y pueden tener errores.</p>
      </div>
    </footer>
  );
}
