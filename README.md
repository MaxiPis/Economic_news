# Economic Maxi News

Una web abierta que cada día muestra las **5 noticias internacionales** de economía y geopolítica más importantes, según lo que publican **medios chilenos**. Cada noticia trae un resumen, palabras clave, una imagen y los enlaces a los medios originales.

**Objetivo:** aprender desarrollo full stack con una versión mínima que funcione.

## Cómo funciona

```mermaid
flowchart LR
  A[RSS de 5 medios] --> B[Filtrar por tema]
  B --> C[Agrupar notas del mismo hecho]
  C --> D[Elegir 5]
  D --> E[LLM local: resumen y palabras clave]
  E --> F[Buscar foto]
  F --> G[(PostgreSQL)]
  G --> H[API Express]
  H --> I[Web React]
```

1. **Titulares.** Se leen título, descripción, enlace y fecha. No se descargan los artículos.
2. **Selección.** Se agrupan las notas que comparten varias palabras clave. Gana el hecho cubierto por más medios distintos, con un máximo de una noticia por tema dominante.
3. **Resumen.** El modelo solo ve los titulares y descripciones de cada hecho. Se rechaza un resumen con números que no estén en ese texto. Si el modelo falla, se muestra la descripción del medio.
4. **Foto.** Se busca en Wikipedia y Wikimedia Commons a la persona o el lugar. Solo se aceptan licencias libres, y siempre se muestran autor y licencia. Para no confundir, la persona o el lugar debe destacar en los titulares. Si no hay, se usa una ilustración del tema.
5. **Guardado.** Repetir el proceso el mismo día reemplaza ese día, sin duplicar. Si una noticia sigue siendo importante al día siguiente, queda unida al mismo hecho.

La web solo lee resultados listos: nunca espera al modelo.

## Usarlo en tu equipo

Necesitas Docker y Node 24 (`nvm install 24 && nvm use`).

```bash
npm install
npm run db:up        # PostgreSQL en Docker
npm run llm:up       # modelo; la primera vez descarga unos 3 GB
npm run daily        # noticias de hoy
npm run build
npm start            # http://localhost:3000
```

Para programar, `npm run dev` abre la web en http://localhost:5173 y se actualiza al guardar cambios.

| Comando | Qué hace |
| --- | --- |
| `npm run daily` | Procesa las noticias de hoy |
| `npm run history -- 2026-05-25` | Procesa un día pasado; con dos fechas, un rango |
| `npm run daily:neon` y `history:neon` | Lo mismo, pero guarda en la base de datos publicada |
| `npm test` | Tests del servidor y de la selección; necesita `db:up` |
| `npm run test:e2e` | Tests en Google Chrome, en tamaño de escritorio y teléfono |
| `npm run typecheck` | Revisión de tipos |
| `npm run titulares` | Script de la primera prueba: guarda la selección en `scripts/data/titulares.xlsx` |

El modelo es Gemma 4 E2B, con llama.cpp y sin tarjeta gráfica. Resume las 5 noticias en cerca de un minuto y usa unos 3 GB de memoria. Para detenerlo: `docker compose --profile llm stop llm`. Para trabajar sin modelo: `LLM_MODELO=ninguno npm run daily`.

## Publicarla

Usa los planes gratuitos de Neon (base de datos) y Render (web y API). Las claves van en `.env`, que no se sube a GitHub.

1. **Neon.** Crea una cuenta en [neon.com](https://neon.com) y un proyecto. Copia la dirección de conexión, que empieza con `postgresql://`, en `.env` como `NEON_DATABASE_URL=`.
2. **Datos.** Ejecuta `npm run daily:neon`. Crea las tablas y guarda las noticias de hoy.
3. **Render.** En [render.com](https://render.com), entra con GitHub y elige **New > Blueprint** y este repositorio. Leerá `render.yaml`. Cuando pida `DATABASE_URL`, pega la misma dirección de Neon.
4. **Cada día.** Elige una opción:
   - **Tu equipo:** ejecuta `npm run daily:neon`.
   - **GitHub:** en **Settings > Secrets and variables > Actions**, crea el secreto `DATABASE_URL` con la dirección de Neon. El flujo "Noticias del día" se ejecutará cada mañana, con el modelo incluido.

**Límites del plan gratuito:** Render [apaga el servicio tras 15 minutos sin visitas](https://render.com/docs/free) y tarda cerca de un minuto en volver. La web lo avisa mientras carga.

## Estructura

```
client/              web: React + Vite
server/src/
  api/               rutas Express, solo lectura
  db/                migraciones, consultas y guardado
  imagenes/          fotos de Wikimedia
  jobs/              proceso diario e historial
  llm/               modelo, revisión de la respuesta y alternativa sin modelo
  noticias/          lectura de medios, filtro y selección
server/pruebas/      tests del servidor
e2e/                 tests de navegador
scripts/             primera prueba, con salida a Excel
```

Para entender el código, empieza por `server/src/jobs/procesar.ts`, que une todos los pasos. Las listas de palabras y los ajustes de la selección están en `server/src/noticias/palabras.ts`.

### API

| Ruta | Devuelve |
| --- | --- |
| `GET /api/news?date=2026-05-25` | Las 5 noticias de un día; sin fecha, el último guardado |
| `GET /api/news/archive?page=1&keyword=Irán` | Todas las noticias, de 4 en 4 |
| `GET /api/news/:id` | Una noticia, con todas sus notas y los otros días en que apareció |
| `GET /api/keywords/trending?days=30` | Palabras clave más repetidas |
| `GET /api/health` | Estado de la API y la base de datos |

### Tablas

| Tabla | Contenido |
| --- | --- |
| `events` | Un hecho, que puede durar varios días |
| `daily_rankings` | La noticia de un día: posición, título, resumen, tema e imagen |
| `articles`, `ranking_articles` | Notas de los medios y a qué noticia pertenecen |
| `keywords`, `ranking_keywords` | Palabras clave |
| `job_runs` | Resultado y avisos de cada ejecución |

## Fuentes

| Uso | Medios |
| --- | --- |
| Proceso diario, por RSS | Diario Financiero, La Tercera, La Nación, Cooperativa y Ex-Ante |
| Días pasados, por sus archivos públicos | Diario Financiero, La Nación, Ex-Ante, BioBioChile y CNN Chile |

En días pasados, los títulos de BioBioChile y CNN Chile se reconstruyen desde el enlace y pueden quedar sin tildes. Diario Financiero y BioBioChile publican su archivo por mes, así que los días más recientes pueden no estar. Con menos medios, un día puede quedar con menos de 5 noticias.

## Limitaciones

- **Condiciones de uso:** falta revisar las de cada medio. Que un RSS sea público no significa que se pueda reutilizar libremente.
- **Resúmenes automáticos:** pueden tener errores. La web lo indica y enlaza siempre al medio.
- **Selección:** los últimos lugares son los más débiles, porque a veces solo un medio cubre esas noticias.
- **Tendencias:** "Fed" y "Reserva Federal" se cuentan por separado.
- **`exceljs`:** tiene avisos de seguridad en `npm audit`. Solo lo usa el script de `scripts/`, no la web.
