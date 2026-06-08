import '@fontsource-variable/archivo/index.css';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/source-serif-4/index.css';
import './styles.css';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { Archive } from './Archive.tsx';
import { Detail } from './Detail.tsx';
import { Home } from './Home.tsx';
import { Message } from './components.tsx';

/** Opening a link starts at the top. When going back, the browser keeps the position. */
function ScrollToTop() {
  const { pathname, search } = useLocation();
  const type = useNavigationType();
  useEffect(() => {
    // The braces matter: in Chrome scrollTo returns a promise, and React would take it as a cleanup function.
    if (type !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search, type]);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/noticias" element={<Archive />} />
        <Route path="/noticias/:id" element={<Detail />} />
        <Route
          path="*"
          element={
            <Message title="Esta página no existe">
              <p>
                <Link to="/">Ir a las noticias de hoy</Link>
              </p>
            </Message>
          }
        />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
