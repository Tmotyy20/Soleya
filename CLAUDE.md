# Soleya : site vitrine + administration

Site vitrine de Soleya, activité freelance en **communication, marketing et création graphique**.
Objectifs : présenter les services, valoriser le portfolio, convertir les visiteurs en clients (prise de contact).
La cliente doit pouvoir **modifier elle-même** les contenus via une page `/admin`.

## Stack (validée)
- **Astro 7** + adaptateur **@astrojs/cloudflare v14** (déploiement en Cloudflare Worker avec assets statiques)
  - Pages publiques **prérendues en statique** (`export const prerender = true`)
  - `/admin` et routes API rendues **côté serveur** (Cloudflare Workers)
- **Tailwind CSS** pour le style
- **Supabase** (offre gratuite)
  - Postgres : contenus du site
  - Auth : connexion de la cliente à `/admin` (email + mot de passe, pas d'inscription publique)
  - Storage : images du portfolio, logos, images d'articles
- **Cloudflare Workers** : hébergement + nom de domaine (`wrangler.jsonc` au format Workers, pas de clé `pages_build_output_dir`)
- Pas de sessions Astro (`session: false`) : l'auth admin passe par les cookies Supabase
- URLs sans barre finale (`trailingSlash: "never"`, `build.format: "file"`)
- Îlots interactifs de l'admin : à choisir au moment du développement (React ou Svelte), seulement dans `/admin`

## Flux de publication
1. La cliente modifie un contenu dans `/admin`
2. Écriture dans Supabase
3. Appel du **deploy hook Cloudflare** : rebuild du site statique (environ 1 min)
4. Le site public est à jour

Pourquoi : performance et SEO maximum, et le site public **ne dépend pas de Supabase à l'exécution**. L'offre gratuite Supabase met en pause les projets inactifs, mais le site reste en ligne.

## Contenus éditables depuis /admin
- **Textes des pages** : accroches, services, à propos, coordonnées
- **Portfolio** : projets (titre, catégorie, description, images, ordre, publié/brouillon)
- **Logos clients** : community management et UGC (nom, image, ordre)
- **Blog / actualités** : articles (titre, slug, extrait, contenu riche, image de couverture, date, publié/brouillon)

## Sécurité
- **RLS activé sur toutes les tables** : lecture publique uniquement des contenus publiés ; écriture réservée aux utilisateurs authentifiés admin
- La clé `service_role` Supabase **ne doit jamais** aller côté client ni dans le repo
- Secrets en variables d'environnement (`.env` local ignoré par git, secrets Cloudflare en prod)
- `/admin` protégé par un middleware Astro qui vérifie la session Supabase
- Uploads : limiter les types (jpg, png, webp, svg exclu) et la taille

## Commandes
- `npm run dev` : serveur local
- `npm run build` : build de production
- `npm run preview` : prévisualiser le build dans le runtime Cloudflare (`astro preview`)

## Identité visuelle

### Couleurs
| Token         | Nom           | Hex       | Usage                                      |
|---------------|---------------|-----------|--------------------------------------------|
| `brown`       | Dark Brown    | `#462E23` | Texte principal, header, boutons           |
| `brown-light` | (maquette)    | `#745144` | Cartes secondaires, survols                |
| `butter`      | Butter Yellow | `#FEF1B6` | Rayures, boutons secondaires, footer       |
| `nebula`      | Nebula        | `#BFDDDC` | Rayures, fonds de section                  |
| `seashell`    | Seashell      | `#F1F1F1` | Fonds de cartes photo                      |
| `cream`       | (maquette)    | `#FCFDF6` | Fond principal, cartes, formulaires        |

Contraste : la maquette met du texte blanc sur `nebula` (titre « Ce que je propose », coordonnées). Ce contraste est insuffisant (AA non atteint) : à valider avec la cliente.

### Typographie (confirmée)
- **Titres** : **Jumper Black** (Måns Grebäck), en **majuscules** (utilitaire `title`), repli Montserrat Bold
  - Fichier `public/fonts/jumper-black.woff2` **ignoré par git** : la version fournie est « personal use only » et le repo est public. Le site en ligne affiche Montserrat tant que la licence web n'est pas achetée (mansgreback.com/fonts/jumper) et le fichier sous licence ajouté au déploiement
- **Textes** : Poppins Regular
- Logotype "SOLEYA" du header : image (`src/assets/brand/logotype-soleya.png`)
- Polices auto-hébergées (`@fontsource`) : pas d'appel à Google Fonts (RGPD)

### Motifs et ambiance
- **Rayures verticales** alternées Nebula / Butter (utilitaire `stripes`), largeur calée sur la maquette (152 px pour 1366 px, soit ~11,1vw)
- Boutons en pilule (utilitaire `btn`), cartes arrondies (`--radius-card`)
- Logo : soleil stylisé avec un "S" central. Version marron (fonds clairs), version bleu/jaune (header marron)
- Ambiance : Méditerranée, été, rétro chic, lumineux, doux
- L'admin reprend la charte, en plus sobre et fonctionnel

### Maquettes
- Accueil : `design/maquette-accueil.png` (référence pour toute modification de la page d'accueil)
- Community management : `design/maquette-community-management.png`
- Création textile : `design/maquette-creation-textile.png`
- Logo & charte graphique : `design/maquette-logo-charte-graphique.png`
- Création de contenu UGC : `design/maquette-creation-contenu-ugc.png`
- Flyers & affiches : `design/maquette-flyers-affiches.png`

## Arborescence du site public
Navigation (maquette) : Accueil · À propos · Projets · Contact

1. **Accueil** (fait) : hero rayé, « Ce que je propose » (6 services), à propos, mes projets, mes valeurs, formulaire de contact
   - « Ce que je propose » = **carrousel 3D de dossiers** (`ServicesCarousel` + `src/scripts/services-carousel.ts`, three.js chargé à la demande quand la section approche ; liste de liens en repli sans WebGL/JS). Le dossier au centre laisse sortir 3 aperçus par la fente. Dépendance `three` ajoutée à la demande de Timoty.
   - Visuels : dossiers sources dans `design/carousel/dossiers/`, ordre/aperçus dans `design/carousel/config.json`, puis `python3 scripts/carousel/prepare.py` (Pillow + OpenCV) qui génère `src/assets/carousel/*.webp` et `src/content/carousel.json`. Règle d'ordre (vérifiée par le script) : jamais deux dossiers classiques, deux jaunes ou deux bleus côte à côte.
   - Textes : `home.services.N` (titre), `home.services.desc.N`, `home.services.discover`
   - « Mes valeurs » (`ValuesSection`, partagée avec les pages services) : cartes qui se retournent au survol (souris) ou au toucher/Entrée (`aria-pressed`), fondu si mouvement réduit. Dos : `home.values.back.N` (TODO, textes à fournir par la cliente)
2. **Pages services** (`/services/<slug>`) : hero photo, « Qu'est-ce que c'est ? », packs tarifaires (table `service_packs`), logos clients, valeurs, contact. Composants réutilisables : `ServiceHero` (titre beurre ou marron), `ServiceIntro` (thème brun, bleu ou beurre, visuel en image ou en slot, paragraphe de conclusion `outro`), `PacksSection`, `ClientLogosSection` (`type` cm ou ugc), `GallerySection` (projets publiés d'une catégorie, disposition `collage` ou `grid`), `ContactSection` (option `band` : titre dans un bandeau marron). Fait : `community-management`, `creation-textile`, `logo-charte-graphique`, `creation-contenu-ugc`, `flyers-affiches` (liens depuis les cartes de l'accueil). Reste : stratégie marketing (pas de maquette)
3. **À propos** (`/a-propos`) : page détaillée (lien « En savoir plus sur moi »)
4. **Projets** (`/projets`) : grille filtrable (Identité visuelle, Print, Community management, Création de contenu, Création textiles) + page détail projet
5. **Blog** : liste + page article (pas encore dans la navigation de la maquette)
6. **Contact** : section partagée (`ContactSection`) en bas de chaque page (`#contact`), le formulaire revient sur la page d'origine ; les messages sont enregistrés dans `contact_messages`
7. Mentions légales et politique de confidentialité (obligatoires, liens dans le footer)

Textes : clés `home.*` (accueil, valeurs, contact) `cm.*`, `tx.*`, `lg.*`, `ugc.*`, `fl.*` (pages services) de `page_sections`. Packs : `service_packs`. Source unique des valeurs par défaut : `src/content/default-content.json` ; régénérer `supabase/seed.sql` avec `npm run seed:sql` après modification.

## Assets initiaux
Source : dossier fourni par la cliente (affiches, chartes, logos clients CM, logos UGC, portrait).
Ils seront importés dans Supabase Storage via un script de seed. Restent dans le repo : le logo et la charte (`src/assets/brand/`), les visuels de maquette (`src/assets/home/`, `src/assets/services/`) une copie des logos clients (`src/assets/clients/cm|ugc/`, fonds rendus transparents) et des visuels de projets (`src/assets/gallery/`), utilisées seulement sans Supabase ou sans projet publié.

## Conventions
- TypeScript strict
- Fichiers : minuscules, sans espaces ni accents, avec tirets
- Un composant par fichier, en PascalCase, dans `src/components/` (public) et `src/components/admin/` (admin)
- Images publiques via `astro:assets` quand c'est possible, toujours un `alt` descriptif (champ obligatoire dans l'admin)
- Couleurs et polices uniquement via les tokens Tailwind, jamais de hex en dur
- Mobile first ; accessibilité AA ; `prefers-reduced-motion` respecté
- Migrations SQL Supabase versionnées dans `supabase/migrations/`
- Commits courts en français : `feat: section hero accueil`

## À ne pas faire
- Ne pas changer de stack ni ajouter de dépendance lourde sans demander
- Ne jamais inventer de textes clients, témoignages ou chiffres : laisser un `TODO` visible
- Ne jamais committer de secret ou de fichier `.env`
