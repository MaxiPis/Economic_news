-- An event can appear in the Top 5 of several days.
create table events (
  id bigint generated always as identity primary key,
  created_on date not null
);

-- A story in the Top 5 of a day: this is what the site shows.
create table daily_rankings (
  id bigint generated always as identity primary key,
  event_id bigint not null references events (id),
  date date not null,
  position smallint not null check (position between 1 and 5),
  title text not null,
  summary text,
  topic text not null,
  countries text[] not null default '{}',
  outlet_count smallint not null,
  article_count smallint not null,
  image_url text,
  image_page_url text,
  image_alt text,
  image_author text,
  image_license text,
  image_license_url text,
  unique (date, position)
);
create index on daily_rankings (event_id);

-- An article from an outlet.
create table articles (
  id bigint generated always as identity primary key,
  url text not null unique,
  outlet text not null,
  title text not null,
  description text,
  published_at timestamptz not null
);

create table ranking_articles (
  ranking_id bigint not null references daily_rankings (id) on delete cascade,
  article_id bigint not null references articles (id),
  primary key (ranking_id, article_id)
);
create index on ranking_articles (article_id);

create table keywords (
  id bigint generated always as identity primary key,
  name text not null unique
);

create table ranking_keywords (
  ranking_id bigint not null references daily_rankings (id) on delete cascade,
  keyword_id bigint not null references keywords (id),
  position smallint not null,
  primary key (ranking_id, keyword_id)
);
create index on ranking_keywords (keyword_id);

create table job_runs (
  id bigint generated always as identity primary key,
  date date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'en curso' check (status in ('en curso', 'completo', 'con avisos', 'fallido')),
  model text,
  headline_count integer,
  used_count integer,
  warnings text[] not null default '{}'
);
