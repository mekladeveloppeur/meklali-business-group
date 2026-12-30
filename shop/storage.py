"""Stockage des photos dans la base de données, après réduction en WebP."""
import posixpath
import uuid
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.urls import reverse
from PIL import Image, ImageOps

MAX_SIDE = 1400


class DatabaseStorage(Storage):
    def _save(self, name, content):
        from .models import StoredFile

        folder = posixpath.dirname(name.replace("\\", "/"))
        content.seek(0)
        with Image.open(content) as source:
            image = ImageOps.exif_transpose(source)
            has_alpha = image.has_transparency_data
            image = image.convert("RGBA" if has_alpha else "RGB")
            image.thumbnail((MAX_SIDE, MAX_SIDE))
            out = BytesIO()
            image.save(out, "WEBP", quality=82)
        name = posixpath.join(folder, f"{uuid.uuid4().hex}.webp")
        StoredFile.objects.create(name=name, content=out.getvalue(), content_type="image/webp")
        return name

    def _open(self, name, mode="rb"):
        from .models import StoredFile

        try:
            return ContentFile(bytes(StoredFile.objects.get(name=name).content), name=name)
        except StoredFile.DoesNotExist as exc:
            raise FileNotFoundError(name) from exc

    def exists(self, name):
        from .models import StoredFile

        return StoredFile.objects.filter(name=name).exists()

    def delete(self, name):
        from .models import StoredFile

        StoredFile.objects.filter(name=name).delete()

    def size(self, name):
        return self._open(name).size

    def url(self, name):
        return reverse("media_file", kwargs={"name": name})
