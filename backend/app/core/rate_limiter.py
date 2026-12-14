
from slowapi import Limiter
from slowapi.util import get_remote_address


# ==========================================
# Authentication Rate Limits
# ==========================================

class AuthRateLimits:

    REGISTER = "5/minute"

    LOGIN = "10/minute"

    FORGOT_PASSWORD = "3/minute"

    RESET_PASSWORD = "5/minute"

    CHANGE_PASSWORD = "5/minute"

    REFRESH_TOKEN = "30/minute"

    LOGOUT = "20/minute"

    CURRENT_USER = "60/minute"


# ==========================================
# Global Rate Limiter
# ==========================================

limiter = Limiter(
    key_func=get_remote_address,
    storage_uri="memory://",
    strategy="fixed-window",
    default_limits=[],
    headers_enabled=False,
    swallow_errors=False,
)
