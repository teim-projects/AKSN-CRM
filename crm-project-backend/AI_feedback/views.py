from django.db.models import Q
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.filters import OrderingFilter
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import JWTAuthentication

from api.permissions import is_admin_or_subadmin
from .models import CustomerFeedback
from .serializers import CustomerFeedbackSerializer


class CustomerFeedbackViewSet(viewsets.ModelViewSet):
    """CRUD API for Customer Feedback records."""

    serializer_class = CustomerFeedbackSerializer
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, OrderingFilter]
    filterset_fields = [
        'customer',
        'product',
        'amc_contract',
        'feedback_stage',
        'overall_rating',
        'support_rating',
        'product_fit_rating',
        'issue_resolved',
        'renewal_or_upgrade_intent',
        'primary_need_area',
        'budget_sentiment',
    ]
    search_fields = [
        'customer__name',
        'customer__customer_code',
        'contact_name',
        'comments',
        'product__name',
        'amc_contract__contract_id',
        'feedback_stage',
        'renewal_or_upgrade_intent',
        'primary_need_area',
    ]
    ordering_fields = [
        'created_at',
        'updated_at',
        'overall_rating',
        'support_rating',
        'product_fit_rating',
        'issue_resolved',
    ]
    ordering = ['-created_at']

    def get_queryset(self):
        user = self.request.user
        qs = CustomerFeedback.objects.select_related(
            'customer',
            'product',
            'amc_contract',
            'created_by',
        ).order_by('-created_at')

        if not is_admin_or_subadmin(user):
            qs = qs.filter(
                Q(created_by=user)
                | Q(customer__sales_executive=user)
                | Q(customer__lead__assigned_executive=user)
                | Q(customer__lead__created_by=user)
            ).distinct()
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
