import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from backend.main import require_responder


class ResponderAuthorizationTests(unittest.TestCase):
    def credentials(self):
        return HTTPAuthorizationCredentials(scheme="Bearer", credentials="test-token")

    @patch("backend.main.auth.verify_id_token")
    def test_verified_responder_claim_is_authorized(self, verify_token):
        verify_token.return_value = {
            "uid": "responder-uid",
            "email": "responder@example.test",
            "email_verified": True,
            "responder": True,
        }
        self.assertEqual(require_responder(self.credentials())["uid"], "responder-uid")
        verify_token.assert_called_once_with("test-token", check_revoked=True)

    @patch("backend.main.auth.verify_id_token")
    def test_unverified_responder_claim_is_denied(self, verify_token):
        verify_token.return_value = {"uid": "unverified", "email_verified": False, "responder": True}
        with self.assertRaises(HTTPException) as error:
            require_responder(self.credentials())
        self.assertEqual(error.exception.status_code, 403)

    @patch("backend.main.auth.verify_id_token")
    def test_citizen_is_denied_even_if_email_matches_former_admin(self, verify_token):
        verify_token.return_value = {
            "uid": "citizen", "email": "admin@example.com",
            "email_verified": True,
        }
        with self.assertRaises(HTTPException) as error:
            require_responder(self.credentials())
        self.assertEqual(error.exception.status_code, 403)

    @patch("backend.main.auth.verify_id_token")
    def test_invalid_token_is_denied(self, verify_token):
        verify_token.side_effect = ValueError("invalid token")
        with self.assertRaises(HTTPException) as error:
            require_responder(self.credentials())
        self.assertEqual(error.exception.status_code, 401)


if __name__ == "__main__":
    unittest.main()
