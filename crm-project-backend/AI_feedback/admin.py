from django.contrib import admin

from .models import CustomerFeedback


@admin.register(CustomerFeedback)
class CustomerFeedbackAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'customer',
        'feedback_stage',
        'overall_rating',
        'issue_resolved',
        'renewal_or_upgrade_intent',
        'created_at',
    )
    list_filter = (
        'feedback_stage',
        'overall_rating',
        'issue_resolved',
        'renewal_or_upgrade_intent',
        'primary_need_area',
        'budget_sentiment',
    )
    search_fields = ('customer__name', 'customer__customer_code', 'contact_name', 'comments')
    raw_id_fields = ('customer', 'product', 'amc_contract', 'created_by')
