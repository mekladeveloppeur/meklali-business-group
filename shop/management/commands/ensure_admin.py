import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Crée le compte administrateur depuis les variables DJANGO_SUPERUSER_*, s'il n'existe pas."

    def handle(self, *args, **options):
        username = os.environ.get("DJANGO_SUPERUSER_USERNAME")
        password = os.environ.get("DJANGO_SUPERUSER_PASSWORD")
        if not username or not password:
            self.stdout.write("DJANGO_SUPERUSER_* non défini : aucun compte créé.")
            return
        User = get_user_model()
        if User.objects.filter(username=username).exists():
            self.stdout.write("Le compte administrateur existe déjà.")
            return
        User.objects.create_superuser(username, os.environ.get("DJANGO_SUPERUSER_EMAIL", ""), password)
        self.stdout.write(self.style.SUCCESS("Compte administrateur créé."))
