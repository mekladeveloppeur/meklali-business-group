# Meklali Business Group

| Adresse | Contenu |
|---|---|
| `/` | Système de gestion façon Excel (connexion obligatoire) |
| `/boutique/` | Boutique publique |
| `/admin/` | Admin Django : produits et photos de la boutique |

## Système de gestion

Transactions, ventes, achats, stock, clients, fournisseurs, finance, factures,
paiements et rapports. Une cellule s'enregistre dès qu'on la quitte.

- **Import Excel** (.xlsx ou .csv) : la première ligne contient les noms des
  colonnes, comme dans l'export Excel. Une ligne dont le numéro (ou le code, ou
  le nom) existe déjà est mise à jour ; les autres sont ajoutées.
  En cas d'erreur, rien n'est importé.
- **Données de démonstration** : Settings → Load demo data (système vide seulement).
- **Rôles** : Admin (tout), Manager (données, voit les utilisateurs),
  Accountant (données), Staff (lecture seule).
- **Bénéfice** = ventes − coût des ventes. Les achats sont affichés à part.
- La quantité en stock se modifie à la main : une vente ne la diminue pas.

## Lancer sur l'ordinateur

```bash
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_categories
python manage.py createsuperuser
python manage.py runserver
```

Tests : `python manage.py test`

Python 3.12 ou plus récent est nécessaire (Django 6.1).

## Modifier les écrans de gestion

Le code est dans `frontend/` (React). Après un changement :

```bash
cd frontend && npm install && npm run build
```

Le résultat, `static/gestion/app.js`, doit être envoyé sur GitHub avec le reste.

## Mettre en ligne (Render + Neon)

1. Neon : créer un projet et copier l'adresse `postgresql://...`.
2. Render : New → Blueprint → choisir ce dépôt (Render lit `render.yaml`).
3. Remplir `DATABASE_URL`, `DJANGO_SUPERUSER_USERNAME`, `DJANGO_SUPERUSER_EMAIL`,
   `DJANGO_SUPERUSER_PASSWORD`, `CONTACT_PHONE` et `CONTACT_WHATSAPP`.

Ne jamais mettre de mot de passe ni l'adresse Neon dans GitHub. Pour un domaine
personnel, ajouter `ALLOWED_HOSTS` (ex : `meklali.com,www.meklali.com`).
Chaque `git push` met le site à jour ; les données restent dans Neon.
