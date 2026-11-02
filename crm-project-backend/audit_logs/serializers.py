from rest_framework import serializers
from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    timestamp_formatted = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'timestamp',
            'timestamp_formatted',
            'user',
            'user_email',
            'user_role',
            'action',
            'source',
            'threat_level',
            'model_name',
            'object_id',
            'object_repr',
            'summary',
            'changes',
            'ip_address',
            'location_city',
            'location_region',
            'location_country',
            'location_country_code',
            'isp',
            'device_type',
            'os',
            'browser',
            'user_agent',
            'request_method',
            'request_path',
        ]

    def get_timestamp_formatted(self, obj):
        return obj.timestamp.strftime("%Y-%m-%d %H:%M:%S")
