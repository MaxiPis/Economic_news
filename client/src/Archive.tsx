import { Link, useSearchParams } from 'react-router';
import { type Archive as Data, TOPICS, type Trending, longDate, useApi } from './api.ts';
import { HowWeChoose, Loading, Failure, Image, Outlets, Message, Footer } from './components.tsx';

export function Archive() {
  const [params] = useSearchParams();
  const page = Math.max(1, Math.floor(Number(params.get('pagina'))) || 1);
  const keyword = params.get('palabra');
  const linkTo = (changes: { page?: number; keyword?: string | null }) => {
    const next = new URLSearchParams();
    const p = changes.keyword === undefined ? keyword : changes.keyword;
    if (p) next.set('palabra', p);
    if ((changes.page ?? 1) > 1) next.set('pagina', String(changes.page));
    return `/noticias${next.size ? `?${next}` : ''}`;
  };
  const { data, error, retry } = useApi<Data>(
    `/news/archive?${new URLSearchParams({ page: String(page), ...(keyword ? { keyword: keyword } : {}) })}`,
  );
  const trending = useApi<Trending>('/keywords/trending?days=30').data?.items ?? [];

  return (
    <div className="paper">
      <title>Todas las noticias | Economic Maxi News</title>
      <nav className="back container" aria-label="Principal">
        <Link to="/">Volver a las noticias de hoy</Link>
      </nav>
      <main>
        <section className="container list">
          <h1>{keyword ? `Noticias sobre ${keyword}` : 'Todas las noticias guardadas.'}</h1>
          {(keyword || trending.length > 0) && (
            <div className="filters">
              <span>{keyword ? 'Filtro' : 'Lo más repetido del mes'}</span>
              {keyword ? (
                <Link to={linkTo({ keyword: null })}>Ver todas</Link>
              ) : (
                trending.slice(0, 6).map((t) => (
                  <Link key={t.keyword} to={linkTo({ keyword: t.keyword })}>
                    {t.keyword}
                  </Link>
                ))
              )}
            </div>
          )}
          {error === 'failure' ? (
            <Failure retry={retry} />
          ) : !data && !error ? (
            <Loading />
          ) : !data?.items.length ? (
            <Message title="No hay noticias aquí">
              <p>
                <Link to="/noticias">Ver todas las noticias</Link>
              </p>
            </Message>
          ) : (
            <>
              <div className="cards">
                {data.items.map((n) => (
                  <article key={n.id}>
                    <div className="photo">
                      <Image story={n} />
                    </div>
                    <p className="topic">
                      {TOPICS[n.topic] ?? TOPICS.other}, {longDate(n.date, false)}
                    </p>
                    <h2>
                      <Link to={`/noticias/${n.id}`}>{n.title}</Link>
                    </h2>
                    {n.summary && <p>{n.summary}</p>}
                    <p className="keywords">{n.keywords.join(', ')}</p>
                    <Outlets story={n} />
                  </article>
                ))}
              </div>
              <nav className="pagination" aria-label="Páginas">
                <span>
                  Página {data.page} de {data.pages}
                </span>
                <span className="buttons">
                  {page > 1 && (
                    <Link className="button light" to={linkTo({ page: page - 1 })}>
                      Anterior
                    </Link>
                  )}
                  {page < data.pages && (
                    <Link className="button" to={linkTo({ page: page + 1 })}>
                      Continuar
                    </Link>
                  )}
                </span>
              </nav>
            </>
          )}
        </section>
        <HowWeChoose />
      </main>
      <Footer />
    </div>
  );
}
