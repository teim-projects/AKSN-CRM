from rest_framework import viewsets, filters, status
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework.filters import OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.db.models import Q
from api.permissions import is_admin_or_subadmin
from api.cache_utils import get_product_name_map, AMC_CYCLE_SYNC_KEY, safe_cache_get, safe_cache_set
from .models import AMCContract, AMCStatus, AMCCycle
from .serializers import AMCContractSerializer


class AMCContractViewSet(viewsets.ModelViewSet):
    serializer_class = AMCContractSerializer
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, OrderingFilter]
    filterset_fields = ['customer', 'project', 'support_coordinator', 'status', 'amc_type', 'payment_frequency']
    search_fields = ['contract_id', 'customer__name', 'customer__customer_code', 'product', 'project__project_code']
    ordering_fields = ['created_at', 'start_date', 'end_date', 'annual_value', 'status']

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['product_name_map'] = get_product_name_map()
        return context

    def _sync_due_cycles_cached(self, qs):
        today_str = timezone.now().date().isoformat()
        if safe_cache_get(AMC_CYCLE_SYNC_KEY) == today_str:
            return
        for amc in qs[:50]:
            amc.sync_active_cycle_data()
        safe_cache_set(AMC_CYCLE_SYNC_KEY, today_str, timeout=300)

    def get_queryset(self):
        user = self.request.user
        qs = (
            AMCContract.objects
            .select_related(
                'customer',
                'customer__sales_executive',
                'customer__sales_executive__role',
                'customer__lead',
                'project',
                'project__customer',
                'project__customer__sales_executive',
                'project__project_executive',
                'project__project_executive__role',
                'project__created_by',
                'project__created_by__role',
                'support_coordinator',
                'support_coordinator__role',
                'created_by',
                'created_by__role',
            )
            .prefetch_related(
                'cycles',
                'cycles__created_by',
                'cycles__created_by__role',
                'customer__projects',
                'project__customer__projects',
            )
            .order_by('-updated_at', '-created_at')
        )
        if not is_admin_or_subadmin(user):
            qs = qs.filter(
                Q(support_coordinator=user) |
                Q(created_by=user) |
                Q(customer__sales_executive=user) |
                Q(customer__lead__assigned_executive=user) |
                Q(customer__lead__created_by=user)
            )
        if self.action == 'list':
            self._sync_due_cycles_cached(qs)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        kwargs = {'created_by': user}
        if not is_admin_or_subadmin(user) and not serializer.validated_data.get('support_coordinator'):
            kwargs['support_coordinator'] = user

        prod_val = serializer.validated_data.get('product')
        if prod_val and str(prod_val).strip().isdigit():
            from product_management.models import Product
            p_obj = Product.objects.filter(id=int(str(prod_val).strip())).first()
            if p_obj:
                serializer.validated_data['product'] = p_obj.name

        serializer.save(**kwargs)

    def perform_update(self, serializer):
        prod_val = serializer.validated_data.get('product')
        if prod_val and str(prod_val).strip().isdigit():
            from product_management.models import Product
            p_obj = Product.objects.filter(id=int(str(prod_val).strip())).first()
            if p_obj:
                serializer.validated_data['product'] = p_obj.name
        serializer.save()

    @action(detail=True, methods=['post'], url_path='toggle-status')
    def toggle_status(self, request, pk=None):
        amc = self.get_object()
        if amc.status == AMCStatus.INACTIVE:
            amc.status = AMCStatus.ACTIVE
            for c in amc.cycles.all():
                if c.status == AMCStatus.INACTIVE:
                    c.status = AMCStatus.ACTIVE
                    c.save(update_fields=['status'])
        else:
            amc.status = AMCStatus.INACTIVE
            for c in amc.cycles.all():
                c.status = AMCStatus.INACTIVE
                c.save(update_fields=['status'])
        amc.save()
        amc.sync_active_cycle_data()
        serializer = self.get_serializer(amc)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='renew')
    def renew_contract(self, request, pk=None):
        amc = self.get_object()
        new_start_date = request.data.get("new_start_date")
        new_end_date = request.data.get("new_end_date")
        new_annual_value = request.data.get("new_annual_value", amc.annual_value)
        payment_frequency = request.data.get("payment_frequency", amc.payment_frequency)
        remarks = request.data.get("remarks", "")

        if not new_start_date or not new_end_date:
            return Response(
                {"error": "Both new_start_date and new_end_date are required for renewal."},
                status=status.HTTP_400_BAD_REQUEST
            )

        start_date_obj = parse_date(str(new_start_date)) if isinstance(new_start_date, str) else new_start_date
        end_date_obj = parse_date(str(new_end_date)) if isinstance(new_end_date, str) else new_end_date

        if not start_date_obj or not end_date_obj:
            return Response(
                {"error": "Invalid date format. Use YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST
            )

        today = timezone.now().date()
        if start_date_obj > today:
            cycle_status = AMCStatus.SCHEDULED
        elif (end_date_obj - today).days <= 30 and end_date_obj >= today:
            cycle_status = AMCStatus.EXPIRING_SOON
        elif end_date_obj < today:
            cycle_status = AMCStatus.EXPIRED
        else:
            cycle_status = AMCStatus.ACTIVE

        with transaction.atomic():
            last_cycle = amc.cycles.order_by('-cycle_number').first()
            next_cycle_num = (last_cycle.cycle_number + 1) if last_cycle else 1

            AMCCycle.objects.create(
                amc_contract=amc,
                cycle_number=next_cycle_num,
                start_date=start_date_obj,
                end_date=end_date_obj,
                annual_value=new_annual_value,
                payment_frequency=payment_frequency,
                status=cycle_status,
                remarks=remarks,
                created_by=request.user if request.user.is_authenticated else None
            )

            amc.sync_active_cycle_data()

        serializer = self.get_serializer(amc)
        return Response(serializer.data, status=status.HTTP_200_OK)


