from django.http import HttpResponse
from django.shortcuts import render, get_object_or_404
from django.core.paginator import Paginator
from .models import Category, Product, StoredFile


def home(request):
    categories = Category.objects.all()
    featured = Product.objects.filter(is_featured=True)[:8]
    latest = Product.objects.all()[:8]
    default_categories = [
        ("shopping", "Shopping"),
        ("fashion", "Fashion"),
        ("electronics", "Electronics"),
        ("gifts", "Gifts"),
        ("home", "Home & More"),
    ]
    return render(request, "shop/home.html", {
        "categories": categories,
        "featured": featured,
        "latest": latest,
        "default_categories": default_categories,
    })


def product_list(request, slug=None):
    categories = Category.objects.all()
    category = None
    products = Product.objects.all()

    if slug:
        category = get_object_or_404(Category, slug=slug)
        products = products.filter(category=category)

    query = request.GET.get("q")
    if query:
        products = products.filter(name__icontains=query)

    paginator = Paginator(products, 12)
    page_obj = paginator.get_page(request.GET.get("page"))

    return render(request, "shop/product_list.html", {
        "categories": categories,
        "category": category,
        "page_obj": page_obj,
        "query": query or "",
    })


def product_detail(request, slug):
    product = get_object_or_404(Product, slug=slug)
    related = Product.objects.filter(category=product.category).exclude(pk=product.pk)[:4]
    return render(request, "shop/product_detail.html", {
        "product": product,
        "related": related,
    })


def media_file(request, name):
    stored = get_object_or_404(StoredFile, name=name)
    response = HttpResponse(bytes(stored.content), content_type=stored.content_type)
    # Chaque photo a un nom unique : le navigateur peut la garder en cache.
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    return response
