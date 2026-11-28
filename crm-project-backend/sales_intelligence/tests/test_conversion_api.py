from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class LeadConversionAPITest(APITestCase):

    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="conversion_test_user@example.com",
            password="test-password-123",
        )
        self.client.force_authenticate(user=self.user)

    @patch("sales_intelligence.views._build_aksn_intelligence")
    def test_conversion_api_response(self, mock_build):
        mock_build.return_value = {
            "available": True,
            "features": [{"lead_id": 101}, {"lead_id": 102}],
            "training_records": 18,
            "train_records": 14,
            "test_records": 4,
            "conversion_metrics": {"accuracy": 0.90},
            "conversion_outputs": [
                {
                    "lead_id": 101,
                    "conversion_probability": 0.75,
                    "conversion_prediction": 1,
                },
                {
                    "lead_id": 102,
                    "conversion_probability": 0.25,
                    "conversion_prediction": 0,
                },
            ],
        }

        response = self.client.get("/sales-intelligence/lead-conversion/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["crm"], "AKSN CRM")
        self.assertEqual(response.data["model"], "Logistic Regression")
        self.assertEqual(response.data["model_type"], "development")
        self.assertFalse(response.data["production_ready"])
        self.assertEqual(response.data["total_leads"], 2)
        self.assertEqual(len(response.data["predictions"]), 2)
        mock_build.assert_called_once()

    @patch("sales_intelligence.views._build_aksn_intelligence")
    def test_conversion_api_when_model_unavailable(self, mock_build):
        mock_build.return_value = {
            "available": False,
            "features": [{"lead_id": 101}],
            "message": "Insufficient verified AKSN training data.",
        }

        response = self.client.get("/sales-intelligence/lead-conversion/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["crm"], "AKSN CRM")
        self.assertEqual(response.data["status"], "model_unavailable")
        self.assertEqual(response.data["predictions"], [])
        mock_build.assert_called_once()

    def test_conversion_api_requires_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get("/sales-intelligence/lead-conversion/")
        self.assertIn(response.status_code, [401, 403])
