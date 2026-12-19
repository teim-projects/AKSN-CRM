import logging
from django.db.models.signals import pre_save, post_save, post_delete
from django.dispatch import receiver
from django.apps import apps
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
import json

from .middleware import get_current_request
from .utils import get_client_ip, get_ip_geolocation, parse_user_agent
from .models import AuditLog

logger = logging.getLogger(__name__)

# List of app labels to track automatically
AUDITED_APP_LABELS = {
    'lead_management',
    'quotation',
    'product_management',
    'amc',
    'api',
    'tally',
    'chatbot',
    'AI_feedback',
}

# Exclude sensitive fields from diff/snapshot
SENSITIVE_FIELDS = {
    'password',
    'token',
    'secret',
    'access_token',
    'refresh_token',
}


def serialize_val(val):
    if val is None:
        return None
    try:
        # Convert date, datetime, Decimal, UUID to clean JSON-safe primitives
        return json.loads(json.dumps(val, cls=DjangoJSONEncoder))
    except (TypeError, ValueError):
        return str(val)


def safe_json_payload(data):
    if not data:
        return {}
    try:
        return json.loads(json.dumps(data, cls=DjangoJSONEncoder))
    except Exception:
        return {"raw": str(data)}


def get_model_snapshot(instance):
    snapshot = {}
    for f in instance._meta.concrete_fields:
        if f.name in SENSITIVE_FIELDS:
            continue
        try:
            val = getattr(instance, f.name, None)
            snapshot[f.name] = serialize_val(val)
        except Exception:
            pass
    return snapshot


def get_request_metadata(request):
    if not request:
        return {
            'user': None,
            'user_email': 'System / Background Job',
            'user_role': 'System',
            'ip_address': '127.0.0.1',
            'location_city': 'Localhost',
            'location_region': 'Internal',
            'location_country': 'Local Server',
            'location_country_code': 'LOC',
            'isp': 'System Internal',
            'device_type': 'Background Service',
            'os': 'Server OS',
            'browser': 'Internal Engine',
            'user_agent': '',
            'request_method': 'CLI/TASK',
            'request_path': '',
            'source': 'SYSTEM'
        }

    user = getattr(request, 'user', None)
    user_email = None
    user_role = None

    if user and user.is_authenticated:
        user_email = getattr(user, 'email', None) or getattr(user, 'username', None)
        role_obj = getattr(user, 'role', None)
        user_role = getattr(role_obj, 'name', None) if role_obj else ('Superuser' if user.is_superuser else 'Staff')
    else:
        user = None
        user_email = 'Anonymous User'
        user_role = 'Guest'

    ip = get_client_ip(request)
    geo = get_ip_geolocation(ip)
    ua = parse_user_agent(request.META.get('HTTP_USER_AGENT', ''))

    return {
        'user': user,
        'user_email': user_email,
        'user_role': user_role,
        'ip_address': ip,
        'location_city': geo.get('city'),
        'location_region': geo.get('region'),
        'location_country': geo.get('country'),
        'location_country_code': geo.get('country_code'),
        'isp': geo.get('isp'),
        'device_type': ua.get('device_type'),
        'os': ua.get('os'),
        'browser': ua.get('browser'),
        'user_agent': ua.get('user_agent'),
        'request_method': request.method,
        'request_path': request.path,
        'source': 'WEB_APP'
    }


def handle_pre_save(sender, instance, **kwargs):
    if sender._meta.app_label not in AUDITED_APP_LABELS or sender == AuditLog:
        return

    if instance.pk:
        try:
            old_inst = sender.objects.filter(pk=instance.pk).first()
            if old_inst:
                instance._audit_old_snapshot = get_model_snapshot(old_inst)
        except Exception as e:
            logger.debug("Failed to capture pre_save snapshot: %s", e)


def handle_post_save(sender, instance, created, **kwargs):
    if sender._meta.app_label not in AUDITED_APP_LABELS or sender == AuditLog:
        return

    try:
        request = get_current_request()
        meta = get_request_metadata(request)

        model_name = sender.__name__
        obj_id = str(instance.pk)
        obj_repr = str(instance)[:200]

        if created:
            snapshot = safe_json_payload(get_model_snapshot(instance))
            summary = f"Created new {model_name} #{obj_id} ('{obj_repr}')"
            with transaction.atomic(savepoint=True):
                AuditLog.objects.create(
                    action='CREATE',
                    source=meta['source'],
                    threat_level='INFO',
                    model_name=model_name,
                    object_id=obj_id,
                    object_repr=obj_repr,
                    summary=summary,
                    changes={'new_record': snapshot},
                    user=meta['user'],
                    user_email=meta['user_email'],
                    user_role=meta['user_role'],
                    ip_address=meta['ip_address'],
                    location_city=meta['location_city'],
                    location_region=meta['location_region'],
                    location_country=meta['location_country'],
                    location_country_code=meta['location_country_code'],
                    isp=meta['isp'],
                    device_type=meta['device_type'],
                    os=meta['os'],
                    browser=meta['browser'],
                    user_agent=meta['user_agent'],
                    request_method=meta['request_method'],
                    request_path=meta['request_path'],
                )
        else:
            old_snapshot = getattr(instance, '_audit_old_snapshot', {})
            new_snapshot = get_model_snapshot(instance)

            diff = {}
            for k, new_v in new_snapshot.items():
                old_v = old_snapshot.get(k)
                if old_v != new_v:
                    diff[k] = {'old': old_v, 'new': new_v}

            if diff:
                changed_keys = ", ".join(list(diff.keys())[:5])
                summary = f"Updated {model_name} #{obj_id} ('{obj_repr}') - changed: {changed_keys}"
                with transaction.atomic(savepoint=True):
                    AuditLog.objects.create(
                        action='UPDATE',
                        source=meta['source'],
                        threat_level='INFO',
                        model_name=model_name,
                        object_id=obj_id,
                        object_repr=obj_repr,
                        summary=summary,
                        changes={'diff': safe_json_payload(diff)},
                        user=meta['user'],
                        user_email=meta['user_email'],
                        user_role=meta['user_role'],
                        ip_address=meta['ip_address'],
                        location_city=meta['location_city'],
                        location_region=meta['location_region'],
                        location_country=meta['location_country'],
                        location_country_code=meta['location_country_code'],
                        isp=meta['isp'],
                        device_type=meta['device_type'],
                        os=meta['os'],
                        browser=meta['browser'],
                        user_agent=meta['user_agent'],
                        request_method=meta['request_method'],
                        request_path=meta['request_path'],
                    )
    except Exception as e:
        logger.error("Audit log error on post_save: %s", e)


def handle_post_delete(sender, instance, **kwargs):
    if sender._meta.app_label not in AUDITED_APP_LABELS or sender == AuditLog:
        return

    try:
        request = get_current_request()
        meta = get_request_metadata(request)

        model_name = sender.__name__
        obj_id = str(instance.pk)
        obj_repr = str(instance)[:200]
        deleted_snapshot = safe_json_payload(get_model_snapshot(instance))

        summary = f"DELETED {model_name} #{obj_id} ('{obj_repr}')"

        with transaction.atomic(savepoint=True):
            AuditLog.objects.create(
                action='DELETE',
                source=meta['source'],
                threat_level='MEDIUM',  # Deletions carry medium operational risk
                model_name=model_name,
                object_id=obj_id,
                object_repr=obj_repr,
                summary=summary,
                changes={'deleted_record': deleted_snapshot},
                user=meta['user'],
                user_email=meta['user_email'],
                user_role=meta['user_role'],
                ip_address=meta['ip_address'],
                location_city=meta['location_city'],
                location_region=meta['location_region'],
                location_country=meta['location_country'],
                location_country_code=meta['location_country_code'],
                isp=meta['isp'],
                device_type=meta['device_type'],
                os=meta['os'],
                browser=meta['browser'],
                user_agent=meta['user_agent'],
                request_method=meta['request_method'],
                request_path=meta['request_path'],
            )
    except Exception as e:
        logger.error("Audit log error on post_delete: %s", e)


# Connect signals dynamically
pre_save.connect(handle_pre_save, dispatch_uid="audit_pre_save")
post_save.connect(handle_post_save, dispatch_uid="audit_post_save")
post_delete.connect(handle_post_delete, dispatch_uid="audit_post_delete")
