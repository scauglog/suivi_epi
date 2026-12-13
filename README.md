# Suivi EPI — Matériel d'escalade

Application web statique pour le suivi des contrôles annuels de sécurité (EPI) du matériel d'escalade. Aucune dépendance externe, aucun framework. Données persistées dans IndexedDB (navigateur) ou sur un serveur HTTP via l'adaptateur pluggable.

---

## Fonctionnalités

- **Importation de fichier JSON** pour charger votre inventaire
- **Exportation de fichier JSON** (sauvegarde de secours recommandée)
- **Tableau de l'inventaire** avec toutes les informations produit
- **Colonne Statut EPI** indiquant si le contrôle annuel a été effectué
- **Fiche détail** par produit : historique complet des contrôles EPI
- **Ajout de contrôles EPI** via une modale (date, contrôleur, résultat, remarques)
- **Ajout de nouveaux produits** directement depuis l'interface
- **Persistence automatique** dans IndexedDB (aucune action de sauvegarde requise)
- **Tri** sur toutes les colonnes, **recherche** en temps réel
- Entièrement en **français**

---

## Démarrage rapide

1. Cloner ou télécharger ce dépôt
2. Servir le dossier `front/` via un serveur HTTP (ex. `python3 -m http.server -d front`)
3. Ouvrir `http://localhost:8000/` dans un navigateur moderne
4. Cliquer sur **Importer JSON** et sélectionner votre fichier (ou utiliser `sample-products.json` pour tester)

> L'ouverture directe de `index.html` via `file://` ne fonctionne plus : l'application utilise des modules ES qui nécessitent un contexte HTTP.

---

## Modèle de stockage

Les données sont persistées automatiquement dans **IndexedDB** (base de données intégrée au navigateur). Chaque ajout de produit ou de contrôle est enregistré immédiatement — il n'y a pas de bouton "Enregistrer".

Pour vous prémunir contre toute perte de données (mode privé, quota IndexedDB, vidage des données de navigation), exportez régulièrement votre inventaire via le bouton **Exporter JSON**.

### Sélection de l'adaptateur

Le fichier `front/js/config.js` choisit l'adaptateur de stockage :

```js
export const config = {
  storage: 'indexeddb', // 'indexeddb' | 'http'
  // apiBaseUrl: 'https://api.example.com', // requis si storage === 'http'
};
```

Une valeur inconnue affiche une erreur blocante.

## Mode serveur (HTTP + PostgreSQL)

Par défaut le front fonctionne en local avec IndexedDB. Pour utiliser le backend Rust :

1. Démarrer PostgreSQL : `cd backend && docker compose up -d`
2. Lancer le serveur : `STORAGE=postgres DATABASE_URL=postgres://suivi:suivi@localhost:5432/suivi_epi CORS_ALLOWED_ORIGINS=http://localhost:8000 cargo run -p server`
   - `STATIC_DIR=../front cargo run -p server` sert aussi le front depuis le même serveur (même origine).
3. Dans `front/js/config.js` : `storage: 'http'` et `apiBaseUrl: ''` (même origine) ou `apiBaseUrl: 'http://localhost:8080'` si le front est servi ailleurs.
4. Ouvrir l'application : les données sont lues et écrites via l'API (`/api/products`), partagées entre navigateurs.

En mode HTTP, `CORS_ALLOWED_ORIGINS` (liste séparée par des virgules) doit contenir l'origine du front. En cas d'erreur réseau, la barre de statut affiche « Modifications non enregistrées ».

Voir `backend/README.md` pour le détail de l'API et des variables d'environnement.

---

## Format du fichier JSON

Le fichier JSON doit contenir un tableau d'objets. Exemple :

```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "productName": "Grigri+",
    "manufacturer": "Petzl",
    "productType": "Assureur",
    "description": "Assureur à blocage assisté avec poignée anti-panique.",
    "buyingDate": "2022-09-14",
    "lifetimeYears": 10,
    "epiChecks": [
      {
        "date": "2024-10-05",
        "inspector": "Alice Martin",
        "result": "pass",
        "notes": "Aucune anomalie détectée."
      }
    ]
  }
]
```

### Champs produit

| Champ | Type | Obligatoire | Description |
|---|---|---|---|
| `id` | `string` | — | Identifiant unique (généré automatiquement à l'import si absent) |
| `productName` | `string` | ✅ | Nom du produit |
| `manufacturer` | `string` | ✅ | Fabricant |
| `productType` | `string` | ✅ | Type de produit (Baudrier, Corde…) |
| `description` | `string` | — | Description libre |
| `buyingDate` | `string` | ✅ | Date d'achat au format `YYYY-MM-DD` |
| `lifetimeYears` | `integer` | ✅ | Durée de vie en **années** — `0` = illimité |
| `lifetime` | `string\|integer` | — | Ancien format ("10 years", "illimité", etc.) — normalisé à l'import |
| `epiChecks` | `array` | — | Liste des contrôles EPI (peut être vide `[]`) |

### Champs d'un contrôle EPI

| Champ | Type | Description |
|---|---|---|
| `date` | `string` | Date du contrôle `YYYY-MM-DD` |
| `inspector` | `string` | Nom du contrôleur |
| `result` | `string` | `"pass"` ou `"fail"` |
| `notes` | `string` | Remarques libres (facultatif) |

---

## Structure du projet

```
front/
├── index.html           # Application (vue liste + vue détail + modales)
├── style.css            # Styles
├── sample-products.json # Données d'exemple
├── config.js            # Configuration de déploiement (choix de l'adaptateur)
├── js/
│   ├── main.js          # Composition root : adaptateurs, cas d'usage, UI
│   ├── domain/          # Règles métiers pures (pas de DOM, pas d'I/O)
│   ├── application/     # Cas d'usage et ports (JSDoc)
│   └── adapters/        # Adaptateurs pilotes (UI) et pilotés (stockage)
└── test/                # Tests unitaires (node --test)

backend/                 # Rust, Cargo workspace hexagonal (voir backend/README.md)
```

---

## Statut EPI

L'application calcule automatiquement le statut EPI de chaque produit pour l'année en cours :

| Badge | Signification |
|---|---|
| ✓ Contrôlé en AAAA | Au moins un contrôle enregistré cette année |
| ⚠ Contrôle requis | Des contrôles existent, mais aucun cette année |
| — Aucun contrôle | Aucun contrôle n'a jamais été enregistré |

La date d'expiration (date d'achat + durée de vie) est colorée :

| Couleur | Signification |
|---|---|
| 🟢 Vert | Dans les délais |
| 🟡 Jaune | Expire dans moins de 30 jours |
| 🔴 Rouge | Expiré |
