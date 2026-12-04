#!/bin/sh
# Applique dans l'ordre les migrations de supabase/migrations qui ne l'ont pas encore été.
# Chaque fichier passe dans une transaction ; les versions appliquées sont notées dans
# supabase_migrations.schema_migrations, comme le fait la CLI Supabase.
set -eu

export PGHOST=db PGUSER=postgres PGDATABASE=postgres PGPASSWORD="$POSTGRES_PASSWORD"
psql_q() { psql -v ON_ERROR_STOP=1 -X -q "$@"; }

until pg_isready -q; do sleep 1; done

psql_q -c "create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (
    version text primary key, applied_at timestamptz not null default now());"

for file in /migrations/*.sql; do
  version=$(basename "$file" .sql)
  applied=$(psql_q -tA -c "select 1 from supabase_migrations.schema_migrations where version = '$version'")
  if [ "$applied" = "1" ]; then
    echo "déjà appliquée : $version"
    continue
  fi
  echo "application : $version"
  psql_q --single-transaction -f "$file" \
    -c "insert into supabase_migrations.schema_migrations (version) values ('$version')"
done
# PostgREST garde un cache du schéma : on lui demande de le recharger (nouvelles fonctions, colonnes).
psql_q -c "notify pgrst, 'reload schema'"
echo "Migrations à jour."
