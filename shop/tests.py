from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image

from .models import Category, Product, StoredFile


def photo(size=(3000, 2000)):
    out = BytesIO()
    Image.new("RGB", size, "orange").save(out, "JPEG")
    return SimpleUploadedFile("photo.jpg", out.getvalue(), content_type="image/jpeg")


class ShopTests(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name="Fashion")

    def test_admin_ajoute_un_produit_visible_sur_le_site(self):
        self.client.force_login(get_user_model().objects.create_superuser("chef", "", "x"))
        response = self.client.post("/admin/shop/product/add/", {
            "category": self.category.pk, "name": "Robe", "slug": "robe", "price": "4500",
            "image": photo(), "in_stock": "on", "is_featured": "on",
            "gallery-TOTAL_FORMS": 0, "gallery-INITIAL_FORMS": 0,
        })
        self.assertRedirects(response, "/admin/shop/product/")
        self.client.logout()
        for url in ("/boutique/", "/boutique/produits/", "/boutique/produits/?q=rob", "/boutique/categorie/fashion/", "/boutique/produit/robe/"):
            self.assertContains(self.client.get(url), "Robe")

    def test_photo_reduite_et_servie_depuis_la_base(self):
        product = Product.objects.create(category=self.category, name="Sac", price=100, image=photo())
        response = self.client.get(product.image.url)
        self.assertEqual(response["Content-Type"], "image/webp")
        self.assertEqual(Image.open(BytesIO(response.content)).width, 1400)
        self.assertEqual(StoredFile.objects.count(), 1)

    def test_nom_en_arabe_ne_casse_pas_la_boutique(self):
        Product.objects.create(category=self.category, name="ساعة", price=100, image=photo())
        self.assertEqual(self.client.get("/boutique/produits/").status_code, 200)

    def test_admin_protege(self):
        self.assertEqual(self.client.get("/admin/shop/product/").status_code, 302)
