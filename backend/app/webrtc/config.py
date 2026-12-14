import base64
import hashlib
import hmac
import os
import time

from datetime import datetime, timezone
from uuid import UUID

from app.webrtc.constants import (
    WEBRTC_ENABLED,
    WEBRTC_VIDEO_ENABLED,
    WEBRTC_AUDIO_ENABLED,
    WEBRTC_SCREEN_SHARING_ENABLED,
    WEBRTC_DEFAULT_STUN_SERVERS,
    WEBRTC_TURN_ENABLED,
    WEBRTC_TURN_CREDENTIAL_TTL_SECONDS,
    WEBRTC_ICE_CANDIDATE_POOL_SIZE,
    WebRTCICETransportPolicy,
)

from app.webrtc.schemas import (
    WebRTCICEServer,
    WebRTCConfigurationResponse,
)


# ==========================================
# WebRTC Configuration Error
# ==========================================

class WebRTCConfigurationError(RuntimeError):
    pass


# ==========================================
# WebRTC Configuration Service
# ==========================================

class WebRTCConfigurationService:

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Environment Configuration
    # ======================================

    @staticmethod
    def get_environment_flag(
        name: str,
        default: bool = False,
    ) -> bool:

        value = os.getenv(name)

        if value is None:
            return default

        normalized = value.strip().lower()

        if normalized in {"true", "1", "yes", "on"}:
            return True

        if normalized in {"false", "0", "no", "off"}:
            return False

        raise WebRTCConfigurationError(
            f"Invalid boolean configuration: {name}"
        )

    @staticmethod
    def get_environment_urls(
        name: str,
        defaults: tuple[str, ...] = (),
    ) -> list[str]:

        value = os.getenv(name)

        if value is None:
            return list(defaults)

        urls = [
            url.strip()
            for url in value.split(",")
            if url.strip()
        ]

        return list(dict.fromkeys(urls))

    # ======================================
    # STUN Configuration
    # ======================================

    def get_stun_servers(self) -> list[WebRTCICEServer]:

        urls = self.get_environment_urls(
            "WEBRTC_STUN_URLS",
            WEBRTC_DEFAULT_STUN_SERVERS,
        )

        if not urls:
            return []

        if any(
            not url.startswith(("stun:", "stuns:"))
            for url in urls
        ):
            raise WebRTCConfigurationError(
                "Invalid STUN server configuration."
            )

        return [
            WebRTCICEServer(urls=urls)
        ]

    # ======================================
    # TURN Configuration
    # ======================================

    def is_turn_enabled(self) -> bool:

        return self.get_environment_flag(
            "WEBRTC_TURN_ENABLED",
            WEBRTC_TURN_ENABLED,
        )

    def get_turn_credential_ttl(self) -> int:

        value = os.getenv(
            "WEBRTC_TURN_CREDENTIAL_TTL_SECONDS",
            str(WEBRTC_TURN_CREDENTIAL_TTL_SECONDS),
        )

        try:
            ttl = int(value)

        except ValueError as exc:
            raise WebRTCConfigurationError(
                "Invalid TURN credential lifetime."
            ) from exc

        if not 300 <= ttl <= 86400:
            raise WebRTCConfigurationError(
                "TURN credential lifetime must be "
                "between 300 and 86400 seconds."
            )

        return ttl

    # ======================================
    # Temporary TURN Credentials
    # ======================================

    def generate_turn_credentials(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> tuple[str, str, datetime]:

        secret = os.getenv(
            "WEBRTC_TURN_SHARED_SECRET",
            "",
        )

        if not secret.strip():
            raise WebRTCConfigurationError(
                "TURN shared secret is not configured."
            )

        expires_at = (
            int(time.time())
            + self.get_turn_credential_ttl()
        )

        username = (
            f"{expires_at}:{session_id}:{user_id}"
        )

        digest = hmac.new(
            secret.encode("utf-8"),
            username.encode("utf-8"),
            hashlib.sha1,
        ).digest()

        credential = base64.b64encode(
            digest
        ).decode("ascii")

        expiration = datetime.fromtimestamp(
            expires_at,
            tz=timezone.utc,
        )

        return username, credential, expiration

    # ======================================
    # TURN ICE Servers
    # ======================================

    def get_turn_servers(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> tuple[
        list[WebRTCICEServer],
        datetime | None,
    ]:

        if not self.is_turn_enabled():
            return [], None

        urls = self.get_environment_urls(
            "WEBRTC_TURN_URLS"
        )

        if not urls:
            raise WebRTCConfigurationError(
                "TURN server URLs are not configured."
            )

        if any(
            not url.startswith(("turn:", "turns:"))
            for url in urls
        ):
            raise WebRTCConfigurationError(
                "Invalid TURN server configuration."
            )

        username, credential, expires_at = (
            self.generate_turn_credentials(
                session_id=session_id,
                user_id=user_id,
            )
        )

        servers = [
            WebRTCICEServer(
                urls=urls,
                username=username,
                credential=credential,
            )
        ]

        return servers, expires_at

    # ======================================
    # ICE Transport Policy
    # ======================================

    def get_ice_transport_policy(
        self,
    ) -> WebRTCICETransportPolicy:

        value = os.getenv(
            "WEBRTC_ICE_TRANSPORT_POLICY",
            WebRTCICETransportPolicy.ALL.value,
        ).strip().lower()

        try:
            policy = WebRTCICETransportPolicy(value)

        except ValueError as exc:
            raise WebRTCConfigurationError(
                "Invalid ICE transport policy."
            ) from exc

        if (
            policy == WebRTCICETransportPolicy.RELAY
            and not self.is_turn_enabled()
        ):
            raise WebRTCConfigurationError(
                "Relay-only policy requires TURN."
            )

        return policy

    # ======================================
    # Complete WebRTC Configuration
    # ======================================

    def get_configuration(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> WebRTCConfigurationResponse:

        if not WEBRTC_ENABLED:

            return WebRTCConfigurationResponse(
                session_id=session_id,
                enabled=False,
                video_enabled=False,
                audio_enabled=False,
                screen_sharing_enabled=False,
                ice_servers=[],
                ice_candidate_pool_size=0,
                server_time=self.get_current_time(),
            )

        stun_servers = self.get_stun_servers()

        turn_servers, expires_at = (
            self.get_turn_servers(
                session_id=session_id,
                user_id=user_id,
            )
        )

        ice_servers = [
            *stun_servers,
            *turn_servers,
        ]

        if not ice_servers:
            raise WebRTCConfigurationError(
                "No ICE servers are configured."
            )

        return WebRTCConfigurationResponse(
            session_id=session_id,
            enabled=True,
            video_enabled=WEBRTC_VIDEO_ENABLED,
            audio_enabled=WEBRTC_AUDIO_ENABLED,
            screen_sharing_enabled=(
                WEBRTC_SCREEN_SHARING_ENABLED
            ),
            ice_servers=ice_servers,
            ice_transport_policy=(
                self.get_ice_transport_policy()
            ),
            ice_candidate_pool_size=(
                WEBRTC_ICE_CANDIDATE_POOL_SIZE
            ),
            credentials_expires_at=expires_at,
            server_time=self.get_current_time(),
        )


# ==========================================
# Global Configuration Service
# ==========================================

webrtc_configuration_service = (
    WebRTCConfigurationService()
)