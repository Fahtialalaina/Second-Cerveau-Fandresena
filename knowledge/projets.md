# Projets

## Autelixo, SaaS en production
Autelixo (autelixo.com) est une plateforme WhatsApp Business pour les équipes commerciales, conçue, développée, déployée et maintenue par Fandresena. Elle comprend une passerelle IA unique vers Anthropic, Google Gemini et OpenAI avec facturation en crédits, des agents IA qui répondent depuis des bases de connaissances, la transcription des messages vocaux et un éditeur d'automatisations visuel.

## Autelixo, stack technique
Next.js 15 App Router, Supabase avec sécurité au niveau des lignes (RLS) testée, Stripe Billing, worker Node.js avec BullMQ et Redis, Docker, CI/CD avec préproduction. 113 migrations SQL et 154 fichiers de tests automatisés.

## Plateforme métier multi-marques
Pour Outsider Group, Fandresena a construit Lead Router : un back-office à rôles avec 54 fonctions serveur et 46 tables PostgreSQL. Un LLM fait l'extraction structurée des demandes entrantes et remplit le CRM automatiquement, environ 60 dossiers par jour, avec une validation humaine sur les cas incertains.

## Automatisation WhatsApp pour une conciergerie
Un système en production qui surveille des dizaines de groupes WhatsApp de propriétaires, centralise les messages vers le groupe de l'équipe, déclenche une alerte sur les mots-clés d'urgence et envoie chaque soir un compte rendu des messages restés sans réponse.

## Intégrations multi-clients
Des chaînes d'automatisation entre systèmes métier pour plusieurs clients français : synchronisation CRM (dont GoHighLevel et Zoho), import et export ERP, rapprochement bancaire et comptable, reporting quotidien, sous n8n et Make, avec gestionnaire d'erreurs dédié.

## Sites et boutiques
47 sites livrés en sept ans, dont 5 boutiques en ligne, sur WordPress, WooCommerce et Next.js. Fandresena met en place des interfaces simples pour que le client modifie lui-même ses contenus et ses tarifs.

## Ce second cerveau
Cet assistant est lui-même une démonstration : une base de connaissances avec recherche sémantique dans Supabase, une mémoire de conversation, et un agent qui choisit ses outils (recherche, contact, enregistrement de prospect). Exposé via une Edge Function Supabase et un workflow n8n, code sur GitHub.
