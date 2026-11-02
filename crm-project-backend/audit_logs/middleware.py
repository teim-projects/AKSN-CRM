import threading
import logging
from django.http import JsonResponse
from django.db import connection
from .utils import (
    get_client_ip,
    get_ip_geolocation,
    parse_user_agent,
    inspect_for_malicious_payloads,
)
from .models import AuditLog

logger = logging.getLogger(__name__)

# Thread-local storage for request context
_thread_locals = threading.local()


def get_current_request():
    return getattr(_thread_locals, 'request', None)


def get_current_user():
    return getattr(_thread_locals, 'user', None)


def set_current_request(request):
    _thread_locals.request = request
    _thread_locals.user = getattr(request, 'user', None)


def clear_current_request():
    _thread_locals.request = None
    _thread_locals.user = None


class AuditSecurityMiddleware:
    """
    1. Threat Detection: Intercepts SQL Injection, Path Traversal, and scans.
    2. Context Provider: Populates thread-local request and user for model signals.
    3. MySQL Session Tagging: Sets @crm_app_request = 1 to distinguish web operations
       from direct database modifications in MySQL triggers.
    4. Auth Auditing: Logs login attempts (success / failure).
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        set_current_request(request)

        # 1. Threat Detection
        try:
            is_threat, threat_type, threat_level, match_val, details = inspect_for_malicious_payloads(request)
            if is_threat:
                ip = get_client_ip(request)
                geo = get_ip_geolocation(ip)
                ua_meta = parse_user_agent(request.META.get('HTTP_USER_AGENT', ''))

                # Log attack to AuditLog
                AuditLog.objects.create(
                    action='SECURITY_ALERT',
                    source='WEB_APP',
                    threat_level=threat_level or 'HIGH',
                    model_name='SecurityFirewall',
                    summary=f"Blocked {threat_type} attack targeting '{request.path}' [Pattern: {match_val}]",
                    changes={
                        'threat_type': threat_type,
                        'matched_pattern': str(match_val),
                        'details': details,
                        'query_string': request.META.get('QUERY_STRING', ''),
                    },
                    ip_address=ip,
                    location_city=geo.get('city'),
                    location_region=geo.get('region'),
                    location_country=geo.get('country'),
                    location_country_code=geo.get('country_code'),
                    isp=geo.get('isp'),
                    device_type=ua_meta.get('device_type'),
                    os=ua_meta.get('os'),
                    browser=ua_meta.get('browser'),
                    user_agent=ua_meta.get('user_agent'),
                    request_method=request.method,
                    request_path=request.path,
                )

                # Block the request
                return JsonResponse({
                    'detail': 'Security violation: Suspicious or malicious pattern detected.',
                    'threat_type': threat_type
                }, status=403)
        except Exception as e:
            logger.error("Error during threat inspection: %s", e)

        # 2. Tag the MySQL connection with session variable so triggers know this is Django web app
        try:
            user_ident = "anonymous"
            if hasattr(request, 'user') and request.user and request.user.is_authenticated:
                user_ident = getattr(request.user, 'email', None) or getattr(request.user, 'username', 'user')

            # We execute a lightweight session var set on the DB cursor
            with connection.cursor() as cursor:
                cursor.execute(
                    "SET @crm_app_request = 1, @crm_current_user = %s;",
                    [str(user_ident)]
                )
        except Exception:
            # If DB is not ready or connection issue, pass gracefully
            pass

        # 3. Process the view
        response = self.get_response(request)

        # 4. Auth attempt logging (Login success / failure)
        try:
            path = request.path.lower()
            if any(login_path in path for login_path in ['/auth/login', '/dj-rest-auth/login', '/token']):
                ip = get_client_ip(request)
                geo = get_ip_geolocation(ip)
                ua_meta = parse_user_agent(request.META.get('HTTP_USER_AGENT', ''))

                if response.status_code == 200:
                    # Successful login
                    user_email = None
                    if hasattr(request, 'user') and request.user and request.user.is_authenticated:
                        user_email = getattr(request.user, 'email', None)

                    AuditLog.objects.create(
                        action='AUTH_SUCCESS',
                        source='WEB_APP',
                        threat_level='INFO',
                        model_name='Authentication',
                        user=request.user if hasattr(request, 'user') and request.user.is_authenticated else None,
                        user_email=user_email,
                        summary=f"Successful login from {ip} ({geo.get('city')}, {geo.get('country')})",
                        ip_address=ip,
                        location_city=geo.get('city'),
                        location_region=geo.get('region'),
                        location_country=geo.get('country'),
                        location_country_code=geo.get('country_code'),
                        isp=geo.get('isp'),
                        device_type=ua_meta.get('device_type'),
                        os=ua_meta.get('os'),
                        browser=ua_meta.get('browser'),
                        user_agent=ua_meta.get('user_agent'),
                        request_method=request.method,
                        request_path=request.path,
                    )
                elif response.status_code in [400, 401, 403]:
                    # Failed login
                    AuditLog.objects.create(
                        action='AUTH_FAILURE',
                        source='WEB_APP',
                        threat_level='MEDIUM',
                        model_name='Authentication',
                        summary=f"Failed login attempt from {ip} on {request.path}",
                        ip_address=ip,
                        location_city=geo.get('city'),
                        location_region=geo.get('region'),
                        location_country=geo.get('country'),
                        location_country_code=geo.get('country_code'),
                        isp=geo.get('isp'),
                        device_type=ua_meta.get('device_type'),
                        os=ua_meta.get('os'),
                        browser=ua_meta.get('browser'),
                        user_agent=ua_meta.get('user_agent'),
                        request_method=request.method,
                        request_path=request.path,
                    )
        except Exception as e:
            logger.debug("Error logging auth status: %s", e)

        clear_current_request()
        return response
