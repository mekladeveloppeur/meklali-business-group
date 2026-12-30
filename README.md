# Meklali Business Group — Site web (Django)

Site vitrine + boutique pour **Meklali Business Group** (Djibouti, Balbala).
Design "antigravity" (cartes flottantes, diagonale reprise de la carte de visite)
aux couleurs de la marque : vert forêt, orange, crème.

Tu peux ajouter, modifier ou supprimer des produits (avec images) directement
depuis l'espace administrateur Django, sans toucher au code.

---

## 1. Installation (première fois)

Il faut Python 3.10+ installé sur ton ordinateur.

```bash
# 1. Se placer dans le dossier du projet
cd meklali_site

# 2. Créer un environnement virtuel (recommandé)
python3 -m venv venv
source venv/bin/activate          # sur Windows : venv\Scripts\activate

# 3. Installer les dépendances
pip install -r requirements.txt

# 4. Créer la base de données
python manage.py migrate

# 5. Créer automatiquement les 5 catégories (Shopping, Fashion, Electronics, Gifts, Home & More)
python manage.py seed_categories

# 6. Créer ton compte administrateur (pour ajouter des produits)
python manage.py createsuperuser
# → il te demande un nom d'utilisateur, un email (optionnel) et un mot de passe

# 7. Lancer le site
python manage.py runserver
```

Le site est ensuite visible sur : **http://127.0.0.1:8000/**
L'espace admin (pour ajouter des produits) : **http://127.0.0.1:8000/admin/**

---

## 2. Ajouter un produit

1. Va sur http://127.0.0.1:8000/admin/ et connecte-toi avec le compte créé à l'étape 6.
2. Clique sur **Products** → **Ajouter Product**.
3. Remplis : catégorie, nom, description, prix, image principale.
   - Tu peux ajouter des images supplémentaires dans la section **Product images** en bas du formulaire.
   - Coche **is featured** pour que le produit apparaisse dans "Produits mis en avant" sur la page d'accueil.
   - Décoche **in stock** si le produit est en rupture (il s'affichera grisé avec la mention "Rupture de stock").
4. Enregistre. Le produit apparaît immédiatement sur le site.

Tu peux aussi gérer les catégories (**Categories**) depuis le même espace admin.

---

## 3. Modifier les informations de contact

Téléphone, WhatsApp et e-mail : variables `CONTACT_PHONE`, `CONTACT_WHATSAPP`
(chiffres uniquement, avec 253) et `CONTACT_EMAIL`, à changer dans Render ou
dans `meklali_site/settings.py`. Logo : `static/img/logo-mark.jpg`.

---

## 4. Mettre le site en ligne (Render + Neon)

1. **Neon** : créer un projet et copier l'adresse de connexion (`postgresql://...`).
2. **Render** : New → Blueprint → choisir ce dépôt GitHub. Render lit `render.yaml`.
3. Remplir les valeurs demandées :
   - `DATABASE_URL` : l'adresse Neon
   - `DJANGO_SUPERUSER_USERNAME`, `DJANGO_SUPERUSER_EMAIL`, `DJANGO_SUPERUSER_PASSWORD` :
     le compte administrateur, créé au premier déploiement
   - `CONTACT_PHONE`, `CONTACT_WHATSAPP`
4. Lancer le déploiement, puis se connecter sur `/admin/`.

`SECRET_KEY` est générée par Render. Ne jamais mettre de mot de passe ni
l'adresse Neon dans GitHub. Pour un domaine personnel, ajouter la variable
`ALLOWED_HOSTS` (ex : `meklali.com,www.meklali.com`).

Les photos des produits sont réduites et gardées dans la base de données, car le
disque gratuit de Render est effacé à chaque redémarrage.

Tests : `python manage.py test`

---

## Structure du projet

```
meklali_site/
├── manage.py
├── meklali_site/        # configuration Django (settings, urls)
├── shop/                 # l'application boutique
│   ├── models.py         # Category, Product, ProductImage
│   ├── admin.py          # interface d'administration
│   ├── views.py           # accueil, boutique, fiche produit
│   ├── management/commands/seed_categories.py
│   └── templates/shop/
├── templates/            # base.html, includes (logo)
├── static/               # CSS, JS, logo, images
├── build.sh              # installation sur Render
└── render.yaml           # configuration Render
```

---

Besoin d'aide pour la suite (déploiement, ajout du panier, paiement en ligne,
intégration WhatsApp Business, etc.) — n'hésite pas à demander.
