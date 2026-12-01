import os


def development_email_confirmation_enabled() -> bool:
    value = os.getenv("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION", "false").lower()
    if value not in {"true", "false"}:
        raise ValueError("ENABLE_DEVELOPMENT_EMAIL_CONFIRMATION must be true or false")
    return value == "true"


def jwt_signing_key() -> str:
    key = os.getenv("AUTH_JWT_SECRET")
    if not key or len(key.encode("utf-8")) < 32:
        raise RuntimeError("AUTH_JWT_SECRET must be set to a secret of at least 32 bytes")
    return key
