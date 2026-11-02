from django.db import models
from django.conf import settings
from django.utils import timezone


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ('CREATE', 'Created via App/API'),
        ('UPDATE', 'Updated via App/API'),
        ('DELETE', 'Deleted via App/API'),
        ('DIRECT_DB_INSERT', 'Direct Database Insert'),
        ('DIRECT_DB_UPDATE', 'Direct Database Update'),
        ('DIRECT_DB_DELETE', 'Direct Database Delete'),
        ('SECURITY_ALERT', 'Security / Malicious Threat Blocked'),
        ('AUTH_FAILURE', 'Failed Authentication Attempt'),
        ('AUTH_SUCCESS', 'Successful Login'),
    ]

    SOURCE_CHOICES = [
        ('WEB_APP', 'Web Application'),
        ('DATABASE_DIRECT', 'Direct Database Connection'),
        ('API', 'REST API'),
        ('SYSTEM', 'System / Background Job'),
    ]

    THREAT_LEVEL_CHOICES = [
        ('INFO', 'Informational'),
        ('LOW', 'Low Risk'),
        ('MEDIUM', 'Medium Risk'),
        ('HIGH', 'High Risk'),
        ('CRITICAL', 'Critical Alert'),
    ]

    # Timestamp
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)

    # Actor information
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='audit_logs'
    )
    user_email = models.CharField(max_length=255, blank=True, null=True, db_index=True)
    user_role = models.CharField(max_length=100, blank=True, null=True)

    # Action & Target
    action = models.CharField(max_length=50, choices=ACTION_CHOICES, db_index=True)
    source = models.CharField(max_length=30, choices=SOURCE_CHOICES, default='WEB_APP', db_index=True)
    threat_level = models.CharField(max_length=20, choices=THREAT_LEVEL_CHOICES, default='INFO', db_index=True)

    model_name = models.CharField(max_length=100, blank=True, null=True, db_index=True)
    object_id = models.CharField(max_length=100, blank=True, null=True)
    object_repr = models.CharField(max_length=255, blank=True, null=True)

    # Human-readable summary
    summary = models.TextField(blank=True, null=True)

    # Changes / Payload Diff
    # Structure for update: { "field_name": { "old": "x", "new": "y" } }
    # Structure for delete: { "deleted_snapshot": { ... } }
    # Structure for threat: { "threat_type": "SQL_INJECTION", "payload": "...", "target": "..." }
    changes = models.JSONField(default=dict, blank=True, null=True)

    # Client / Network Metadata
    ip_address = models.CharField(max_length=100, blank=True, null=True, db_index=True)
    location_city = models.CharField(max_length=100, blank=True, null=True)
    location_region = models.CharField(max_length=100, blank=True, null=True)
    location_country = models.CharField(max_length=100, blank=True, null=True)
    location_country_code = models.CharField(max_length=10, blank=True, null=True)
    isp = models.CharField(max_length=255, blank=True, null=True)

    # Device & Browser Metadata
    device_type = models.CharField(max_length=50, blank=True, null=True)  # Desktop, Mobile, Tablet, DB Tool, Bot
    os = models.CharField(max_length=100, blank=True, null=True)           # Windows 11, MacOS, Android, Linux
    browser = models.CharField(max_length=100, blank=True, null=True)      # Chrome 124, Safari, Firefox
    user_agent = models.TextField(blank=True, null=True)

    # Request HTTP Context
    request_method = models.CharField(max_length=10, blank=True, null=True)  # GET, POST, PUT, DELETE
    request_path = models.CharField(max_length=500, blank=True, null=True)

    class Meta:
        ordering = ['-timestamp']
        verbose_name = 'Audit Log'
        verbose_name_plural = 'Audit Logs'
        indexes = [
            models.Index(fields=['-timestamp']),
            models.Index(fields=['action', '-timestamp']),
            models.Index(fields=['source', '-timestamp']),
            models.Index(fields=['threat_level', '-timestamp']),
            models.Index(fields=['model_name', '-timestamp']),
        ]

    def __str__(self):
        actor = self.user_email or (f"User #{self.user_id}" if self.user_id else "Anonymous/DB")
        return f"[{self.timestamp.strftime('%Y-%m-%d %H:%M:%S')}] {self.action} on {self.model_name or 'System'} by {actor}"
