-- Recherche hybride : vecteurs (pgvector) + plein texte Postgres en français, fusionnés par
-- Reciprocal Rank Fusion. gte-small comprend moins bien le français qu'un modèle multilingue :
-- les mots exacts de la question ("production", "Autelixo", "n8n") rattrapent ce que l'embedding rate.

alter table documents
  add column if not exists fts tsvector
  generated always as (to_tsvector('french', title || ' ' || content)) stored;

create index if not exists documents_fts_idx on documents using gin (fts);

create or replace function hybrid_search(
  query_text text,
  query_embedding vector(384),
  match_count int default 5,
  min_similarity float default 0.83,
  rrf_k int default 50
)
returns table (id bigint, source text, title text, content text, similarity float, score float)
language sql stable
as $$
  with semantic as (
    -- Les plus proches au sens vectoriel, au-dessus du seuil (le hors sujet reste en dessous).
    select d.id, row_number() over (order by d.embedding <=> query_embedding) as rank
    from documents d
    where 1 - (d.embedding <=> query_embedding) >= min_similarity
    order by d.embedding <=> query_embedding
    limit match_count * 2
  ),
  words as (
    -- N'importe quel mot significatif de la question (OU logique), racinisé en français.
    select to_tsquery('french', string_agg(quote_literal(w), ' | ')) as q
    from unnest(tsvector_to_array(to_tsvector('french', query_text))) as w
  ),
  keyword as (
    select d.id, row_number() over (order by ts_rank_cd(d.fts, words.q) desc) as rank
    from documents d, words
    where words.q is not null and d.fts @@ words.q
    order by ts_rank_cd(d.fts, words.q) desc
    limit match_count * 2
  )
  select d.id, d.source, d.title, d.content,
         1 - (d.embedding <=> query_embedding) as similarity,
         coalesce(1.0 / (rrf_k + s.rank), 0) + coalesce(1.0 / (rrf_k + k.rank), 0) as score
  from semantic s
  full outer join keyword k on k.id = s.id
  join documents d on d.id = coalesce(s.id, k.id)
  order by score desc
  limit match_count;
$$;

revoke execute on function hybrid_search(text, vector, int, float, int) from public, anon, authenticated;
grant execute on function hybrid_search(text, vector, int, float, int) to service_role;
