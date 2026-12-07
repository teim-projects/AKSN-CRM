import logging
import time
from django.core.cache import cache

logger = logging.getLogger(__name__)

PRODUCT_NAME_MAP_KEY = "lookup:product_name_map"
ACTIVE_TERMS_MAP_KEY = "lookup:active_terms_map"
PUBLIC_METRICS_KEY = "metrics:public_summary"
AMC_CYCLE_SYNC_KEY = "amc:cycle_sync_guard"

_REDIS_BACKOFF_SECONDS = 60.0
_redis_backoff_until = 0.0
_local_fallback_cache = {}


def _is_redis_available():
    """Fast circuit-breaker check so repeated requests don't stall when Redis is offline."""
    global _redis_backoff_until
    now = time.monotonic()
    if now < _redis_backoff_until:
        return False

    try:
        client_factory = getattr(cache, "client", None)
        if client_factory and hasattr(client_factory, "get_client"):
            raw_client = client_factory.get_client(write=False)
            raw_client.ping()
        return True
    except Exception as exc:
        _redis_backoff_until = now + _REDIS_BACKOFF_SECONDS
        logger.warning("Redis unavailable (%s); using in-process fallback for %.0fs.", exc, _REDIS_BACKOFF_SECONDS)
        return False


def _local_get(key, default=None):
    entry = _local_fallback_cache.get(key)
    if not entry:
        return default
    value, expires_at = entry
    if expires_at is not None and time.monotonic() > expires_at:
        _local_fallback_cache.pop(key, None)
        return default
    return value


def _local_set(key, value, timeout=300):
    expires_at = (time.monotonic() + timeout) if timeout else None
    _local_fallback_cache[key] = (value, expires_at)


def safe_cache_get(key, default=None):
    """Fetch a value from Redis with circuit-breaker + in-process fallback."""
    if not _is_redis_available():
        return _local_get(key, default)
    try:
        val = cache.get(key)
        return default if val is None else val
    except Exception as exc:
        logger.debug("Cache get failed for %s: %s", key, exc)
        return _local_get(key, default)


def safe_cache_set(key, value, timeout=300):
    """Store a value in Redis with circuit-breaker + in-process fallback."""
    _local_set(key, value, timeout=timeout)
    if not _is_redis_available():
        return False
    try:
        cache.set(key, value, timeout=timeout)
        return True
    except Exception as exc:
        logger.debug("Cache set failed for %s: %s", key, exc)
        return False


def safe_cache_delete(*keys):
    """Delete one or more cache keys gracefully."""
    for key in keys:
        _local_fallback_cache.pop(key, None)
    if not _is_redis_available():
        return
    try:
        for key in keys:
            cache.delete(key)
    except Exception as exc:
        logger.debug("Cache delete failed for %s: %s", keys, exc)


def get_product_name_map():
    """Return {product_id: product_name} cached across requests."""
    cached = safe_cache_get(PRODUCT_NAME_MAP_KEY)
    if cached is not None:
        return cached

    from product_management.models import Product
    prod_map = dict(Product.objects.values_list("id", "name"))
    safe_cache_set(PRODUCT_NAME_MAP_KEY, prod_map, timeout=300)
    return prod_map


def invalidate_product_cache():
    safe_cache_delete(PRODUCT_NAME_MAP_KEY)


def get_active_terms_maps():
    """Return cached (by_id, by_name) dictionaries of active terms and categories."""
    cached = safe_cache_get(ACTIVE_TERMS_MAP_KEY)
    if cached is not None:
        return cached

    from quotation.models import TermsConditions
    rows = (
        TermsConditions.objects
        .filter(is_active=True, category__is_active=True)
        .select_related("category")
        .values("id", "category_id", "category__name", "name", "description")
    )
    by_id = {}
    by_name = {}
    for row in rows:
        item = {
            "id": row["id"],
            "category_id": row["category_id"],
            "category__name": row["category__name"] or "",
            "category_name": row["category__name"] or "",
            "name": row["name"],
            "description": row["description"] or "",
        }
        by_id[row["id"]] = item
        if row["name"]:
            by_name[row["name"].strip().lower()] = item

    result = (by_id, by_name)
    safe_cache_set(ACTIVE_TERMS_MAP_KEY, result, timeout=300)
    return result


def invalidate_terms_cache():
    safe_cache_delete(ACTIVE_TERMS_MAP_KEY)
