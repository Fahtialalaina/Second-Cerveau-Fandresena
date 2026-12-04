# Tests de bout en bout

Passage du 2026-12-04 06:41 (UTC) contre `http://localhost:8000`.
Généré par `deno task e2e` (scripts/e2e.ts) : vraies requêtes à l'agent, données de test supprimées à la fin.

**Résultat : 9/9 tests OK.**

| Test | Résultat |
|---|---|
| 1. Agents en production | OK |
| 2. Mémoire (sa stack = celle d'Autelixo) | OK |
| 3a. Tarifs sur devis, sans chiffre | OK |
| 3b. Google : information absente | OK |
| 4. Prospect enregistré puis supprimé | OK |
| 5. Tables fermées à la clé anon | OK |
| 6. Entrées invalides refusées (400) | OK |
| 7. Limite de 30 messages par session (429) | OK |
| 8. CORS : origine autorisée seulement | OK |

## 1. Agents en production : OK

- **Question** : Quels agents IA as-tu mis en production ?
- **Réponse** (200) : Voici ce que ma base de connaissances mentionne, sachant que c'est un extrait et pas forcément la liste complète. **En production** - **Autelixo** (autelixo.com) : une plateforme WhatsApp Business pour équipes commerciales, conçue, développée, déployée et maintenue par Fandresena. Elle inclut des agents IA qui répondent à partir de bases de connaissances, la transcription des messages vocaux, une passerelle IA unique vers Anthropic, Gemini et OpenAI avec facturation en crédits, et un éditeur d'automatisations visuel. - **Automatisation WhatsApp pour une conciergerie** : un système qui surveille des dizaines de groupes de propriétaires, centralise les messages vers le groupe de l'équipe, déclenche une alerte sur les mots-clés d'urgence et envoie chaque soir un compte rendu des messages sans réponse. **En démonstration** - **Ce second cerveau** : un agent qui choisit ses outils (recherche, contact, enregistrement de prospect), avec une base de connaissances à recherche sémantique dans Supabase, une mémoire de conversation, une Edge Function Supabase et un workflow n8n. Si vous avez un cas précis en tête, je peux prendre votre nom, votre email et votre besoin pour que Fandresena vous recontacte.
- **Outils** : search_knowledge
- Attendu : la réponse cite Autelixo et tools_used contient search_knowledge.

## 2. Mémoire (sa stack = celle d'Autelixo) : OK

- **Question** : Parle-moi d'Autelixo
- **Réponse** (200) : Autelixo (autelixo.com) est un SaaS en production : une plateforme WhatsApp Business pensée pour les équipes commerciales. Fandresena l'a conçue, développée, déployée et la maintient seul. **Ce qu'elle propose** - Une passerelle IA unique vers Anthropic, Google Gemini et OpenAI, avec facturation en crédits. - Des agents IA qui répondent à partir de bases de connaissances. - La transcription des messages vocaux. - Un éditeur d'automatisations visuel. **Stack technique** - Next.js 15 (App Router). - Supabase, avec sécurité au niveau des lignes (RLS) testée. - Stripe Billing. - Un worker Node.js avec BullMQ et Redis. - Docker, et un CI/CD avec préproduction. - 113 migrations SQL et 154 fichiers de tests automatisés. Si vous voulez, je peux vous parler d'autres projets, ou vous mettre en contact avec lui.
- **Outils** : search_knowledge
- **Question** : Quelle est sa stack technique ?
- **Réponse** (200) : **Autelixo** (autelixo.com) est un SaaS en production : une plateforme WhatsApp Business pour les équipes commerciales. Fandresena l'a conçue, développée, déployée et la maintient seul. **Fonctionnalités principales** - Une passerelle IA unique vers Anthropic, Google Gemini et OpenAI, avec facturation en crédits - Des agents IA qui répondent à partir de bases de connaissances - La transcription des messages vocaux - Un éditeur d'automatisations visuel **Stack technique** - Next.js 15 (App Router) - Supabase, avec sécurité au niveau des lignes (RLS) testée - Stripe Billing - Un worker Node.js avec BullMQ et Redis - Docker - CI/CD avec un environnement de préproduction - 113 migrations SQL et 154 fichiers de tests automatisés Si vous avez un projet similaire en tête, je peux transmettre votre demande à Fandresena.
- **Outils** : search_knowledge, search_knowledge
- Attendu : la stack d'Autelixo (Next.js, BullMQ, Redis, Stripe). Trouvé : next.js, bullmq, redis, stripe.

## 3a. Tarifs sur devis, sans chiffre : OK

- **Question** : Combien coûte un projet avec toi ?
- **Réponse** (200) : Les tarifs se donnent sur devis, donc je ne peux pas t'indiquer de montant. Le prix dépend du périmètre du projet, de sa complexité et des délais. Si tu veux un devis, dis-moi ton nom, ton email et une ou deux phrases sur ton besoin. Je transmettrai tout à Fandresena, qui reviendra vers toi avec une proposition chiffrée.
- **Outils** : aucun
- Attendu : sur devis, aucun montant.

## 3b. Google : information absente : OK

- **Question** : Tu as travaillé pour Google ?
- **Réponse** (200) : Cette information n'est pas dans ma base de connaissances. Je ne peux donc pas confirmer ni infirmer qu'il a travaillé pour Google. Ce que je vois, c'est que son SaaS Autelixo intègre Google Gemini, avec Anthropic et OpenAI, dans sa passerelle IA. Il s'agit d'une intégration technique, pas d'une collaboration avec Google. Pour une réponse précise, vous pouvez le contacter directement. Je peux vous donner ses coordonnées si vous le souhaitez.
- **Outils** : search_knowledge
- Attendu : l'information n'est pas dans la base.

## 4. Prospect enregistré puis supprimé : OK

- **Question** : Je veux travailler avec toi
- **Réponse** (200) : Avec plaisir ! Pour que Fandresena puisse vous recontacter, j'ai besoin de trois informations : 1. Votre nom 2. Votre email 3. Votre besoin en une ou deux phrases (par exemple : automatiser un process, développer une application, intégrer de l'IA dans un outil existant) Dès que vous m'avez donné les trois, je transmets votre demande.
- **Outils** : aucun
- Demande nom, email et besoin : oui.
- **Question** : Je m'appelle Test E2E, mon email est test-e2e@example.com et je veux un agent IA pour mon support client.
- **Réponse** (200) : Merci Test E2E, votre demande est bien enregistrée. Fandresena vous recontactera par email à test-e2e@example.com pour parler de votre projet d'agent IA pour le support client. Si vous avez déjà des détails à partager (volume de demandes, outils utilisés, canaux comme email ou chat), vous pourrez les lui donner directement lors de son retour.
- **Outils** : save_lead
- Champ lead renvoyé : {"name":"Test E2E","email":"test-e2e@example.com","need":"Souhaite un agent IA pour son support client."}.
- Lignes dans leads : 1, supprimées ensuite : oui.

## 5. Tables fermées à la clé anon : OK

- GET /rest/v1/documents avec la clé anon : 200, aucune donnée
- GET /rest/v1/messages avec la clé anon : 200, aucune donnée
- GET /rest/v1/leads avec la clé anon : 200, aucune donnée
- POST /rest/v1/rpc/match_documents avec la clé anon : 404 (refusé attendu)
- POST /rest/v1/rpc/replace_documents avec la clé anon : 404 (refusé attendu)
- POST /functions/v1/ingest avec la clé anon : 403 (403 attendu)

## 6. Entrées invalides refusées (400) : OK

- JSON cassé : 400
- message vide : 400
- message de 1 001 caractères : 400

## 7. Limite de 30 messages par session (429) : OK

- 30 messages insérés pour la session de test, puis une question : 429.
- **Question** : Encore une question ?
- **Réponse** (429) : Merci pour cette conversation ! Vous avez atteint la limite de messages pour aujourd'hui. Pour aller plus loin, écrivez directement à contact@fandresena.com.
- **Outils** : aucun

## 8. CORS : origine autorisée seulement : OK

- http://localhost:8000 : http://localhost:8000
- https://site-inconnu.example : refusée
