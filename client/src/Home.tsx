import { Link } from 'react-router';
import { type Day, type Story, TOPICS, longDate, useApi } from './api.ts';
import { Loading, Failure, Image, Outlets, Message, Keywords } from './components.tsx';

/** A different keyword for each story, for the color index. */
function pickLabels(stories: Story[]): string[] {
  const used = new Set<string>();
  return stories.map((n) => {
    const keyword = n.keywords.find((k) => !used.has(k)) ?? TOPICS[n.topic] ?? n.title;
    used.add(keyword);
    return keyword;
  });
}

export function Home() {
  const { data, error, retry } = useApi<Day>('/news');
  return (
    <div className="home">
      <title>Economic Maxi News</title>
      <header className="header">
        <Link to="/" className="brand">
          Economic Maxi News
        </Link>
        <Link to="/noticias" className="button dark">
          Todas las noticias
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 9H14M9 4L14 9L9 14" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </Link>
      </header>
      <main>
        {error ? (
          <Failure retry={retry} />
        ) : !data ? (
          <Loading />
        ) : !data.items.length ? (
          <Message title="Todavía no hay noticias">
            <p>Aparecerán aquí después de la primera ejecución del proceso diario.</p>
          </Message>
        ) : (
          <Stories day={data} />
        )}
      </main>
    </div>
  );
}

function Stories({ day }: { day: Day }) {
  const keywords = pickLabels(day.items);
  return (
    <>
      <nav className="index" aria-label="Noticias de hoy">
        {day.items.map((n, i) => (
          <a key={n.id} href={`#n${i + 1}`} className={`color${i + 1}`}>
            {keywords[i]}
          </a>
        ))}
      </nav>
      {day.items.map((n, i) => {
        const Heading = i === 0 ? 'h1' : 'h2';
        return (
          <section key={n.id} id={`n${i + 1}`} className={`band color${i + 1}`}>
            <div className="photo">
              <Image story={n} priority={i === 0} />
            </div>
            <div className="text">
              <p className="topic">{TOPICS[n.topic] ?? TOPICS.other}</p>
              <Heading>
                <Link to={`/noticias/${n.id}`}>{n.title}</Link>
              </Heading>
              {n.summary && <p className="summary">{n.summary}</p>}
              <Outlets story={n} />
              <Keywords keywords={n.keywords} />
            </div>
          </section>
        );
      })}
      <footer className="closing">
        <p>Eso es todo por hoy. Mañana, otras cinco.</p>
        <p>
          Noticias del {longDate(day.date!)}, elegidas entre lo que publican cinco medios chilenos. Los resúmenes son automáticos y pueden
          tener errores.
        </p>
      </footer>
    </>
  );
}
