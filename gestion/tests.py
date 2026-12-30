import io
import json

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client as Browser
from django.test import TestCase
from openpyxl import Workbook

from .models import Client, Role, Transaction

User = get_user_model()
COLUMNS = json.dumps([{"key": "txnNo", "label": "Sales Number"}, {"key": "date", "label": "Date"},
                      {"key": "client", "label": "Client"}, {"key": "quantity", "label": "Quantity"},
                      {"key": "sellingPrice", "label": "Unit Price"}, {"key": "totalSales", "label": "Total Sales"}])


class GestionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.boss = User.objects.create_superuser("chef", "", "Mot-de-passe-1")
        self.client.force_login(self.boss)

    def send(self, path, data=None, status=200, browser=None):
        response = (browser or self.client).post(f"/api/{path}", json.dumps(data or {}), content_type="application/json")
        self.assertEqual(response.status_code, status, response.content)
        return response.json()

    def as_role(self, role):
        user = User.objects.create_user(role, password="Mot-de-passe-2")
        Role.objects.create(user=user, role=role)
        browser = Browser()
        browser.force_login(user)
        return browser

    def upload(self, rows, status=200, name="ventes.xlsx"):
        book = Workbook()
        for row in rows:
            book.active.append(row)
        out = io.BytesIO()
        book.save(out)
        response = self.client.post("/api/transactions/import/", {
            "file": SimpleUploadedFile(name, out.getvalue()), "columns": COLUMNS, "type": "Sale"})
        self.assertEqual(response.status_code, status, response.content)
        return response.json()

    def test_sans_connexion_aucune_donnee(self):
        browser = Browser()
        self.assertEqual(browser.get("/api/data/").status_code, 401)
        self.send("transactions/", status=401, browser=browser)

    def test_connexion_refusee_puis_bloquee(self):
        browser = Browser()
        for _ in range(10):
            self.send("login/", {"username": "chef", "password": "x"}, 400, browser)
        self.send("login/", {"username": "chef", "password": "Mot-de-passe-1"}, 429, browser)

    def test_csrf_obligatoire(self):
        browser = Browser(enforce_csrf_checks=True)
        browser.force_login(self.boss)
        self.assertEqual(browser.post("/api/transactions/", "{}", content_type="application/json").status_code, 403)

    def test_ajouter_modifier_supprimer(self):
        row = self.send("transactions/", {"type": "Sale"})["row"]
        self.send(f"transactions/{row['id']}/", {"quantity": "12.5"})
        saved = self.client.get("/api/data/").json()["transactions"][0]
        self.assertEqual(saved["quantity"], 12.5)
        self.send(f"transactions/{row['id']}/", {"quantity": -1}, 400)
        self.send("transactions/delete/", {"ids": [row["id"]]})
        self.assertEqual(Transaction.objects.count(), 0)

    def test_numeros_uniques(self):
        numbers = {self.send("transactions/", {"type": t})["row"]["txnNo"][2:] for t in ("Sale", "Purchase", "Sale")}
        self.assertEqual(len(numbers), 3)

    def test_roles(self):
        staff, manager = self.as_role("Staff"), self.as_role("Manager")
        self.assertEqual(staff.get("/api/data/").json()["users"], [])
        self.send("transactions/", status=403, browser=staff)
        self.send("transactions/", browser=manager)
        for path in ("users/", "clear/", "settings/", f"users/{self.boss.pk}/"):
            self.send(path, status=403, browser=manager)

    def test_un_admin_ne_prend_pas_le_compte_principal(self):
        admin = self.as_role("Admin")
        self.send(f"users/{self.boss.pk}/password/", {"password": "Nouveau-mdp-99"}, 403, admin)
        self.send("users/delete/", {"ids": [self.boss.pk]}, 403, admin)

    def test_compte_suspendu(self):
        staff = self.as_role("Staff")
        self.send(f"users/{User.objects.get(username='Staff').pk}/", {"status": "Suspended"})
        self.assertEqual(staff.get("/api/data/").status_code, 401)

    def test_creer_un_compte(self):
        data = {"name": "Awa", "username": "awa", "role": "Accountant", "password": "123"}
        self.send("users/", data, 400)
        self.send("users/", {**data, "password": "Soleil-Balbala-7"})
        self.send("login/", {"username": "awa", "password": "Soleil-Balbala-7"}, browser=Browser())

    def test_import_ajoute_et_met_a_jour(self):
        header = ["Sales Number", "Date", "Client", "Quantity", "Unit Price", "Total Sales"]
        self.assertEqual(self.upload([header, ["V-1", "03/02/2026", "Ali", 10, 5.5, 999], ["", "2026-02-04", "Awa", "1 200,5", 2, 0]]),
                         {"created": 2, "updated": 0})
        first = Transaction.objects.get(txn_no="V-1")
        self.assertEqual((str(first.date), first.quantity), ("2026-02-03", 10))
        self.assertEqual(float(Transaction.objects.get(client="Awa").quantity), 1200.5)
        self.assertEqual(self.upload([header, ["V-1", "2026-02-03", "Ali", 20, 5.5, 0]]), {"created": 0, "updated": 1})

    def test_import_en_erreur_n_enregistre_rien(self):
        header = ["Sales Number", "Quantity"]
        error = self.upload([header, ["V-1", 1], ["V-2", "abc"]], 400)["error"]
        self.assertIn("Row 3", error)
        self.assertEqual(Transaction.objects.count(), 0)

    def test_renommer_un_client(self):
        client = Client.objects.create(name="Ali")
        Transaction.objects.create(txn_no="V-1", client="Ali")
        self.send(f"clients/{client.pk}/", {"name": "Ali SARL"})
        self.assertEqual(Transaction.objects.get().client, "Ali SARL")

    def test_demo_seulement_si_vide_puis_effacer(self):
        self.send("demo/")
        self.assertEqual(Transaction.objects.count(), 22)
        self.send("demo/", status=400)
        self.send("clear/", {"confirm": "oui"}, 400)
        self.send("clear/", {"confirm": "DELETE"})
        self.assertEqual(Transaction.objects.count(), 0)
