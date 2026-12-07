from .base import *
import os

DEBUG = False

ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv("ALLOWED_HOSTS", "aksn-crm.tallyahilyanagar.com,localhost,127.0.0.1").split(",")
    if h.strip()
]

CORS_ALLOW_ALL_ORIGINS = os.getenv("CORS_ALLOW_ALL_ORIGINS", "False").lower() == "true"

_cors_origins = os.getenv(
    "CORS_ALLOWED_ORIGINS",
    "https://aksn-crm.tallyahilyanagar.com",
)
CORS_ALLOWED_ORIGINS = [o.strip() for o in _cors_origins.split(",") if o.strip()]

_csrf_origins = os.getenv(
    "CSRF_TRUSTED_ORIGINS",
    "https://aksn-crm.tallyahilyanagar.com",
)
CSRF_TRUSTED_ORIGINS = [o.strip() for o in _csrf_origins.split(",") if o.strip()]

DATABASES["default"]["CONN_MAX_AGE"] = int(os.getenv("CONN_MAX_AGE", "60"))
DATABASES["default"]["CONN_HEALTH_CHECKS"] = True
