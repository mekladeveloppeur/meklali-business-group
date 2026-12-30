from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


def amount():
    return models.DecimalField(max_digits=16, decimal_places=4, default=0, validators=[MinValueValidator(0)])


def text(length=200):
    return models.CharField(max_length=length, blank=True, default="")


class Transaction(models.Model):
    TYPES = [("Sale", "Sale"), ("Purchase", "Purchase")]

    date = models.DateField(default=timezone.localdate)
    txn_no = models.CharField(max_length=40, unique=True)
    type = models.CharField(max_length=10, choices=TYPES, default="Sale")
    client = text()
    supplier = text()
    product = text()
    unit = text(40)
    quantity = amount()
    unit_cost = amount()
    freight = amount()
    taxes = amount()
    other_costs = amount()
    selling_price = amount()
    discount = amount()
    amount_paid = amount()

    class Meta:
        ordering = ["date", "id"]


class StockProduct(models.Model):
    name = models.CharField(max_length=200)
    code = text(60)
    category = text(100)
    quantity = amount()
    unit = text(40)
    purchase_price = amount()
    selling_price = amount()
    min_stock = amount()

    class Meta:
        ordering = ["id"]


class Client(models.Model):
    name = models.CharField(max_length=200)
    company = text()
    phone = text(60)
    email = text()
    address = text(300)

    class Meta:
        ordering = ["id"]


class Supplier(models.Model):
    name = models.CharField(max_length=200)
    company = text()
    contact = text()
    phone = text(60)
    email = text()
    products = text(300)

    class Meta:
        ordering = ["id"]


class Role(models.Model):
    ROLES = [(r, r) for r in ("Admin", "Manager", "Accountant", "Staff")]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="gestion_role")
    role = models.CharField(max_length=12, choices=ROLES, default="Staff")


class Company(models.Model):
    """Une seule ligne : les réglages de l'entreprise."""
    CURRENCIES = [(c, c) for c in ("USD", "DJF", "ETB", "EUR")]

    name = models.CharField(max_length=200, default="MEKLALI BUSINESS GROUP")
    currency = models.CharField(max_length=3, choices=CURRENCIES, default="USD")
    phone = text(60)
    email = text()
    address = text(300)


class Activity(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    message = models.CharField(max_length=500)

    class Meta:
        ordering = ["-id"]
