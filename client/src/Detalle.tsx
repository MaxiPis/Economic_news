import { Link, useParams } from 'react-router';
import { type NoticiaCompleta, TEMAS, fechaLarga, horaDeNota, useApi } from './api.ts';
import { Cargando, Falla, Imagen, Mensaje, Palabras, Pie } from './partes.tsx';

export function Detalle() {
  const { id } = useParams();
  const { datos: n, error, reintentar } = useApi<NoticiaCompleta>(`/news/${encodeURIComponent(id!)}`);
  return (
    <div className="diario">
      <title>{`${n?.title ?? 'Noticia'} | Economic Maxi News`}</title>
      <nav className="volver ancho" aria-label="Principal">
        <Link to="/">Noticias de hoy</Link>
        <Link to="/noticias">Todas las noticias</Link>
      </nav>
      <main className="ancho">
        {error === 'falla' ? (
          <Falla reintentar={reintentar} />
        ) : error ? (
          <Mensaje titulo="No encontramos esa noticia">
            <p>Puede que se haya reemplazado al actualizar el día.</p>
          </Mensaje>
        ) : !n ? (
          <Cargando />
        ) : (
          <article className="detalle">
            <div className="foto">
              <Imagen noticia={n} prioridad />
            </div>
            <div className="cuerpo">
              <p className="tema">
                {TEMAS[n.topic] ?? TEMAS.otro}, {fechaLarga(n.date, false)}
              </p>
              <h1>{n.title}</h1>
              {n.summary && <p className="resumen">{n.summary}</p>}
              <Palabras palabras={n.keywords} />
            </div>
            <section className="cobertura">
              <h2>
                {n.articleCount === 1 ? 'Una nota' : `${n.articleCount} notas`} en {n.outletCount === 1 ? 'un medio' : `${n.outletCount} medios`}
              </h2>
              <ul>
                {n.articles.map((a) => (
                  <li key={a.url}>
                    <a href={a.url}>{a.title}</a>
                    <span>
                      {a.outlet}, {horaDeNota(a.publishedAt)}
                    </span>
                  </li>
                ))}
              </ul>
              {n.otherDays.length > 0 && (
                <>
                  <h2>El mismo hecho en otros días</h2>
                  <ul>
                    {n.otherDays.map((o) => (
                      <li key={o.id}>
                        <Link to={`/noticias/${o.id}`}>{o.title}</Link>
                        <span>{fechaLarga(o.date, false)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </article>
        )}
      </main>
      <Pie />
    </div>
  );
}
