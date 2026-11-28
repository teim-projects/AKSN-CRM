from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class LeadRecommendationsAPITest(APITestCase):

    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="recommendation_test_user@example.com",
            password="test-password-123",
        )
        self.client.force_authenticate(user=self.user)

    @patch("sales_intelligence.views._build_aksn_intelligence")
    def test_recommendations_api_response(self, mock_build):
        recommendations = [
            {
                "lead_id": 101,
                "lead_score": 75.5,
                "bucket": "Quotation Follow-up",
                "reason": "A quotation is recorded for this lead.",
                "recommended_action": "Review the quotation status.",
            }
        ]
        buckets = {
            "Quotation Follow-up": recommendations,
        }

        mock_build.return_value = {
            "available": True,
            "features": [{"lead_id": 101}],
            "training_records": 18,
            "recommendations": recommendations,
            "buckets": buckets,
        }

        response = self.client.get(
            "/sales-intelligence/lead-recommendations/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["crm"], "AKSN CRM")
        self.assertEqual(response.data["total_leads"], 1)
        self.assertEqual(response.data["recommendations"], recommendations)
        self.assertEqual(response.data["buckets"], buckets)
        mock_build.assert_called_once()

    def test_recommendations_api_requires_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get(
            "/sales-intelligence/lead-recommendations/"
        )
        self.assertIn(response.status_code, [401, 403])
