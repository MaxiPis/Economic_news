import { Link, useSearchParams } from 'react-router';
import { type Archivo as Datos, TEMAS, type Tendencias, fechaLarga, useApi } from './api.ts';
import { AsiSeEligen, Cargando, Falla, Imagen, Medios, Mensaje, Pie } from './partes.tsx';

export function Archivo() {
  const [parametros] = useSearchParams();
  const pagina = Math.max(1, Math.floor(Number(parametros.get('pagina'))) || 1);
  const palabra = parametros.get('palabra');
  const direccion = (cambios: { pagina?: number; palabra?: string | null }) => {
    const nuevos = new URLSearchParams();
    const p = cambios.palabra === undefined ? palabra : cambios.palabra;
    if (p) nuevos.set('palabra', p);
    if ((cambios.pagina ?? 1) > 1) nuevos.set('pagina', String(cambios.pagina));
    return `/noticias${nuevos.size ? `?${nuevos}` : ''}`;
  };
  const { datos, error, reintentar } = useApi<Datos>(
    `/news/archive?${new URLSearchParams({ page: String(pagina), ...(palabra ? { keyword: palabra } : {}) })}`,
  );
  const tendencias = useApi<Tendencias>('/keywords/trending?days=30').datos?.items ?? [];

  return (
    <div className="diario">
      <title>Todas las noticias | Economic Maxi News</title>
      <nav className="volver ancho" aria-label="Principal">
        <Link to="/">Volver a las noticias de hoy</Link>
      </nav>
      <main>
        <section className="ancho lista">
          <h1>{palabra ? `Noticias sobre ${palabra}` : 'Todas las noticias guardadas.'}</h1>
          {(palabra || tendencias.length > 0) && (
            <div className="filtros">
              <span>{palabra ? 'Filtro' : 'Lo más repetido del mes'}</span>
              {palabra ? (
                <Link to={direccion({ palabra: null })}>Ver todas</Link>
              ) : (
                tendencias.slice(0, 6).map((t) => (
                  <Link key={t.keyword} to={direccion({ palabra: t.keyword })}>
                    {t.keyword}
                  </Link>
                ))
              )}
            </div>
          )}
          {error === 'falla' ? (
            <Falla reintentar={reintentar} />
          ) : !datos && !error ? (
            <Cargando />
          ) : !datos?.items.length ? (
            <Mensaje titulo="No hay noticias aquí">
              <p>
                <Link to="/noticias">Ver todas las noticias</Link>
              </p>
            </Mensaje>
          ) : (
            <>
              <div className="tarjetas">
                {datos.items.map((n) => (
                  <article key={n.id}>
                    <div className="foto">
                      <Imagen noticia={n} />
                    </div>
                    <p className="tema">
                      {TEMAS[n.topic] ?? TEMAS.otro}, {fechaLarga(n.date, false)}
                    </p>
                    <h2>
                      <Link to={`/noticias/${n.id}`}>{n.title}</Link>
                    </h2>
                    {n.summary && <p>{n.summary}</p>}
                    <p className="claves">{n.keywords.join(', ')}</p>
                    <Medios noticia={n} />
                  </article>
                ))}
              </div>
              <nav className="paginas" aria-label="Páginas">
                <span>
                  Página {datos.page} de {datos.pages}
                </span>
                <span className="botones">
                  {pagina > 1 && (
                    <Link className="boton claro" to={direccion({ pagina: pagina - 1 })}>
                      Anterior
                    </Link>
                  )}
                  {pagina < datos.pages && (
                    <Link className="boton" to={direccion({ pagina: pagina + 1 })}>
                      Continuar
                    </Link>
                  )}
                </span>
              </nav>
            </>
          )}
        </section>
        <AsiSeEligen />
      </main>
      <Pie />
    </div>
  );
}
