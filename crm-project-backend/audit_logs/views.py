import time
import json
import csv
from datetime import datetime
from django.http import StreamingHttpResponse, HttpResponse
from django.utils import timezone
from django.db.models import Q, Count
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework import status
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = AuditLog.objects.all()

        # Search filter
        search = request.GET.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(user_email__icontains=search) |
                Q(summary__icontains=search) |
                Q(ip_address__icontains=search) |
                Q(model_name__icontains=search) |
                Q(object_repr__icontains=search) |
                Q(location_city__icontains=search) |
                Q(location_country__icontains=search)
            )

        # Action filter
        action = request.GET.get('action', '').strip()
        if action and action != 'ALL':
            if action == 'DELETES':
                queryset = queryset.filter(action__in=['DELETE', 'DIRECT_DB_DELETE'])
            elif action == 'DIRECT_DB':
                queryset = queryset.filter(action__in=['DIRECT_DB_DELETE', 'DIRECT_DB_UPDATE', 'DIRECT_DB_INSERT'])
            elif action == 'THREATS':
                queryset = queryset.filter(action='SECURITY_ALERT')
            elif action == 'AUTH':
                queryset = queryset.filter(action__in=['AUTH_FAILURE', 'AUTH_SUCCESS'])
            else:
                queryset = queryset.filter(action=action)

        # Source filter
        source = request.GET.get('source', '').strip()
        if source and source != 'ALL':
            queryset = queryset.filter(source=source)

        # Threat Level filter
        threat_level = request.GET.get('threat_level', '').strip()
        if threat_level and threat_level != 'ALL':
            queryset = queryset.filter(threat_level=threat_level)

        # Model name filter
        model_name = request.GET.get('model_name', '').strip()
        if model_name and model_name != 'ALL':
            queryset = queryset.filter(model_name=model_name)

        # Date range
        date_from = request.GET.get('date_from', '').strip()
        if date_from:
            try:
                dt_from = datetime.fromisoformat(date_from)
                queryset = queryset.filter(timestamp__gte=dt_from)
            except ValueError:
                pass

        date_to = request.GET.get('date_to', '').strip()
        if date_to:
            try:
                dt_to = datetime.fromisoformat(date_to)
                queryset = queryset.filter(timestamp__lte=dt_to)
            except ValueError:
                pass

        total_count = queryset.count()

        # Pagination
        try:
            limit = min(int(request.GET.get('limit', 50)), 200)
            offset = max(int(request.GET.get('offset', 0)), 0)
        except ValueError:
            limit = 50
            offset = 0

        logs = queryset[offset:offset + limit]
        serializer = AuditLogSerializer(logs, many=True)

        return Response({
            'count': total_count,
            'limit': limit,
            'offset': offset,
            'results': serializer.data
        })


class AuditLogStatsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        total_logs = AuditLog.objects.count()
        today_count = AuditLog.objects.filter(timestamp__gte=today_start).count()
        deletions_count = AuditLog.objects.filter(action__in=['DELETE', 'DIRECT_DB_DELETE']).count()
        direct_db_count = AuditLog.objects.filter(source='DATABASE_DIRECT').count()
        security_threats_count = AuditLog.objects.filter(action='SECURITY_ALERT').count()
        auth_failures_count = AuditLog.objects.filter(action='AUTH_FAILURE').count()

        # Recent high/critical threats
        recent_threats = AuditLog.objects.filter(threat_level__in=['HIGH', 'CRITICAL']).order_by('-timestamp')[:5]
        threat_serializer = AuditLogSerializer(recent_threats, many=True)

        return Response({
            'total_logs': total_logs,
            'today_count': today_count,
            'deletions_count': deletions_count,
            'direct_db_count': direct_db_count,
            'security_threats_count': security_threats_count,
            'auth_failures_count': auth_failures_count,
            'recent_threats': threat_serializer.data,
        })


class ServerSentEventRenderer(BaseRenderer):
    """Allow DRF content negotiation for text/event-stream EventSource clients."""
    media_type = 'text/event-stream'
    format = 'event-stream'
    charset = 'utf-8'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class QueryParamJWTAuthentication(JWTAuthentication):
    """
    Authenticate SSE EventSource connections using `?token=<jwt>` when no
    Authorization header is provided (browser EventSource cannot set headers).
    """
    def authenticate(self, request):
        header_auth = super().authenticate(request)
        if header_auth is not None:
            return header_auth

        raw_token = request.query_params.get('token')
        if not raw_token:
            return None

        validated_token = self.get_validated_token(raw_token)
        return self.get_user(validated_token), validated_token


class AuditLogStreamView(APIView):
    """
    Server-Sent Events (SSE) live streaming endpoint.
    Streams newly inserted audit logs to connected client in real-time.
    """
    authentication_classes = [QueryParamJWTAuthentication]
    permission_classes = [IsAuthenticated]
    renderer_classes = [ServerSentEventRenderer, JSONRenderer]

    def get(self, request):
        raw_last_id = request.GET.get('last_id')
        try:
            parsed_last_id = int(raw_last_id) if raw_last_id else 0
        except ValueError:
            parsed_last_id = 0

        if parsed_last_id > 0:
            last_id = parsed_last_id
        else:
            last_id = AuditLog.objects.order_by('-id').values_list('id', flat=True).first() or 0

        def event_stream():
            current_last_id = last_id
            # Yield initial connection confirmation
            yield f": connected to audit log live stream at {timezone.now().isoformat()}\n\n"

            # Stream for up to 50 iterations (~50-100 seconds) to prevent stale hanging connections
            for _ in range(60):
                new_logs = AuditLog.objects.filter(id__gt=current_last_id).order_by('id')[:20]
                if new_logs.exists():
                    for log in new_logs:
                        data = AuditLogSerializer(log).data
                        yield f"data: {json.dumps(data)}\n\n"
                        current_last_id = max(current_last_id, log.id)
                else:
                    # Heartbeat ping
                    yield ": ping\n\n"

                time.sleep(1.5)

        response = StreamingHttpResponse(event_stream(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache, no-transform'
        response['X-Accel-Buffering'] = 'no'
        return response


class AuditLogExportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="audit_logs_{datetime.now().strftime("%Y%m%d_%H%M%S")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'ID',
            'Timestamp',
            'Action',
            'Source',
            'Threat Level',
            'User / Actor',
            'Role',
            'Model',
            'Object ID',
            'Summary',
            'IP Address',
            'City',
            'Country',
            'ISP',
            'Device Type',
            'OS',
            'Browser',
            'Method',
            'Path'
        ])

        logs = AuditLog.objects.all().order_by('-timestamp')[:5000]
        for l in logs:
            writer.writerow([
                l.id,
                l.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
                l.action,
                l.source,
                l.threat_level,
                l.user_email or 'Direct DB / Anonymous',
                l.user_role or '',
                l.model_name or '',
                l.object_id or '',
                l.summary or '',
                l.ip_address or '',
                l.location_city or '',
                l.location_country or '',
                l.isp or '',
                l.device_type or '',
                l.os or '',
                l.browser or '',
                l.request_method or '',
                l.request_path or ''
            ])

        return response
