from django.urls import path
from marketing_intelligence.views import CustomerIntelligenceOverviewView

urlpatterns = [
    path(
        "overview/",
        CustomerIntelligenceOverviewView.as_view(),
        name="customer-intelligence-overview",
    ),
]
