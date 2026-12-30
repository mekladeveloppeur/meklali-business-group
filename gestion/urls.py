from django.urls import path

from . import views

app_name = "gestion"

urlpatterns = [
    path("", views.app, name="app"),
    path("api/session/", views.session),
    path("api/login/", views.sign_in),
    path("api/logout/", views.sign_out),
    path("api/data/", views.data),
    path("api/settings/", views.settings_update),
    path("api/demo/", views.demo),
    path("api/clear/", views.clear),
    path("api/users/", views.user_create),
    path("api/users/delete/", views.user_delete),
    path("api/users/<int:pk>/", views.user_update),
    path("api/users/<int:pk>/password/", views.user_password),
    path("api/<slug:name>/", views.create),
    path("api/<slug:name>/delete/", views.delete),
    path("api/<slug:name>/import/", views.import_file),
    path("api/<slug:name>/<int:pk>/", views.update),
]
