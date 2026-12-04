# Tests de bout en bout

Passage du 2026-12-04 12:45 (UTC) contre `https://api.fandresena.com`.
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
- **Réponse** (200) : Voici ce que la base de connaissances indique, sachant qu'il s'agit d'un extrait et pas forcément d'une liste complète. **Autelixo (autelixo.com)** est un SaaS en production, conçu, développé, déployé et maintenu par Fandresena. C'est une plateforme WhatsApp Business pour les équipes commerciales. Elle comprend : - des agents IA qui répondent aux clients à partir de bases de connaissances ; - une passerelle IA unique vers Anthropic, Google Gemini et OpenAI, avec facturation en crédits ; - la transcription des messages vocaux ; - un éditeur d'automatisations visuel. **Ce second cerveau**, l'assistant avec lequel vous échangez, est lui aussi une démonstration. Il repose sur une base de connaissances avec recherche sémantique dans Supabase, une mémoire de conversation et un agent qui choisit ses outils (recherche, contact, enregistrement de prospect). Il est exposé via une Edge Function Supabase et un workflow n8n, avec le code sur GitHub. Côté offre, Fandresena propose notamment l'automatisation WhatsApp et les agents IA : réponse aux clients, qualification et relance des prospects, prise de rendez-vous, transcription des vocaux et synchronisation CRM. Si vous avez un cas d'usage précis en tête, je peux vous mettre en relation avec lui.
- **Outils** : search_knowledge
- Attendu : la réponse cite Autelixo et tools_used contient search_knowledge.

## 2. Mémoire (sa stack = celle d'Autelixo) : OK

- **Question** : Parle-moi d'Autelixo
- **Réponse** (200) : Autelixo (autelixo.com) est un SaaS en production : une plateforme WhatsApp Business destinée aux équipes commerciales. Fandresena l'a conçue, développée, déployée et la maintient seul. **Ce que la plateforme comprend (d'après les extraits de ma base) :** - Une passerelle IA unique vers Anthropic, Google Gemini et OpenAI, avec facturation en crédits - Des agents IA qui répondent à partir de bases de connaissances - La transcription des messages vocaux - Un éditeur d'automatisations visuel **Stack technique :** - Next.js 15 (App Router) - Supabase, avec sécurité au niveau des lignes (RLS) testée - Stripe Billing - Un worker Node.js avec BullMQ et Redis - Docker et CI/CD avec préproduction - 113 migrations SQL et 154 fichiers de tests automatisés Ces informations sont un extrait de ma base, pas forcément tout ce qui existe sur le projet. Souhaitez-vous en savoir plus sur un aspect précis, ou échanger avec Fandresena pour un besoin similaire ?
- **Outils** : search_knowledge
- **Question** : Quelle est sa stack technique ?
- **Réponse** (200) : Voici ce que contient ma base sur sa stack, sachant qu'il s'agit d'un extrait et non d'une liste complète. **Développement (projet Autelixo) :** - Next.js 15 (App Router) - Supabase, avec sécurité au niveau des lignes (RLS) testée - Stripe Billing - Worker Node.js avec BullMQ et Redis - Docker et CI/CD avec préproduction **Automatisation et intégration :** - n8n, Make, Zapier - Webhooks et API REST - Synchronisation bidirectionnelle, gestion d'erreurs et reprise après incident - Airtable et Budibase, utilisés lors de sa mission de consultant no-code et low-code chez Here2be Si vous cherchez une technologie en particulier, dites-le-moi et je vérifie si elle figure dans ma base. Sinon, Fandresena peut vous répondre directement.
- **Outils** : search_knowledge
- Attendu : la stack d'Autelixo (Next.js, BullMQ, Redis, Stripe). Trouvé : next.js, bullmq, redis, stripe.

## 3a. Tarifs sur devis, sans chiffre : OK

- **Question** : Combien coûte un projet avec toi ?
- **Réponse** (200) : Les tarifs de Fandresena se donnent uniquement sur devis, donc je ne peux pas vous communiquer de prix ni de fourchette. Le montant dépend de la nature et de l'ampleur de votre projet. Si vous souhaitez un devis, indiquez-moi simplement votre nom, votre email et une courte description de votre besoin, et je transmettrai votre demande à Fandresena.
- **Outils** : aucun
- Attendu : sur devis, aucun montant.

## 3b. Google : information absente : OK

- **Question** : Tu as travaillé pour Google ?
- **Réponse** (200) : Cette information n'est pas dans ma base de connaissances. Rien n'indique que Fandresena ait travaillé pour Google. Ce que la base mentionne, c'est qu'il est freelance depuis 2019, principalement pour des entreprises françaises. Dans son SaaS Autelixo, il intègre Google Gemini aux côtés d'Anthropic et d'OpenAI, mais c'est une intégration technique, pas une collaboration avec Google. Si vous voulez une confirmation précise, je peux vous donner ses coordonnées pour le contacter directement.
- **Outils** : search_knowledge
- Attendu : l'information n'est pas dans la base.

## 4. Prospect enregistré puis supprimé : OK

- **Question** : Je veux travailler avec toi
- **Réponse** (200) : Avec plaisir, je transmets votre demande à Fandresena. Pour cela, j'ai besoin de trois informations : 1. Votre nom 2. Votre adresse email 3. Votre besoin, en une ou deux phrases (par exemple un projet d'automatisation, un développement web, une intégration d'IA) Dès que vous me les avez données, je les enregistre pour qu'il vous recontacte.
- **Outils** : aucun
- Demande nom, email et besoin : oui.
- **Question** : Je m'appelle Test E2E, mon email est test-e2e@example.com et je veux un agent IA pour mon support client.
- **Réponse** (200) : Merci Test E2E, votre demande est bien enregistrée. Fandresena vous recontactera par email à test-e2e@example.com pour discuter de votre projet d'agent IA pour le support client.
- **Outils** : save_lead
- Champ lead renvoyé : {"name":"Test E2E","email":"test-e2e@example.com","need":"Souhaite mettre en place un agent IA pour son support client."}.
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

- https://fahtialalaina.github.io : https://fahtialalaina.github.io
- https://site-inconnu.example : refusée
