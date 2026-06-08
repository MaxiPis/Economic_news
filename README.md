# Economic Maxi News

An open website that shows, every day, the **5 most important international news stories** about economics and geopolitics, according to what **Chilean outlets** publish. Each story has a summary, keywords, an image and links to the original outlets.

**Goal:** learn full stack development with a minimal version that works.

The site and its summaries are in Spanish, because its readers and sources are Chilean. The code and documentation are in English.

## How it works

```mermaid
flowchart LR
  A[RSS from 5 outlets] --> B[Filter by topic]
  B --> C[Group articles about the same event]
  C --> D[Pick 5]
  D --> E[Local LLM: summary and keywords]
  E --> F[Find a photo]
  F --> G[(PostgreSQL)]
  G --> H[Express API]
  H --> I[React site]
```

1. **Headlines.** Title, description, link and date are read. The articles themselves are not downloaded.
2. **Selection.** Articles that share several keywords are grouped. The event covered by the most distinct outlets wins, with at most one story for the dominant topic.
3. **Summary.** The model only sees the headlines and descriptions of each event. A summary with numbers that are not in that text is rejected. If the model fails, the outlet's description is shown.
4. **Photo.** The person or place is looked up on Wikipedia and Wikimedia Commons. Only free licenses are accepted, and the author and license are always shown. To avoid confusion, the person or place must be prominent in the headlines. If there is no photo, an illustration of the topic is used.
5. **Saving.** Repeating the process on the same day replaces that day, without duplicates. If a story is still important the next day, it stays linked to the same event.

The site only reads finished results: it never waits for the model.

## Run it on your computer

You need Docker and Node 24 (`nvm install 24 && nvm use`).

```bash
npm install
npm run db:up        # PostgreSQL in Docker
npm run llm:up       # model; the first time it downloads about 3 GB
npm run daily        # today's news
npm run build
npm start            # http://localhost:3000
```

For development, `npm run dev` opens the site at http://localhost:5173 and refreshes when you save changes.

| Command | What it does |
| --- | --- |
| `npm run daily` | Processes today's news |
| `npm run history -- 2026-05-25` | Processes a past day; with two dates, a range |
| `npm run daily:neon` and `history:neon` | The same, but saves to the published database |
| `npm test` | Server and selection tests; needs `db:up` |
| `npm run test:e2e` | Tests in Google Chrome, at desktop and phone size |
| `npm run typecheck` | Type checking |
| `npm run headlines` | Script from the first trial: saves the selection to `scripts/data/titulares.xlsx`, in Spanish |

The model is Gemma 4 E2B, running on llama.cpp without a graphics card. It summarizes the 5 stories in about a minute and uses around 3 GB of memory. To stop it: `docker compose --profile llm stop llm`. To work without a model: `LLM_MODEL=none npm run daily`.

## Publish it

It uses the free plans of Neon (database) and Render (site and API). The credentials go in `.env`, which is not uploaded to GitHub.

1. **Neon.** Create an account at [neon.com](https://neon.com) and a project. Copy the connection string, which starts with `postgresql://`, into `.env` as `NEON_DATABASE_URL=`.
2. **Data.** Run `npm run daily:neon`. It creates the tables and saves today's news.
3. **Render.** At [render.com](https://render.com), sign in with GitHub and choose **New > Blueprint** and this repository. It will read `render.yaml`. When it asks for `DATABASE_URL`, paste the same Neon connection string.
4. **Every day.** Choose one option:
   - **Your computer:** run `npm run daily:neon`.
   - **GitHub:** in **Settings > Secrets and variables > Actions**, create the secret `DATABASE_URL` with the Neon connection string. The "Daily news" workflow will run every morning, model included.

**Free plan limits:** Render [turns the service off after 15 minutes without visits](https://render.com/docs/free) and takes about a minute to come back. The site says so while it loads.

## Structure

```
client/              site: React + Vite
server/src/
  api/               Express routes, read-only
  db/                migrations, queries and storage
  images/            photos from Wikimedia
  jobs/              daily process and history
  llm/               model, answer checks and fallback without a model
  news/              reading outlets, filter and selection
server/tests/        server tests
e2e/                 browser tests
scripts/             first trial, with Excel output
```

To understand the code, start with `server/src/jobs/process-day.ts`, which joins all the steps. The word lists and selection settings are in `server/src/news/word-lists.ts`; the words are in Spanish because they are matched against Chilean headlines.

### API

| Route | Returns |
| --- | --- |
| `GET /api/news?date=2026-05-25` | The 5 stories of a day; without a date, the last saved day |
| `GET /api/news/archive?page=1&keyword=Irán` | Every story, 4 at a time |
| `GET /api/news/:id` | One story, with all its articles and the other days it appeared |
| `GET /api/keywords/trending?days=30` | Most repeated keywords |
| `GET /api/health` | Status of the API and the database |

### Tables

| Table | Contents |
| --- | --- |
| `events` | An event, which can last several days |
| `daily_rankings` | A day's story: position, title, summary, topic and image |
| `articles`, `ranking_articles` | Articles from the outlets and the story they belong to |
| `keywords`, `ranking_keywords` | Keywords |
| `job_runs` | Result and warnings of each run |

## Sources

| Use | Outlets |
| --- | --- |
| Daily process, through RSS | Diario Financiero, La Tercera, La Nación, Cooperativa and Ex-Ante |
| Past days, through their public archives | Diario Financiero, La Nación, Ex-Ante, BioBioChile and CNN Chile |

For past days, BioBioChile and CNN Chile titles are rebuilt from the link and may lack accents. Diario Financiero and BioBioChile publish their archives by month, so the most recent days may be missing. With fewer outlets, a day can end up with fewer than 5 stories.

## Limitations

- **Terms of use:** each outlet's terms still need to be reviewed. A public RSS feed does not mean it can be freely reused.
- **Automatic summaries:** they can contain mistakes. The site says so and always links to the outlet.
- **Selection:** the last positions are the weakest, because sometimes only one outlet covers those stories.
- **Trending:** "Fed" and "Reserva Federal" are counted separately.
- **`exceljs`:** it has security warnings in `npm audit`. Only the script in `scripts/` uses it, not the site.
