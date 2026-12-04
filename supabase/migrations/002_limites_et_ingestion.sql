-- Limites d'usage : l'agent compte les questions de la dernière heure, toutes sessions confondues.
create index if not exists messages_created_at_idx on messages (created_at) where role = 'user';

-- Ingestion atomique : remplace toute la base de connaissances en une seule transaction.
-- rows : [{ "source": "...", "title": "...", "content": "...", "embedding": [0.1, ...] }]
create or replace function replace_documents(rows jsonb)
returns int
language plpgsql
as $$
begin
  delete from documents where true;
  insert into documents (source, title, content, embedding)
  select r->>'source', r->>'title', r->>'content', (r->'embedding')::text::vector
  from jsonb_array_elements(rows) as r;
  return jsonb_array_length(rows);
end;
$$;

-- Réservée à la clé service role : ni anon ni authenticated ne peuvent l'appeler.
revoke execute on function replace_documents(jsonb) from public, anon, authenticated;
grant execute on function replace_documents(jsonb) to service_role;

-- La recherche reste réservée au serveur : les visiteurs passent par l'agent, jamais directement par l'API.
revoke execute on function match_documents(vector, int, float) from public, anon, authenticated;
grant execute on function match_documents(vector, int, float) to service_role;
