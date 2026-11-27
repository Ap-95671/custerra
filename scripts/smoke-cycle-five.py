#!/usr/bin/env python3
"""Verify the local preview's real sandbox through all three SDKs and clean up its fixture account."""
import argparse
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPCookieProcessor, Request, build_opener

TOP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOP / "sdk/python"))
from custerra_client import CusterraClient  # noqa: E402


def smoke(base):
    parsed = urlsplit(base)
    if (parsed.scheme != "http" or parsed.hostname != "127.0.0.1" or not parsed.port
            or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment):
        raise ValueError("Use a disposable loopback preview origin")
    browser = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(path, data=None, method="GET", status=200, bearer=None, form=False):
        headers = {"Accept": "application/json"}
        if method != "GET":
            identity, _ = call("auth/csrf")
            headers[identity["headerName"]] = identity["token"]
        if bearer:
            headers["Authorization"] = "Bearer " + bearer
        if data is not None:
            headers["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
            data = (urlencode(data) if form else json.dumps(data)).encode()
        request = Request(f"{base}/api/v1/{path}", data=data, headers=headers, method=method)
        try:
            with browser.open(request, timeout=35) as response:
                raw = response.read()
                if response.status != status:
                    raise RuntimeError(f"Unexpected HTTP status {response.status}")
                return (json.loads(raw) if raw else None), response.headers
        except HTTPError as failure:
            with failure:
                if status != failure.code:
                    raise RuntimeError(f"Unexpected HTTP status {failure.code} from local preview") from None
                return None, failure.headers

    account = {"username": "smoke_" + secrets.token_hex(12), "password": secrets.token_urlsafe(36)}
    call("auth/register", account, "POST", 201)
    call("auth/login", account, "POST", 204, form=True)
    try:
        tenant, _ = call("organizations", {"name": "Disposable SDK fixture"}, "POST", 201)
        root = f"organizations/{tenant['id']}/developer"
        scopes = {"name": "SDK verification", "scopes": ["nearby", "location", "route"]}
        issued, headers = call(f"{root}/clients?environment=SANDBOX", scopes, "POST", 201)
        assert headers["Cache-Control"] == "no-store"
        key = issued["apiKey"]
        live, _ = call(f"{root}/clients", scopes, "POST", 201)
        call("b2b/hazards/nearby?latitude=28.5&longitude=77.2", status=401, bearer=key)
        call("sandbox/hazards/nearby?latitude=28.5&longitude=77.2", status=401, bearer=live["apiKey"])
        _, headers = call("sandbox/hazards/nearby?latitude=28.5&longitude=77.2", bearer=key)
        assert headers["X-Custerra-Environment"] == "SANDBOX" and headers["X-Request-ID"]
        client = CusterraClient(base, key, "sandbox")
        assert client.location(latitude=28.5, longitude=77.2)["scope"] == "SYNTHETIC_FIXTURE"
        env = os.environ | {"CUSTERRA_SDK_ORIGIN": base, "CUSTERRA_SDK_KEY": key}
        subprocess.run(["node", "--input-type=module", "-e", """
            import { CusterraClient } from './sdk/javascript/index.js';
            const client = new CusterraClient({ origin: process.env.CUSTERRA_SDK_ORIGIN,
              key: process.env.CUSTERRA_SDK_KEY, environment: 'sandbox' });
            const data = await client.route({ points: [{ latitude: 28.5, longitude: 77.2 },
              { latitude: 28.7, longitude: 77.3 }], corridorKm: 25, days: 7, minMagnitude: 4 });
            if (data.scope !== 'SYNTHETIC_FIXTURE') throw new Error('Sandbox contract');
            """], cwd=TOP, env=env, check=True)
        java_home = os.environ.get("JAVA_HOME")
        javac = str(Path(java_home) / "bin/javac") if java_home else shutil.which("javac")
        java = str(Path(java_home) / "bin/java") if java_home else shutil.which("java")
        with tempfile.TemporaryDirectory(prefix="custerra-sdk-classes-") as classes:
            sources = sorted((TOP / "sdk/java/src").rglob("*.java"))
            subprocess.run([javac, "--release", "21", "-d", classes, *map(str, sources)], check=True)
            subprocess.run([java, "-cp", classes, "com.custerra.sdk.ContractSmoke"], env=env, check=True)
        history, _ = call(f"{root}/history?environment=SANDBOX")
        assert {item["operation"] for item in history} == {"nearby", "location", "route"}
        assert len(history) == 4 and all(item["status"] == 200 for item in history)
        live_history, _ = call(f"{root}/history")
        assert not live_history
        call(f"{root}/clients/{issued['id']}?environment=SANDBOX", method="DELETE", status=204)
        call("sandbox/hazards/nearby?latitude=28.5&longitude=77.2", status=401, bearer=key)
        print("Python, JavaScript and Java SDKs verified through the local preview.")
    finally:
        call("auth/account/delete", {"password": account["password"]}, "POST", 204)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True)
    smoke(parser.parse_args().origin)
