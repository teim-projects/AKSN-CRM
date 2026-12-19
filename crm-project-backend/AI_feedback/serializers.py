from rest_framework import serializers

from amc.models import AMCContract
from lead_management.models import Customer
from product_management.models import Product
from .models import CustomerFeedback


class CustomerFeedbackSerializer(serializers.ModelSerializer):
    """
    Serializer exposing exact PDF field names:
      customer_id, feedback_stage, product_id, amc_contract_id, contact_name,
      designation, overall_rating, support_rating, product_fit_rating,
      issue_resolved, renewal_or_upgrade_intent, primary_need_area,
      budget_sentiment, comments
    plus lightweight read-only display metadata for lists & detail views.
    """

    customer_id = serializers.PrimaryKeyRelatedField(
        source='customer',
        queryset=Customer.objects.all(),
    )
    product_id = serializers.PrimaryKeyRelatedField(
        source='product',
        queryset=Product.objects.all(),
        required=False,
        allow_null=True,
    )
    amc_contract_id = serializers.PrimaryKeyRelatedField(
        source='amc_contract',
        queryset=AMCContract.objects.all(),
        required=False,
        allow_null=True,
    )

    customer_details = serializers.SerializerMethodField()
    product_details = serializers.SerializerMethodField()
    amc_contract_details = serializers.SerializerMethodField()
    created_by_details = serializers.SerializerMethodField()

    feedback_stage_display = serializers.CharField(source='get_feedback_stage_display', read_only=True)
    designation_display = serializers.CharField(source='get_designation_display', read_only=True)
    overall_rating_display = serializers.CharField(source='get_overall_rating_display', read_only=True)
    support_rating_display = serializers.CharField(source='get_support_rating_display', read_only=True)
    product_fit_rating_display = serializers.CharField(source='get_product_fit_rating_display', read_only=True)
    renewal_or_upgrade_intent_display = serializers.CharField(
        source='get_renewal_or_upgrade_intent_display', read_only=True
    )
    primary_need_area_display = serializers.CharField(source='get_primary_need_area_display', read_only=True)
    budget_sentiment_display = serializers.CharField(source='get_budget_sentiment_display', read_only=True)

    class Meta:
        model = CustomerFeedback
        fields = [
            'id',
            'customer_id',
            'feedback_stage',
            'product_id',
            'amc_contract_id',
            'contact_name',
            'designation',
            'overall_rating',
            'support_rating',
            'product_fit_rating',
            'issue_resolved',
            'renewal_or_upgrade_intent',
            'primary_need_area',
            'budget_sentiment',
            'comments',
            'created_by',
            'created_at',
            'updated_at',
            'customer_details',
            'product_details',
            'amc_contract_details',
            'created_by_details',
            'feedback_stage_display',
            'designation_display',
            'overall_rating_display',
            'support_rating_display',
            'product_fit_rating_display',
            'renewal_or_upgrade_intent_display',
            'primary_need_area_display',
            'budget_sentiment_display',
        ]
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def to_internal_value(self, data):
        # Coerce blank strings for optional nullable fields so partial/form submits stay clean
        if isinstance(data, dict):
            mutable = dict(data)
            for nullable_key in ('product_id', 'amc_contract_id', 'support_rating', 'product_fit_rating'):
                if mutable.get(nullable_key) == '':
                    mutable[nullable_key] = None
            data = mutable
        return super().to_internal_value(data)

    def validate(self, attrs):
        customer = attrs.get('customer') or (self.instance.customer if self.instance else None)
        amc_contract = (
            attrs['amc_contract']
            if 'amc_contract' in attrs
            else (self.instance.amc_contract if self.instance else None)
        )
        if amc_contract and customer and amc_contract.customer_id != customer.id:
            raise serializers.ValidationError({
                'amc_contract_id': 'Selected AMC contract does not belong to the chosen customer.'
            })
        return attrs

    def get_customer_details(self, obj):
        c = obj.customer
        if not c:
            return None
        return {
            'id': c.id,
            'customer_code': c.customer_code,
            'name': c.name,
            'contact_person': c.contact_person,
            'contact_number': c.contact_number,
            'email': c.email,
        }

    def get_product_details(self, obj):
        p = obj.product
        if not p:
            return None
        return {
            'id': p.id,
            'name': p.name,
        }

    def get_amc_contract_details(self, obj):
        a = obj.amc_contract
        if not a:
            return None
        return {
            'id': a.id,
            'contract_id': a.contract_id,
            'amc_type': a.amc_type,
            'status': a.status,
            'start_date': a.start_date,
            'end_date': a.end_date,
        }

    def get_created_by_details(self, obj):
        u = obj.created_by
        if not u:
            return None
        full_name = f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email or u.mobile_no or f"User #{u.id}"
        return {
            'id': u.id,
            'email': u.email,
            'full_name': full_name,
        }
