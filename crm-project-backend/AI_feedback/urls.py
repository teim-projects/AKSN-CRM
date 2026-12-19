from rest_framework.routers import DefaultRouter

from .views import CustomerFeedbackViewSet

router = DefaultRouter()
router.register(r'feedbacks', CustomerFeedbackViewSet, basename='ai-feedback')

urlpatterns = router.urls
