# ARMS — Plateforme électorale

Application web de vote en ligne pour l'Association des Ressortissants Mirontsiens au Sénégal.

## Stack
- React + Vite
- Supabase Auth et base PostgreSQL
- Déploiement statique compatible Vercel ou Netlify

## Développement local
1. Installer Node.js (version LTS).
2. Installer les dépendances : `npm install`
3. Copier `.env.example` vers `.env.local` et renseigner les variables.
4. Lancer : `npm run dev`

## Variables d'environnement
- `VITE_SUPABASE_URL` : URL du projet Supabase.
- `VITE_SUPABASE_ANON_KEY` : clé Publishable Supabase (jamais la Secret key).

Ne jamais placer une clé Supabase Secret ou service_role dans le navigateur ou dans les variables VITE_.

## État du projet
La première interface et le flux de connexion par lien e-mail sont en place. Les pages de scrutin, l'espace administrateur, les tests de sécurité et le déploiement restent à réaliser avant toute élection réelle.
