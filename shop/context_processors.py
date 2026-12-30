from django.conf import settings

from .models import Category


def nav_categories(request):
    return {"nav_categories": Category.objects.all()}


def contact(request):
    return {
        "contact_phone": settings.CONTACT_PHONE,
        "contact_whatsapp": settings.CONTACT_WHATSAPP,
        "contact_email": settings.CONTACT_EMAIL,
    }
