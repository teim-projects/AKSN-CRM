from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from amc.models import AMCContract
from lead_management.models import Customer
from product_management.models import Product


class CustomerFeedback(models.Model):
    """Structured customer feedback collected for account health & AI expansion readiness."""

    FEEDBACK_STAGE_CHOICES = [
        ('post_setup', 'Post-Setup / Onboarding'),
        ('after_support', 'After Support / Training / Visit'),
        ('renewal_check_in', 'During AMC / TSS Renewal Check-In'),
        ('routine_check_in', 'Routine Account Check-In'),
    ]

    DESIGNATION_CHOICES = [
        ('owner', 'Owner / Proprietor / Director'),
        ('accountant', 'Accountant / Accounts Team'),
        ('admin', 'Admin / Operations / Purchase'),
        ('it_coordinator', 'IT / System Coordinator'),
        ('other', 'Other'),
    ]

    OVERALL_RATING_CHOICES = [
        (5, '5 – Very Satisfied (Seamless experience)'),
        (4, '4 – Satisfied (Good overall, minor scope)'),
        (3, '3 – Neutral / Average'),
        (2, '2 – Dissatisfied (Facing friction or delays)'),
        (1, '1 – Very Dissatisfied (Serious issue / unhappy)'),
    ]

    SUPPORT_RATING_CHOICES = [
        (5, '5 – Very Fast & Helpful'),
        (4, '4 – Good & Timely'),
        (3, '3 – Acceptable / Average'),
        (2, '2 – Slow / Needed Repeated Follow-Up'),
        (1, '1 – Poor / Unresolved'),
    ]

    PRODUCT_FIT_RATING_CHOICES = [
        (5, '5 – Fits Perfectly'),
        (4, '4 – Mostly Fits'),
        (3, '3 – Manageable, With Some Workarounds'),
        (2, '2 – Tight / Limiting Daily Work'),
        (1, '1 – Poor Fit'),
    ]

    RENEWAL_INTENT_CHOICES = [
        ('interested_upgrading', 'Interested in Upgrading (More users, higher tier, multi-year, or add-ons)'),
        ('likely_renew', 'Likely to Renew Current Plan'),
        ('budget_timing_hold', 'Budget / Timing Hold (Needs smaller/paced option, EMI, or later follow-up)'),
        ('at_risk', 'At Risk / Hesitant to Renew (Dissatisfied or comparing alternatives)'),
    ]

    PRIMARY_NEED_CHOICES = [
        ('no_specific_need', 'No specific new requirement mentioned'),
        ('multi_user', 'Multi-User / Simultaneous Office Access'),
        ('remote_cloud', 'Remote / Cloud / Multi-Branch Access'),
        ('mobile_reports', 'Mobile Reports & Live Tracking (Biz Analyst)'),
        ('whatsapp_sharing', 'Direct WhatsApp Invoice / Reminder Sharing'),
        ('faster_entry', 'Faster Invoice / Document Entry (Docs by Ira)'),
        ('cloud_backup', 'Automated Cloud Data Backup (TallyDrive)'),
    ]

    BUDGET_SENTIMENT_CHOICES = [
        ('not_discussed', 'Not discussed'),
        ('budget_available', 'Budget available / open to commercial discussion'),
        ('tight_budget', 'Tight budget / prefers lower cost, phased steps, or EMI'),
        ('no_immediate_budget', 'No immediate budget'),
    ]

    # Part A: Context & Who Answered
    customer = models.ForeignKey(
        Customer,
        on_delete=models.CASCADE,
        db_column='customer_id',
        related_name='ai_feedbacks',
        verbose_name='Customer',
    )
    feedback_stage = models.CharField(
        max_length=40,
        choices=FEEDBACK_STAGE_CHOICES,
        db_index=True,
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column='product_id',
        related_name='ai_feedbacks',
        verbose_name='Product',
    )
    amc_contract = models.ForeignKey(
        AMCContract,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column='amc_contract_id',
        related_name='ai_feedbacks',
        verbose_name='AMC Contract',
    )
    contact_name = models.CharField(max_length=150, blank=True, default='')
    designation = models.CharField(
        max_length=40,
        choices=DESIGNATION_CHOICES,
        blank=True,
        default='',
    )

    # Part B: Experience Ratings
    overall_rating = models.PositiveSmallIntegerField(
        choices=OVERALL_RATING_CHOICES,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        db_index=True,
    )
    support_rating = models.PositiveSmallIntegerField(
        choices=SUPPORT_RATING_CHOICES,
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    product_fit_rating = models.PositiveSmallIntegerField(
        choices=PRODUCT_FIT_RATING_CHOICES,
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    issue_resolved = models.BooleanField(default=True, db_index=True)

    # Part C: Future Need & Renewal Signal
    renewal_or_upgrade_intent = models.CharField(
        max_length=40,
        choices=RENEWAL_INTENT_CHOICES,
        db_index=True,
    )
    primary_need_area = models.CharField(
        max_length=50,
        choices=PRIMARY_NEED_CHOICES,
        blank=True,
        default='',
    )
    budget_sentiment = models.CharField(
        max_length=40,
        choices=BUDGET_SENTIMENT_CHOICES,
        blank=True,
        default='',
    )
    comments = models.TextField(blank=True, default='')

    # Audit & Ownership
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_ai_feedbacks',
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ai_feedback_customer_feedback'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['customer', '-created_at'], name='idx_aifb_cust_created'),
            models.Index(fields=['renewal_or_upgrade_intent', '-created_at'], name='idx_aifb_intent_created'),
        ]

    def __str__(self):
        cust_name = getattr(self.customer, 'name', self.customer_id)
        return f"Feedback #{self.id} - {cust_name} ({self.overall_rating}/5)"
