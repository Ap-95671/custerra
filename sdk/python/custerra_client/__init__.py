"""Custerra API v1 client, using the Python standard library."""
import base64
import hashlib
import hmac
import json
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener


class CusterraError(Exception):
    def __init__(self, status, retry_after):
        super().__init__(f"Custerra request failed (HTTP {status})")
        self.status = status
        self.retry_after = retry_after


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


class CusterraClient:
    def __init__(self, origin, key, environment="live"):
        url = urlsplit(origin)
        if (not url.hostname or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment
                or not (url.scheme == "https" or url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1", "::1"))):
            raise ValueError("Supply an HTTPS origin or a local loopback origin")
        prefix = {"live": "cst_", "sandbox": "cst_sbx_"}.get(environment)
        if not prefix or not re.fullmatch(prefix + r"[A-Za-z0-9_-]{43}", key):
            raise ValueError("Key and environment do not match")
        self._base = f"{url.scheme}://{url.netloc}/api/v1/" + ("sandbox" if environment == "sandbox" else "b2b")
        self._key = key
        self._opener = build_opener(NoRedirect)

    def nearby(self, **query):
        return self._request("/hazards/nearby?" + urlencode(query))

    def location(self, **query):
        return self._request("/risk/location?" + urlencode(query))

    def route(self, payload):
        return self._request("/risk/route", payload)

    def _request(self, path, payload=None):
        headers = {"Authorization": "Bearer " + self._key, "Accept": "application/json"}
        data = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(payload, allow_nan=False).encode("utf8")
        try:
            with self._opener.open(Request(self._base + path, data=data, headers=headers), timeout=15) as response:
                raw = response.read(1_048_577)
        except HTTPError as error:
            with error:
                raise CusterraError(error.code, error.headers.get("Retry-After")) from None
        if len(raw) > 1_048_576:
            raise ValueError("Response exceeded the client limit")
        return json.loads(raw)


def verify_webhook(secret, headers, raw_body, remember, now=None):
    """Verify raw bytes, then call an atomic, receiver-owned idempotency store."""
    headers = {key.lower(): value for key, value in headers.items()}
    timestamp = headers.get("custerra-timestamp", "")
    delivery = headers.get("custerra-delivery", "")
    version = headers.get("custerra-key-version", "")
    signature = headers.get("custerra-signature", "")
    if not isinstance(raw_body, bytes) or len(raw_body) > 4096 or not re.fullmatch(r"[A-Za-z0-9_-]{43}", secret):
        return False
    if (not re.fullmatch(r"[0-9]{10}", timestamp) or not re.fullmatch(r"[1-9][0-9]{0,9}", version)
            or not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", delivery)
            or not re.fullmatch(r"v1=[0-9a-f]{64}", signature) or abs(int(timestamp) - (time.time() if now is None else now)) > 300):
        return False
    message = f"v1.{timestamp}.{delivery}.{version}.".encode("ascii") + raw_body
    expected = "v1=" + hmac.new(base64.urlsafe_b64decode(secret + "="), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature) and remember(delivery) is True
