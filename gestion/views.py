import csv
import datetime
import io
import json
import re
from functools import wraps

from django.contrib.auth import authenticate, get_user_model, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.http import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.debug import sensitive_variables
from django.views.decorators.http import require_GET, require_POST
from openpyxl import load_workbook

from .demo import load_demo
from .models import Activity, Client, Company, Role, StockProduct, Supplier, Transaction

User = get_user_model()

MAX_IMPORT_BYTES = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 5000
MAX_LOGIN_FAILURES = 10
LOGIN_BLOCK_SECONDS = 300

# nom dans l'adresse -> (modèle, colonne qui identifie une ligne à l'import)
RESOURCES = {
    "transactions": (Transaction, "txnNo"),
    "products": (StockProduct, "code"),
    "clients": (Client, "name"),
    "suppliers": (Supplier, "name"),
}


# --- Outils ------------------------------------------------------------------
class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


def camel(name):
    head, *rest = name.split("_")
    return head + "".join(p.title() for p in rest)


def fields_of(model):
    return {camel(f.name): f for f in model._meta.fields if not f.primary_key}


def to_dict(obj):
    row = {"id": obj.pk}
    for key, field in fields_of(type(obj)).items():
        value = getattr(obj, field.name)
        if isinstance(field, models.DecimalField):
            value = float(value)
        elif isinstance(value, datetime.date):
            value = value.isoformat()
        row[key] = value
    return row


def clean_value(field, value):
    if isinstance(field, models.DecimalField):
        if value in ("", None):
            return 0
        if isinstance(value, str):
            value = re.sub(r"[\s\u00a0\u202f$€]", "", value)
            if "," in value and "." in value:
                value = value.replace(",", "")
            value = value.replace(",", ".")
        if isinstance(value, float):
            value = round(value, 4)
        return str(value)
    if isinstance(field, models.DateField):
        if isinstance(value, datetime.datetime):
            return value.date()
        if isinstance(value, str):
            match = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", value.strip())  # jj/mm/aaaa
            if match:
                day, month, year = match.groups()
                return f"{year}-{month:0>2}-{day:0>2}"
        return value
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return "" if value is None else str(value).strip()


def apply(obj, data):
    available = fields_of(type(obj))
    for key, value in data.items():
        if key in available:
            setattr(obj, available[key].name, clean_value(available[key], value))
    try:
        obj.full_clean()
    except ValidationError as exc:
        details = "; ".join(f"{camel(k)}: {' '.join(v)}" for k, v in exc.message_dict.items())
        raise ApiError(details) from exc
    obj.save()
    return obj


def next_number(kind):
    prefix = f"{'PO' if kind == 'Purchase' else 'SO'}-{timezone.localdate().year}"
    year = prefix[3:]
    numbers = Transaction.objects.filter(txn_no__regex=rf"^(SO|PO)-{year}[0-9]+$").values_list("txn_no", flat=True)
    last = max((int(n[7:]) for n in numbers), default=0)
    return f"{prefix}{last + 1:03d}"


def create_row(model, data):
    data = {k: v for k, v in data.items() if v not in ("", None)}
    if model is Transaction:
        data.setdefault("type", "Sale")
        data.setdefault("txnNo", next_number(data["type"]))
    else:
        data.setdefault("name", {"StockProduct": "New Product", "Client": "New Client", "Supplier": "New Supplier"}[model.__name__])
    return apply(model(), data)


def role_of(user):
    if user.is_superuser:
        return "Admin"
    role = Role.objects.filter(user=user).first()
    return role.role if role else "Staff"


def user_dict(user):
    return {
        "id": user.pk, "name": user.get_full_name() or user.username, "username": user.username,
        "email": user.email, "role": role_of(user), "status": "Active" if user.is_active else "Suspended",
    }


def company():
    return Company.objects.get_or_create(pk=1)[0]


def log(request, message):
    Activity.objects.create(message=f"{request.user.username} — {message}"[:500])


def body(request):
    try:
        data = json.loads(request.body or "{}")
    except ValueError as exc:
        raise ApiError("Invalid request.") from exc
    if not isinstance(data, dict):
        raise ApiError("Invalid request.")
    return data


def api(*roles):
    """Vérifie la connexion et le rôle, puis renvoie les erreurs en JSON."""
    def decorator(view):
        @wraps(view)
        def wrapper(request, *args, **kwargs):
            if not request.user.is_authenticated:
                return JsonResponse({"error": "Please sign in."}, status=401)
            if roles and role_of(request.user) not in roles:
                return JsonResponse({"error": "Your role does not allow this action."}, status=403)
            try:
                with transaction.atomic():
                    return JsonResponse(view(request, *args, **kwargs) or {"ok": True})
            except ApiError as exc:
                return JsonResponse({"error": exc.message}, status=exc.status)
        return wrapper
    return decorator


EDITORS = ("Admin", "Manager", "Accountant")


def resource(name):
    if name not in RESOURCES:
        raise ApiError("Unknown table.", 404)
    return RESOURCES[name]


def find(model, pk):
    obj = model.objects.filter(pk=pk).first()
    if obj is None:
        raise ApiError("This row no longer exists. Reload the page.", 404)
    return obj


# --- Page et connexion --------------------------------------------------------
@ensure_csrf_cookie
def app(request):
    return render(request, "gestion/index.html")


@require_GET
def session(request):
    return JsonResponse({"user": user_dict(request.user) if request.user.is_authenticated else None})


@require_POST
@sensitive_variables("data", "password")
def sign_in(request):
    try:
        data = body(request)
    except ApiError as exc:
        return JsonResponse({"error": exc.message}, status=400)
    username, password = str(data.get("username", "")).strip(), str(data.get("password", ""))
    key = "login-failures:" + username.lower().encode().hex()[:200]
    if cache.get(key, 0) >= MAX_LOGIN_FAILURES:
        return JsonResponse({"error": "Too many attempts. Try again in 5 minutes."}, status=429)
    user = authenticate(request, username=username, password=password)
    if user is None:
        cache.set(key, cache.get(key, 0) + 1, LOGIN_BLOCK_SECONDS)
        return JsonResponse({"error": "Wrong username or password."}, status=400)
    cache.delete(key)
    login(request, user)
    log(request, "signed in.")
    return JsonResponse({"user": user_dict(user)})


@require_POST
def sign_out(request):
    logout(request)
    return JsonResponse({"ok": True})


# --- Données -------------------------------------------------------------------
@require_GET
@api()
def data(request):
    result = {name: [to_dict(o) for o in model.objects.all()] for name, (model, _) in RESOURCES.items()}
    can_see_users = role_of(request.user) in ("Admin", "Manager")
    result["users"] = [user_dict(u) for u in User.objects.order_by("id")] if can_see_users else []
    result["company"] = to_dict(company())
    result["activities"] = [
        {"id": a.pk, "at": a.created_at.isoformat(), "message": a.message} for a in Activity.objects.all()[:30]
    ]
    result["user"] = user_dict(request.user)
    return result


@require_POST
@api(*EDITORS)
def create(request, name):
    model, _ = resource(name)
    obj = create_row(model, body(request))
    log(request, f"added {getattr(obj, 'txn_no', None) or obj.name} ({name}).")
    return {"row": to_dict(obj)}


@require_POST
@api(*EDITORS)
def update(request, name, pk):
    model, _ = resource(name)
    obj = find(model, pk)
    changes = body(request)
    before = to_dict(obj)
    apply(obj, changes)
    obj.refresh_from_db()
    after = to_dict(obj)
    # Les transactions citent le client ou le fournisseur par son nom.
    if model in (Client, Supplier) and before["name"] != after["name"]:
        column = "client" if model is Client else "supplier"
        if not model.objects.filter(name=before["name"]).exists():
            Transaction.objects.filter(**{column: before["name"]}).update(**{column: after["name"]})
    label = before.get("txnNo") or before.get("name")
    diff = ", ".join(f"{k}: {before[k]} → {after[k]}" for k in after if before[k] != after[k])
    if diff:
        log(request, f"edited {label} — {diff}")
    return {"row": after}


@require_POST
@api(*EDITORS)
def delete(request, name):
    model, _ = resource(name)
    ids = body(request).get("ids")
    if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
        raise ApiError("Invalid request.")
    rows = model.objects.filter(pk__in=ids)
    labels = ", ".join(getattr(r, "txn_no", None) or r.name for r in rows)
    count = rows.count()
    rows.delete()
    log(request, f"deleted {count} row(s) from {name}: {labels}")


# --- Import Excel ----------------------------------------------------------------
def read_table(upload):
    if upload.size > MAX_IMPORT_BYTES:
        raise ApiError("File too large (5 MB maximum).")
    if upload.name.lower().endswith(".csv"):
        raw = upload.read()
        try:
            content = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            content = raw.decode("cp1252", errors="replace")
        first = content.split("\n", 1)[0]
        return list(csv.reader(io.StringIO(content), delimiter=";" if first.count(";") > first.count(",") else ","))
    if not upload.name.lower().endswith(".xlsx"):
        raise ApiError("Use an .xlsx or .csv file.")
    try:
        sheet = load_workbook(upload, read_only=True, data_only=True).worksheets[0]
        rows = []
        for row in sheet.iter_rows(values_only=True):
            rows.append(row)
            if len(rows) > MAX_IMPORT_ROWS + 1:
                break
        return rows
    except Exception as exc:  # fichier abîmé ou faux .xlsx
        raise ApiError("This Excel file could not be read.") from exc


def normal(label):
    return re.sub(r"[^a-z0-9]", "", str(label or "").lower())


@require_POST
@api(*EDITORS)
def import_file(request, name):
    model, key_name = resource(name)
    upload = request.FILES.get("file")
    if upload is None:
        raise ApiError("No file received.")
    try:
        columns = {normal(c["label"]): c["key"] for c in json.loads(request.POST.get("columns", "[]"))}
    except (ValueError, TypeError, KeyError) as exc:
        raise ApiError("Invalid request.") from exc
    rows = read_table(upload)
    if len(rows) > MAX_IMPORT_ROWS + 1:
        raise ApiError(f"Too many rows ({MAX_IMPORT_ROWS} maximum).")
    header = [columns.get(normal(h)) for h in (rows[0] if rows else [])]
    allowed = fields_of(model)
    if not any(h in allowed for h in header):
        raise ApiError("No column matches. The first row must hold the column names, as in the Excel export.")

    kind = request.POST.get("type")
    created = updated = 0
    for number, values in enumerate(rows[1:], start=2):
        item = {k: v for k, v in zip(header, values) if k in allowed}
        if all(v in ("", None) for v in item.values()):
            continue
        if model is Transaction and kind in ("Sale", "Purchase"):
            item["type"] = kind
        key = clean_value(allowed[key_name], item.get(key_name))
        found = model.objects.filter(**{allowed[key_name].name: key}).first() if key else None
        try:
            if found:
                if model is Transaction and kind and found.type != kind:
                    raise ApiError(f"{key} already exists as a {found.type}.")
                apply(found, item)
                updated += 1
            else:
                create_row(model, item)
                created += 1
        except ApiError as exc:
            raise ApiError(f"Row {number}: {exc.message} Nothing was imported.") from exc
    log(request, f"imported {upload.name} into {name}: {created} added, {updated} updated.")
    return {"created": created, "updated": updated}


# --- Utilisateurs et réglages -------------------------------------------------------
def check_password(password, user):
    try:
        validate_password(password, user)
    except ValidationError as exc:
        raise ApiError(" ".join(exc.messages)) from exc


def editable_user(request, pk):
    user = find(User, pk)
    if user.is_superuser and not request.user.is_superuser:
        raise ApiError("Only the main administrator can change this account.", 403)
    return user


@require_POST
@api("Admin")
@sensitive_variables("data", "password")
def user_create(request):
    data = body(request)
    role, password = data.get("role", "Staff"), str(data.get("password", ""))
    if role not in dict(Role.ROLES):
        raise ApiError("Unknown role.")
    user = User(username=str(data.get("username", "")).strip(), first_name=str(data.get("name", "")).strip(),
                email=str(data.get("email", "")).strip())
    check_password(password, user)
    user.set_password(password)
    try:
        user.full_clean()
    except ValidationError as exc:
        raise ApiError(" ".join(exc.messages)) from exc
    user.save()
    Role.objects.create(user=user, role=role)
    log(request, f"created the account {user.username} ({role}).")
    return {"row": user_dict(user)}


@require_POST
@api("Admin")
def user_update(request, pk):
    user, data = editable_user(request, pk), body(request)
    if ("role" in data or "status" in data) and (user == request.user or user.is_superuser):
        raise ApiError("The role and status of this account cannot be changed here.")
    if "role" in data:
        if data["role"] not in dict(Role.ROLES):
            raise ApiError("Unknown role.")
        Role.objects.update_or_create(user=user, defaults={"role": data["role"]})
    if "status" in data:
        user.is_active = data["status"] == "Active"
    if "name" in data:
        user.first_name, user.last_name = str(data["name"]).strip(), ""
    for field in ("email", "username"):
        if field in data:
            setattr(user, field, str(data[field]).strip())
    try:
        user.full_clean()
    except ValidationError as exc:
        raise ApiError(" ".join(exc.messages)) from exc
    user.save()
    log(request, f"edited the account {user.username}: {', '.join(k for k in data)}.")
    return {"row": user_dict(find(User, pk))}


@require_POST
@api("Admin")
def user_delete(request):
    ids = body(request).get("ids")
    if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
        raise ApiError("Invalid request.")
    users = [editable_user(request, i) for i in ids]
    if any(u == request.user or u.is_superuser for u in users):
        raise ApiError("You cannot delete your own account or the main administrator.")
    for user in users:
        log(request, f"deleted the account {user.username}.")
        user.delete()


@require_POST
@api()
@sensitive_variables("data", "password")
def user_password(request, pk):
    data = body(request)
    password = str(data.get("password", ""))
    if pk == request.user.pk:
        user = request.user
        if not user.check_password(str(data.get("current", ""))):
            raise ApiError("Your current password is wrong.")
    elif role_of(request.user) == "Admin":
        user = editable_user(request, pk)
    else:
        raise ApiError("Your role does not allow this action.", 403)
    check_password(password, user)
    user.set_password(password)
    user.save()
    if user == request.user:
        update_session_auth_hash(request, user)
    log(request, f"changed the password of {user.username}.")


@require_POST
@api("Admin")
def settings_update(request):
    obj = apply(company(), body(request))
    log(request, "updated the company settings.")
    return {"company": to_dict(obj)}


@require_POST
@api("Admin")
def demo(request):
    if any(model.objects.exists() for model, _ in RESOURCES.values()):
        raise ApiError("Demo data can only be loaded into an empty system.")
    load_demo()
    log(request, "loaded the demo data.")


@require_POST
@api("Admin")
def clear(request):
    if body(request).get("confirm") != "DELETE":
        raise ApiError("Type DELETE to confirm.")
    for model, _ in RESOURCES.values():
        model.objects.all().delete()
    log(request, "deleted all transactions, products, clients and suppliers.")
