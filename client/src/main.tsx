import '@fontsource-variable/archivo/index.css';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/source-serif-4/index.css';
import './estilos.css';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { Archivo } from './Archivo.tsx';
import { Detalle } from './Detalle.tsx';
import { Home } from './Home.tsx';
import { Mensaje } from './partes.tsx';

/** Al abrir un enlace se parte desde arriba. Al volver atrás, el navegador conserva la posición. */
function SubirAlNavegar() {
  const { pathname, search } = useLocation();
  const tipo = useNavigationType();
  useEffect(() => {
    // Con llaves: en Chrome scrollTo devuelve una promesa, y React la tomaría como función de limpieza.
    if (tipo !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search, tipo]);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SubirAlNavegar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/noticias" element={<Archivo />} />
        <Route path="/noticias/:id" element={<Detalle />} />
        <Route
          path="*"
          element={
            <Mensaje titulo="Esta página no existe">
              <p>
                <Link to="/">Ir a las noticias de hoy</Link>
              </p>
            </Mensaje>
          }
        />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
