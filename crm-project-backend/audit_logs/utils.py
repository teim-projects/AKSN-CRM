import re
import ipaddress
import logging
import requests
from typing import Dict, Any, Tuple, Optional

logger = logging.getLogger(__name__)

# In-memory IP Geolocation cache to avoid external API rate limits
_GEO_CACHE: Dict[str, Dict[str, str]] = {}


def get_client_ip(request) -> str:
    """
    Extracts the client's real public IP address from standard HTTP proxy headers
    or fallback to REMOTE_ADDR.
    """
    if not request:
        return "127.0.0.1"

    headers_to_check = [
        'HTTP_CF_CONNECTING_IP',     # Cloudflare
        'HTTP_X_REAL_IP',            # Nginx proxy
        'HTTP_X_FORWARDED_FOR',      # Standard forward proxy
        'REMOTE_ADDR',               # Direct connection
    ]

    for header in headers_to_check:
        val = request.META.get(header)
        if val:
            # X-Forwarded-For can be a comma-separated list of IPs: "client, proxy1, proxy2"
            ips = [x.strip() for x in val.split(',') if x.strip()]
            for ip in ips:
                # Return the first valid IP that isn't empty
                return ip

    return request.META.get('REMOTE_ADDR', '127.0.0.1')


def is_private_or_loopback_ip(ip_str: str) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_str)
        return ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_reserved or ip_obj.is_link_local
    except ValueError:
        return True


def get_ip_geolocation(ip: str) -> Dict[str, str]:
    """
    Resolves IP to City, Region, Country, and ISP.
    Uses in-memory caching and fast fallback with timeout.
    """
    if not ip or is_private_or_loopback_ip(ip):
        return {
            'city': 'Localhost',
            'region': 'Internal LAN',
            'country': 'Local Server',
            'country_code': 'LOC',
            'isp': 'Private Network / Local Loopback',
        }

    if ip in _GEO_CACHE:
        return _GEO_CACHE[ip]

    geo_data = {
        'city': 'Unknown',
        'region': 'Unknown',
        'country': 'Unknown',
        'country_code': '',
        'isp': 'Unknown ISP',
    }

    try:
        url = f"http://ip-api.com/json/{ip}?fields=status,country,countryCode,regionName,city,isp"
        resp = requests.get(url, timeout=1.8)
        if resp.status_code == 200:
            data = resp.json()
            if data.get('status') == 'success':
                geo_data = {
                    'city': data.get('city', 'Unknown'),
                    'region': data.get('regionName', 'Unknown'),
                    'country': data.get('country', 'Unknown'),
                    'country_code': data.get('countryCode', ''),
                    'isp': data.get('isp', 'Unknown ISP'),
                }
                _GEO_CACHE[ip] = geo_data
                return geo_data
    except Exception as e:
        logger.debug("GeoIP lookup failed for %s: %s", ip, e)

    _GEO_CACHE[ip] = geo_data
    return geo_data


def parse_user_agent(ua_string: Optional[str]) -> Dict[str, str]:
    """
    Parses User-Agent into Device Type, OS, and Browser.
    """
    if not ua_string:
        return {
            'device_type': 'Unknown',
            'os': 'Unknown',
            'browser': 'Direct Connection / Unknown Client',
            'user_agent': ''
        }

    # Direct database or tool markers
    lower_ua = ua_string.lower()
    if any(k in lower_ua for k in ['dbeaver', 'workbench', 'navicat', 'datagrip', 'pgadmin', 'mysql', 'postman', 'curl', 'python-requests']):
        tool_name = 'API / DB Client'
        if 'dbeaver' in lower_ua: tool_name = 'DBeaver'
        elif 'postman' in lower_ua: tool_name = 'Postman'
        elif 'curl' in lower_ua: tool_name = 'cURL'
        elif 'python-requests' in lower_ua: tool_name = 'Python Script'

        return {
            'device_type': 'Developer Tool / CLI',
            'os': 'System Tool',
            'browser': tool_name,
            'user_agent': ua_string
        }

    try:
        import user_agents
        ua = user_agents.parse(ua_string)

        if ua.is_bot:
            device = 'Crawler / Bot'
        elif ua.is_mobile:
            device = 'Mobile'
        elif ua.is_tablet:
            device = 'Tablet'
        elif ua.is_pc:
            device = 'Desktop'
        else:
            device = 'Other'

        os_str = f"{ua.os.family} {ua.os.version_string}".strip()
        browser_str = f"{ua.browser.family} {ua.browser.version_string}".strip()

        return {
            'device_type': device,
            'os': os_str or 'Unknown OS',
            'browser': browser_str or 'Unknown Browser',
            'user_agent': ua_string
        }
    except Exception:
        return {
            'device_type': 'Desktop',
            'os': 'Generic OS',
            'browser': ua_string[:60],
            'user_agent': ua_string
        }


# Attack detection patterns
SQL_INJECTION_PATTERNS = [
    re.compile(r"(\b(UNION(\s+ALL)?)\b\s+SELECT\b)", re.IGNORECASE),
    re.compile(r"('\s*OR\s*('?[0-9a-zA-Z]+'?\s*=\s*'?[0-9a-zA-Z]+'|1\s*=\s*1))", re.IGNORECASE),
    re.compile(r"(--|#|\/\*).*?$", re.MULTILINE),
    re.compile(r"(\bDROP\s+TABLE\b|\bALTER\s+TABLE\b|\bTRUNCATE\s+TABLE\b)", re.IGNORECASE),
    re.compile(r"(\bINFORMATION_SCHEMA\b|\bINTO\s+(OUTFILE|DUMPFILE)\b)", re.IGNORECASE),
    re.compile(r"(\bSLEEP\s*\(\s*\d+\s*\)|\bBENCHMARK\s*\()", re.IGNORECASE),
    re.compile(r"(\bEXEC(\s+XP_|\s+SP_)\b)", re.IGNORECASE),
]

PATH_TRAVERSAL_PATTERNS = [
    re.compile(r"(\.\./|\.\.\\)", re.IGNORECASE),
    re.compile(r"(/etc/passwd|win\.ini|boot\.ini)", re.IGNORECASE),
]

XSS_PATTERNS = [
    re.compile(r"<\s*script[^>]*>", re.IGNORECASE),
    re.compile(r"javascript\s*:", re.IGNORECASE),
    re.compile(r"<\s*svg[^>]+onload\s*=", re.IGNORECASE),
    re.compile(r"<\s*img[^>]+onerror\s*=", re.IGNORECASE),
]

SUSPICIOUS_PATH_PATTERNS = [
    re.compile(r"^/(\.env|\.git|wp-admin|phpmyadmin|adminer|\.well-known/pki-validation/|config\.json|eval-stdin)", re.IGNORECASE),
]


def inspect_for_malicious_payloads(request) -> Tuple[bool, Optional[str], Optional[str], Optional[str], Dict[str, Any]]:
    """
    Inspects GET query params, headers, and request body for attacks.
    Returns: (is_malicious, threat_type, threat_level, matched_str, details)
    """
    path = request.path or ""

    # 1. Suspicious path probe
    for pattern in SUSPICIOUS_PATH_PATTERNS:
        if pattern.search(path):
            return (
                True,
                "SCANNER_PROBE",
                "HIGH",
                path,
                {"type": "Vulnerability Scan / Path Probing", "target_path": path}
            )

    # 2. Check query string
    query_str = request.META.get('QUERY_STRING', '')
    if query_str:
        for p in SQL_INJECTION_PATTERNS:
            m = p.search(query_str)
            if m:
                return (
                    True,
                    "SQL_INJECTION",
                    "CRITICAL",
                    m.group(0),
                    {"location": "Query Parameter", "payload": query_str, "match": m.group(0)}
                )

        for p in PATH_TRAVERSAL_PATTERNS:
            m = p.search(query_str)
            if m:
                return (
                    True,
                    "PATH_TRAVERSAL",
                    "HIGH",
                    m.group(0),
                    {"location": "Query Parameter", "payload": query_str, "match": m.group(0)}
                )

        for p in XSS_PATTERNS:
            m = p.search(query_str)
            if m:
                return (
                    True,
                    "XSS_ATTACK",
                    "MEDIUM",
                    m.group(0),
                    {"location": "Query Parameter", "payload": query_str, "match": m.group(0)}
                )

    # 3. Check raw body if JSON/text (only non-multipart and reasonable length)
    content_type = request.META.get('CONTENT_TYPE', '')
    if 'multipart/form-data' not in content_type and request.method in ['POST', 'PUT', 'PATCH']:
        try:
            body_text = request.body.decode('utf-8', errors='ignore')[:4096]
            if body_text:
                for p in SQL_INJECTION_PATTERNS:
                    m = p.search(body_text)
                    if m:
                        return (
                            True,
                            "SQL_INJECTION",
                            "CRITICAL",
                            m.group(0),
                            {"location": "Request Body", "payload_snippet": body_text[:200], "match": m.group(0)}
                        )
                for p in PATH_TRAVERSAL_PATTERNS:
                    m = p.search(body_text)
                    if m:
                        return (
                            True,
                            "PATH_TRAVERSAL",
                            "HIGH",
                            m.group(0),
                            {"location": "Request Body", "payload_snippet": body_text[:200], "match": m.group(0)}
                        )
        except Exception:
            pass

    return (False, None, None, None, {})
