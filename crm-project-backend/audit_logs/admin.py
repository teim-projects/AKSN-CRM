from django.contrib import admin
from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'timestamp',
        'action',
        'source',
        'threat_level',
        'model_name',
        'object_id',
        'user_email',
        'ip_address',
        'location_city',
        'location_country',
    )
    list_filter = ('action', 'source', 'threat_level', 'model_name')
    search_fields = ('user_email', 'summary', 'ip_address', 'object_repr', 'model_name')
    readonly_fields = [f.name for f in AuditLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser
