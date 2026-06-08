import { Link, useParams } from 'react-router';
import { type StoryDetail, TOPICS, longDate, articleTime, useApi } from './api.ts';
import { Loading, Failure, Image, Message, Keywords, Footer } from './components.tsx';

export function Detail() {
  const { id } = useParams();
  const { data: n, error, retry } = useApi<StoryDetail>(`/news/${encodeURIComponent(id!)}`);
  return (
    <div className="paper">
      <title>{`${n?.title ?? 'Noticia'} | Economic Maxi News`}</title>
      <nav className="back container" aria-label="Principal">
        <Link to="/">Noticias de hoy</Link>
        <Link to="/noticias">Todas las noticias</Link>
      </nav>
      <main className="container">
        {error === 'failure' ? (
          <Failure retry={retry} />
        ) : error ? (
          <Message title="No encontramos esa noticia">
            <p>Puede que se haya reemplazado al actualizar el día.</p>
          </Message>
        ) : !n ? (
          <Loading />
        ) : (
          <article className="detail">
            <div className="photo">
              <Image story={n} priority />
            </div>
            <div className="content">
              <p className="topic">
                {TOPICS[n.topic] ?? TOPICS.other}, {longDate(n.date, false)}
              </p>
              <h1>{n.title}</h1>
              {n.summary && <p className="summary">{n.summary}</p>}
              <Keywords keywords={n.keywords} />
            </div>
            <section className="coverage">
              <h2>
                {n.articleCount === 1 ? 'Una nota' : `${n.articleCount} notas`} en {n.outletCount === 1 ? 'un medio' : `${n.outletCount} medios`}
              </h2>
              <ul>
                {n.articles.map((a) => (
                  <li key={a.url}>
                    <a href={a.url}>{a.title}</a>
                    <span>
                      {a.outlet}, {articleTime(a.publishedAt)}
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
                        <span>{longDate(o.date, false)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </article>
        )}
      </main>
      <Footer />
    </div>
  );
}
