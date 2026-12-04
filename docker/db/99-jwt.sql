-- Repris de supabase/docker (licence Apache 2.0) : durée de validité des JWT.
\set jwt_exp `echo "$JWT_EXP"`

ALTER DATABASE postgres SET "app.settings.jwt_exp" TO :'jwt_exp';
