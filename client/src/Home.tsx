import { Link } from 'react-router';
import { type Dia, type Noticia, TEMAS, fechaLarga, useApi } from './api.ts';
import { Cargando, Falla, Imagen, Medios, Mensaje, Palabras } from './partes.tsx';

/** Una palabra distinta por noticia, para el índice de colores. */
function indice(noticias: Noticia[]): string[] {
  const usadas = new Set<string>();
  return noticias.map((n) => {
    const palabra = n.keywords.find((k) => !usadas.has(k)) ?? TEMAS[n.topic] ?? n.title;
    usadas.add(palabra);
    return palabra;
  });
}

export function Home() {
  const { datos, error, reintentar } = useApi<Dia>('/news');
  return (
    <div className="home">
      <title>Economic Maxi News</title>
      <header className="cabecera">
        <Link to="/" className="marca">
          Economic Maxi News
        </Link>
        <Link to="/noticias" className="boton negro">
          Todas las noticias
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 9H14M9 4L14 9L9 14" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </Link>
      </header>
      <main>
        {error ? (
          <Falla reintentar={reintentar} />
        ) : !datos ? (
          <Cargando />
        ) : !datos.items.length ? (
          <Mensaje titulo="Todavía no hay noticias">
            <p>Aparecerán aquí después de la primera ejecución del proceso diario.</p>
          </Mensaje>
        ) : (
          <Noticias dia={datos} />
        )}
      </main>
    </div>
  );
}

function Noticias({ dia }: { dia: Dia }) {
  const palabras = indice(dia.items);
  return (
    <>
      <nav className="indice" aria-label="Noticias de hoy">
        {dia.items.map((n, i) => (
          <a key={n.id} href={`#n${i + 1}`} className={`color${i + 1}`}>
            {palabras[i]}
          </a>
        ))}
      </nav>
      {dia.items.map((n, i) => {
        const Titulo = i === 0 ? 'h1' : 'h2';
        return (
          <section key={n.id} id={`n${i + 1}`} className={`franja color${i + 1}`}>
            <div className="foto">
              <Imagen noticia={n} prioridad={i === 0} />
            </div>
            <div className="texto">
              <p className="tema">{TEMAS[n.topic] ?? TEMAS.otro}</p>
              <Titulo>
                <Link to={`/noticias/${n.id}`}>{n.title}</Link>
              </Titulo>
              {n.summary && <p className="resumen">{n.summary}</p>}
              <Medios noticia={n} />
              <Palabras palabras={n.keywords} />
            </div>
          </section>
        );
      })}
      <footer className="cierre">
        <p>Eso es todo por hoy. Mañana, otras cinco.</p>
        <p>
          Noticias del {fechaLarga(dia.date!)}, elegidas entre lo que publican cinco medios chilenos. Los resúmenes son automáticos y pueden
          tener errores.
        </p>
      </footer>
    </>
  );
}
