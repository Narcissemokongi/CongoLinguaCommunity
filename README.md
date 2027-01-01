# CongoLingua Community — démarrage local

## Prérequis
- Node.js 20.9 ou plus récent (recommandé : version LTS récente)
- npm
- Le projet Supabase `congolingua-community`

## Installation sur Windows / PowerShell

1. Extraire le contenu de cette archive dans `E:\CongoLinguaCommunity`.
2. Ouvrir PowerShell dans ce dossier.
3. Vérifier Node et npm :

```powershell
node --version
npm --version
```

4. Créer la configuration locale :

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

5. Dans `.env.local`, conserver l'URL Supabase déjà inscrite et remplacer la valeur de `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` par la clé `sb_publishable_...` du projet Supabase.

6. Installer les dépendances et lancer le projet :

```powershell
npm install
npm run dev
```

7. Ouvrir `http://localhost:3000`.

## Important
- La clé `sb_publishable_...` est destinée au client public. Ne jamais mettre une clé `service_role` ou une clé secrète dans le navigateur, dans `.env.local` avec un préfixe `NEXT_PUBLIC_`, ou dans Git.
- Le profil et le rôle `member` sont créés automatiquement par le déclencheur Supabase déjà configuré.
- Le projet démarre avec une page d'accueil qui lit `public.languages`, ainsi que les pages d'inscription et de connexion.
- Le réglage de confirmation des e-mails se fait dans Supabase Auth. Si la confirmation est activée, l'utilisateur devra confirmer son e-mail avant la connexion.
- Cette première version est un socle de démarrage. Les formulaires de contribution, vote, commentaires et modération seront ajoutés après validation de l'installation.

## Vérifier l'environnement
Si `node --version` renvoie une version inférieure à 20.9, mettez Node.js à jour avant `npm install`.
