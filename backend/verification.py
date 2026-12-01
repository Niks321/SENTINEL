"""Real SMS (Semaphore PH) and Email (Resend) OTP verification helpers."""

from __future__ import annotations

import json
import os
import pathlib
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request


def _read_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if value:
        return value
    env_path = pathlib.Path(__file__).resolve().parent.parent / ".env"
    if env_path.is_file():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == name:
                return v.strip().strip('"').strip("'")
    return ""

_OTP_TTL_SECONDS = 600
_lock = threading.Lock()
_sms_codes: dict[str, tuple[str, float]] = {}
_email_codes: dict[str, tuple[str, float]] = {}


def _generate_code() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def send_sms_otp(phone: str) -> None:
    api_key = _read_env("SEMAPHORE_API_KEY")
    if not api_key:
        raise RuntimeError("SEMAPHORE_API_KEY is not configured on the backend.")
    sender_name = _read_env("SEMAPHORE_SENDER_NAME")
    # Semaphore PH accepts 09XXXXXXXXX or 639XXXXXXXXX cleanly.
    clean_phone = f"0{phone[3:]}" if phone.startswith("+639") else phone
    code = _generate_code()
    form_fields: dict[str, str] = {
        "apikey": api_key,
        "number": clean_phone,
        "message": f"SENTINEL verification code: {code}. Valid for 10 minutes.",
    }
    if sender_name:
        form_fields["sendername"] = sender_name
    data = urllib.parse.urlencode(form_fields).encode("utf-8")
    req = urllib.request.Request("https://api.semaphore.co/api/v4/messages", data=data, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            if resp.status >= 400:
                raise RuntimeError(f"Semaphore SMS API returned {resp.status}.")
    except urllib.error.URLError as err:
        raise RuntimeError(f"Could not reach Semaphore SMS API: {err.reason}") from None

    with _lock:
        _sms_codes[phone] = (code, time.monotonic() + _OTP_TTL_SECONDS)


def verify_sms_otp(phone: str, code: str) -> bool:
    with _lock:
        entry = _sms_codes.get(phone)
        if not entry:
            return False
        expected, expires_at = entry
        if time.monotonic() > expires_at:
            _sms_codes.pop(phone, None)
            return False
        if expected != code.strip():
            return False
        _sms_codes.pop(phone, None)
        return True


def send_email_otp(email: str) -> None:
    api_key = _read_env("RESEND_API_KEY")
    if not api_key:
        raise RuntimeError("RESEND_API_KEY is not configured on the backend.")
    from_email = _read_env("RESEND_FROM_EMAIL") or "SENTINEL <onboarding@resend.dev>"
    code = _generate_code()
    payload = json.dumps({
        "from": from_email,
        "to": [email],
        "subject": "SENTINEL Verification Code",
        "text": f"Your SENTINEL verification code is {code}. It expires in 10 minutes.",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            if resp.status >= 400:
                raise RuntimeError(f"Resend Email API returned {resp.status}.")
    except urllib.error.URLError as err:
        raise RuntimeError(f"Could not reach Resend Email API: {err.reason}") from None

    with _lock:
        _email_codes[email.lower()] = (code, time.monotonic() + _OTP_TTL_SECONDS)


def verify_email_otp(email: str, code: str) -> bool:
    key = email.strip().lower()
    with _lock:
        entry = _email_codes.get(key)
        if not entry:
            return False
        expected, expires_at = entry
        if time.monotonic() > expires_at:
            _email_codes.pop(key, None)
            return False
        if expected != code.strip():
            return False
        _email_codes.pop(key, None)
        return True
