from django.core.management.base import BaseCommand
from shop.models import Category


class Command(BaseCommand):
    help = "Crée les 5 catégories de base de Meklali Business Group (Shopping, Fashion, Electronics, Gifts, Home & More)."

    def handle(self, *args, **options):
        data = [
            ("Shopping", "shopping", "Une large gamme de produits pour chaque besoin", 1),
            ("Fashion", "fashion", "Tendance et confortable pour tous", 2),
            ("Electronics", "electronics", "Électronique récente et fiable", 3),
            ("Gifts", "gifts", "Le cadeau parfait pour chaque occasion", 4),
            ("Home & More", "home", "Tout pour votre maison et plus encore", 5),
        ]
        for name, icon, desc, order in data:
            obj, created = Category.objects.get_or_create(
                name=name,
                defaults={"icon": icon, "description": desc, "order": order},
            )
            status = "créée" if created else "déjà présente"
            self.stdout.write(self.style.SUCCESS(f"Catégorie '{name}' {status}."))
