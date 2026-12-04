-- Second cerveau Fandresena : documents, mémoire de conversation, leads.

create extension if not exists vector;

-- Base de connaissances découpée en morceaux, avec leur embedding.
create table if not exists documents (
  id bigint generated always as identity primary key,
  source text not null,              -- fichier d'origine, ex: projets.md
  title text not null,               -- titre de la section
  content text not null,
  embedding vector(384) not null,    -- gte-small, calculé dans les Edge Functions
  created_at timestamptz not null default now(),
  unique (source, title, content)
);

create index if not exists documents_embedding_idx
  on documents using hnsw (embedding vector_cosine_ops);

-- Mémoire : l'historique de chaque conversation, par session.
create table if not exists messages (
  id bigint generated always as identity primary key,
  session_id text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_session_idx on messages (session_id, created_at);

-- Prospects enregistrés par l'agent quand un visiteur veut travailler ensemble.
create table if not exists leads (
  id bigint generated always as identity primary key,
  session_id text not null,
  name text not null,
  email text not null,
  need text not null,
  created_at timestamptz not null default now()
);

-- Recherche sémantique : les morceaux les plus proches d'une question.
create or replace function match_documents(
  query_embedding vector(384),
  match_count int default 5,
  min_similarity float default 0.75
)
returns table (id bigint, source text, title text, content text, similarity float)
language sql stable
as $$
  select d.id, d.source, d.title, d.content,
         1 - (d.embedding <=> query_embedding) as similarity
  from documents d
  where 1 - (d.embedding <=> query_embedding) >= min_similarity
  order by d.embedding <=> query_embedding
  limit match_count;
$$;

-- Aucune lecture ni écriture publique : seule l'Edge Function (service role) accède aux données.
alter table documents enable row level security;
alter table messages enable row level security;
alter table leads enable row level security;
