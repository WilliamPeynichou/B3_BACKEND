# Express API

Application web de catalogue de produits : inscription et connexion (JWT), gestion des droits par rôles, ajout de produits avec image, recherche et pagination.
Stack : Node.js, TypeScript, Express 5, Sequelize, MySQL.

## Prérequis

- Node.js 20 ou plus
- MySQL démarré. Configuration par défaut du projet : `localhost:8889`, utilisateur `root`, mot de passe `root` (réglages MAMP)

## Lancer le projet

À exécuter à la racine du projet :

```bash
npm install
cp .env.example .env
npm run setup
npm run dev
```

- `cp .env.example .env` : à faire seulement si `.env` n'existe pas déjà.
- `npm run setup` : compile, crée la base `express_structure` si elle n'existe pas, applique les migrations et crée le compte admin. Relançable sans risque.
- `npm run dev` : démarre le serveur et bloque le terminal. Ctrl+C pour l'arrêter.

Application : http://localhost:3000
Documentation de l'API : http://localhost:3000/api/docs

### Démarrage sans bloquer le terminal

```bash
npm run build
nohup npm start > server.log 2>&1 &
```

Arrêt :

```bash
pkill -f "node dist/server.js"
```

### Vérifier que tout fonctionne

```bash
curl -s http://localhost:3000/api/health
```

Réponse attendue : `{"success":true,"data":{"status":"ok","uptime":...}}`

```bash
curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin12345"}'
```

Réponse attendue : `"success":true` avec un `accessToken` et `"role":"admin"`.

## Comptes

| Compte | Identifiants |
|---|---|
| Admin (créé par `npm run setup`) | `admin@example.com` / `Admin12345` |
| Utilisateur | onglet « Inscription » de l'application |

L'email et le mot de passe admin se règlent avec `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `.env`, avant `npm run setup`.
Un mot de passe doit avoir au moins 8 caractères, avec une majuscule, une minuscule et un chiffre.

## Configuration

Tout est dans `.env` (modèle : `.env.example`). Variables utiles :

| Variable | Rôle | Défaut |
|---|---|---|
| `PORT` | port du serveur | `3000` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | connexion MySQL | `localhost`, `8889`, `root`, `root`, `express_structure` |
| `JWT_SECRET` | secret de signature, 16 caractères minimum | à remplacer en production |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | compte admin créé par `npm run setup` | `admin@example.com`, `Admin12345` |
| `SMTP_*` | envoi d'e-mails (bienvenue, mot de passe oublié) | vide : les e-mails sont écrits dans les logs |

En production (`NODE_ENV=production`), `CORS_ORIGIN`, `JWT_REFRESH_SECRET` et un `JWT_SECRET` personnalisé sont obligatoires.

## Commandes

| Commande | Effet |
|---|---|
| `npm run setup` | crée la base, migre, crée l'admin |
| `npm run dev` | serveur de développement avec rechargement |
| `npm run build` | compile vers `dist/` et vérifie les types |
| `npm start` | lance la version compilée |
| `npm test` | tests unitaires (aucune base requise) |
| `npm run test:e2e` | tests de l'API sur une base temporaire, supprimée ensuite |
| `npm run db:migrate` / `npm run db:migrate:undo` | applique / annule la dernière migration |

## Fonctionnalités

- Inscription, connexion, déconnexion, mot de passe oublié, profil (`/api/auth/me`)
- Session par jeton d'accès (15 min) et jeton de rafraîchissement (5 jours) renouvelé à chaque usage
- Droits en bitmask 64 bits : rôles `user`, `moderator`, `admin`, modifiables par un admin
- Produits : création avec image, modification par leur créateur, suppression selon les droits
- Liste de produits : recherche, filtre de prix, tri, pagination

## Structure

```
src/
  core/        erreurs, droits, événements, adaptateurs techniques, configuration
  contexts/
    identity/  comptes, sessions, droits
    catalog/   produits
  container.ts assemblage de l'application
  app.ts       configuration Express
  server.ts    démarrage
public/        interface web
tests/         tests unitaires et tests de l'API
```

Chaque contexte suit le même découpage : `domain`, `application`, `infrastructure`, `presentation`.

## Problèmes courants

| Message | Cause | Solution |
|---|---|---|
| `ECONNREFUSED` | MySQL n'est pas démarré ou le port ne correspond pas | démarrer MySQL, vérifier `DB_PORT` |
| `Access denied for user` | identifiants MySQL incorrects | corriger `DB_USER` et `DB_PASS` |
| `Configuration invalide : ...` | variable manquante ou incorrecte dans `.env` | le message nomme la variable |
| `ADMIN_PASSWORD requis` | `ADMIN_PASSWORD` absent de `.env` | l'ajouter puis relancer `npm run setup` |
| `EADDRINUSE` | le port est déjà utilisé | changer `PORT` dans `.env` ou arrêter l'autre processus |
