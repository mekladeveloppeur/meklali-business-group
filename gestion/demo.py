"""Données fictives, chargées seulement à la demande depuis Settings."""
import json
from decimal import Decimal
from pathlib import Path

from .models import Client, StockProduct, Supplier, Transaction


def load_demo():
    data = json.loads(Path(__file__).with_name("demo_data.json").read_text("utf-8"), parse_float=Decimal)
    for key, model in (("transactions", Transaction), ("products", StockProduct), ("clients", Client), ("suppliers", Supplier)):
        model.objects.bulk_create([model(**row) for row in data[key]])
