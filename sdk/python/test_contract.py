from base64 import urlsafe_b64encode
from hashlib import sha256
import hmac
import unittest

from custerra_client import CusterraClient, verify_webhook


class ContractTests(unittest.TestCase):
    def test_credential_boundary(self):
        sandbox_key = "cst_sbx_" + "a" * 43
        CusterraClient("http://127.0.0.1:3001", sandbox_key, "sandbox")
        with self.assertRaisesRegex(ValueError, "environment"):
            CusterraClient("https://custerra.example", sandbox_key)
        with self.assertRaisesRegex(ValueError, "origin"):
            CusterraClient("http://custerra.example", sandbox_key, "sandbox")

    def test_fresh_raw_payload_and_atomic_replay(self):
        material = bytes(range(32))
        secret = urlsafe_b64encode(material).decode().rstrip("=")
        identity = "63ef38fa-cb29-47a9-b8fd-040dc3af47b4"
        timestamp = 1795760000
        body = b'{"event":"ASSET_CREATED"}'
        message = f"v1.{timestamp}.{identity}.2.".encode() + body
        headers = {
            "Custerra-Timestamp": str(timestamp),
            "Custerra-Delivery": identity,
            "Custerra-Key-Version": "2",
            "Custerra-Signature": "v1=" + hmac.new(material, message, sha256).hexdigest(),
        }
        identities = set()

        def remember(value):
            if value in identities:
                return False
            identities.add(value)
            return True

        self.assertFalse(verify_webhook(secret, headers, body + b" ", remember, timestamp))
        self.assertFalse(verify_webhook(secret, headers, body, remember, timestamp + 301))
        self.assertTrue(verify_webhook(secret, headers, body, remember, timestamp))
        self.assertFalse(verify_webhook(secret, headers, body, remember, timestamp))
