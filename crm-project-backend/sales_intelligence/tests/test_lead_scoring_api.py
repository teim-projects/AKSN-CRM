from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class LeadScoringAPITest(APITestCase):

    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="scoring_test_user@example.com",
            password="test-password-123",
        )
        self.client.force_authenticate(user=self.user)

    @patch("sales_intelligence.views._build_aksn_intelligence")
    def test_lead_scoring_api_response(self, mock_build):
        scored = [
            {"lead_id": 101, "lead_score": 75.5},
            {"lead_id": 102, "lead_score": 32.0},
        ]

        mock_build.return_value = {
            "available": True,
            "features": scored,
            "training_records": 18,
            "train_records": 14,
            "test_records": 4,
            "scoring_metrics": {"accuracy": 0.90},
            "scored_records": scored,
        }

        response = self.client.get("/sales-intelligence/lead-scoring/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["crm"], "AKSN CRM")
        self.assertEqual(response.data["model"], "Random Forest Classifier")
        self.assertEqual(response.data["model_type"], "development")
        self.assertFalse(response.data["production_ready"])
        self.assertEqual(response.data["total_leads"], 2)
        self.assertEqual(response.data["leads"], scored)
        mock_build.assert_called_once()

    def test_lead_scoring_api_requires_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get("/sales-intelligence/lead-scoring/")
        self.assertIn(response.status_code, [401, 403])
