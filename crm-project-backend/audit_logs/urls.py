from django.urls import path
from .views import (
    AuditLogListView,
    AuditLogStatsView,
    AuditLogStreamView,
    AuditLogExportView,
)

urlpatterns = [
    path('', AuditLogListView.as_view(), name='audit_log_list'),
    path('stats/', AuditLogStatsView.as_view(), name='audit_log_stats'),
    path('stream/', AuditLogStreamView.as_view(), name='audit_log_stream'),
    path('export/', AuditLogExportView.as_view(), name='audit_log_export'),
]
