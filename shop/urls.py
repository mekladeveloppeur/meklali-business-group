from django.urls import path
from . import views

app_name = "shop"

urlpatterns = [
    path("", views.home, name="home"),
    path("produits/", views.product_list, name="product_list"),
    path("categorie/<slug:slug>/", views.product_list, name="category_list"),
    path("produit/<slug:slug>/", views.product_detail, name="product_detail"),
]
