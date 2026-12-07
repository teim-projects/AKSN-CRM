
from django.urls import path
from .views import (
    LeadConversionView,
    CustomerLifetimeValueView,
    ChurnRiskView,
    QuoteConversionView,
)

urlpatterns = [
    path("lead-conversion/", LeadConversionView.as_view(), name="ai-lead-conversion"),
    path("customer-lifetime-value/", CustomerLifetimeValueView.as_view(), name="ai-customer-lifetime-value"),
    path("churn-risk/", ChurnRiskView.as_view(), name="ai-churn-risk"),
    path("quote-conversion/", QuoteConversionView.as_view(), name="ai-quote-conversion"),
]
