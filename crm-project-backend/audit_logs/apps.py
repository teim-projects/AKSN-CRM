from django.apps import AppConfig


class AuditLogsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'audit_logs'
    verbose_name = 'Audit & Security Logs'

    def ready(self):
        # Register signals for auditing models
        try:
            import audit_logs.signals  # noqa
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning("Failed to register audit log signals: %s", e)
