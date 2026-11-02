from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = "Installs MySQL Triggers to capture direct database deletions and edits from Workbench, phpMyAdmin, DBeaver, etc."

    def handle(self, *args, **options):
        # List of critical tables to install direct DB triggers on
        # (table_name, model_label, name_column)
        target_tables = [
            ('lead_management_lead_management', 'Lead', 'company_name'),
            ('lead_management_customer', 'Customer', 'company_name'),
            ('lead_management_project', 'Project', 'project_name'),
            ('quotation_quotation', 'Quotation', 'quotation_number'),
            ('product_management_product', 'Product', 'name'),
            ('product_management_category', 'Category', 'name'),
            ('api_customuser', 'CustomUser', 'email'),
            ('api_role', 'Role', 'name'),
            ('amc_amccontract', 'AMCContract', 'contract_number'),
        ]

        with connection.cursor() as cursor:
            # Check existing tables in DB
            cursor.execute("SHOW TABLES;")
            existing_tables = {row[0] for row in cursor.fetchall()}

            for table, model_name, name_col in target_tables:
                if table not in existing_tables:
                    self.stdout.write(self.style.WARNING(f"Skipping table '{table}' - not found in database."))
                    continue

                # 1. DELETE Trigger
                trigger_del_name = f"trg_{table}_direct_delete"
                cursor.execute(f"DROP TRIGGER IF EXISTS `{trigger_del_name}`;")

                # Check if name_col exists in this table
                cursor.execute(f"SHOW COLUMNS FROM `{table}` LIKE '{name_col}';")
                has_name_col = cursor.fetchone() is not None

                repr_expr = f"COALESCE(OLD.{name_col}, '')" if has_name_col else "CONCAT('ID: ', OLD.id)"

                del_sql = f"""
                CREATE TRIGGER `{trigger_del_name}`
                AFTER DELETE ON `{table}`
                FOR EACH ROW
                BEGIN
                    IF @crm_app_request IS NULL THEN
                        INSERT INTO `audit_logs_auditlog` (
                            `timestamp`,
                            `action`,
                            `source`,
                            `threat_level`,
                            `model_name`,
                            `object_id`,
                            `object_repr`,
                            `summary`,
                            `changes`,
                            `ip_address`,
                            `user_email`,
                            `user_role`,
                            `device_type`,
                            `os`,
                            `browser`,
                            `request_method`
                        ) VALUES (
                            NOW(),
                            'DIRECT_DB_DELETE',
                            'DATABASE_DIRECT',
                            'HIGH',
                            '{model_name}',
                            CAST(OLD.id AS CHAR),
                            LEFT({repr_expr}, 200),
                            CONCAT('Direct DB DELETE executed on {model_name} #', OLD.id, ' by Database User: ', USER()),
                            JSON_OBJECT('direct_db_action', 'DELETE', 'deleted_id', OLD.id, 'db_user', USER(), 'connection_id', CONNECTION_ID()),
                            SUBSTRING_INDEX(USER(), '@', -1),
                            SUBSTRING_INDEX(USER(), '@', 1),
                            'Database Direct Access',
                            'Direct Database Client (CLI/Workbench/phpMyAdmin)',
                            'Database Engine (MySQL)',
                            'Direct SQL Client',
                            'DIRECT_SQL'
                        );
                    END IF;
                END;
                """
                cursor.execute(del_sql)
                self.stdout.write(self.style.SUCCESS(f"Installed DELETE trigger on `{table}` -> `{trigger_del_name}`"))

                # 2. UPDATE Trigger
                trigger_upd_name = f"trg_{table}_direct_update"
                cursor.execute(f"DROP TRIGGER IF EXISTS `{trigger_upd_name}`;")

                upd_sql = f"""
                CREATE TRIGGER `{trigger_upd_name}`
                AFTER UPDATE ON `{table}`
                FOR EACH ROW
                BEGIN
                    IF @crm_app_request IS NULL THEN
                        INSERT INTO `audit_logs_auditlog` (
                            `timestamp`,
                            `action`,
                            `source`,
                            `threat_level`,
                            `model_name`,
                            `object_id`,
                            `object_repr`,
                            `summary`,
                            `changes`,
                            `ip_address`,
                            `user_email`,
                            `user_role`,
                            `device_type`,
                            `os`,
                            `browser`,
                            `request_method`
                        ) VALUES (
                            NOW(),
                            'DIRECT_DB_UPDATE',
                            'DATABASE_DIRECT',
                            'HIGH',
                            '{model_name}',
                            CAST(NEW.id AS CHAR),
                            LEFT({repr_expr.replace('OLD.', 'NEW.')}, 200),
                            CONCAT('Direct DB UPDATE executed on {model_name} #', NEW.id, ' by Database User: ', USER()),
                            JSON_OBJECT('direct_db_action', 'UPDATE', 'id', NEW.id, 'db_user', USER(), 'connection_id', CONNECTION_ID()),
                            SUBSTRING_INDEX(USER(), '@', -1),
                            SUBSTRING_INDEX(USER(), '@', 1),
                            'Database Direct Access',
                            'Direct Database Client (CLI/Workbench/phpMyAdmin)',
                            'Database Engine (MySQL)',
                            'Direct SQL Client',
                            'DIRECT_SQL'
                        );
                    END IF;
                END;
                """
                cursor.execute(upd_sql)
                self.stdout.write(self.style.SUCCESS(f"Installed UPDATE trigger on `{table}` -> `{trigger_upd_name}`"))

        self.stdout.write(self.style.SUCCESS("All Direct Database Audit Triggers successfully verified/installed!"))
