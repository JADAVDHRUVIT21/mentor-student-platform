
import logging
import warnings

from io import BytesIO
from uuid import UUID, uuid4
from urllib.parse import quote, urlsplit

import httpx

from fastapi import (
    HTTPException,
    UploadFile,
    status,
)

from PIL import (
    Image,
    ImageOps,
    UnidentifiedImageError,
)

from starlette.concurrency import run_in_threadpool

from app.core.config import settings


logger = logging.getLogger(__name__)


# ==========================================
# Supabase Storage Service
# ==========================================

class StorageService:

    IMAGE_FORMATS = {
        "JPEG": "image/jpeg",
        "PNG": "image/png",
        "WEBP": "image/webp",
    }

    # ==========================================
    # Storage Configuration Validation
    # ==========================================

    @staticmethod
    def validate_configuration() -> None:

        if not settings.is_storage_configured:

            logger.error(
                "Supabase Storage is not configured."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Profile picture storage is unavailable.",
            )

        parsed_url = urlsplit(settings.SUPABASE_URL)

        if (
            parsed_url.scheme != "https"
            or not parsed_url.hostname
        ):

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Invalid storage configuration.",
            )

    # ==========================================
    # Supabase Storage Request Headers
    # ==========================================

    def get_headers(self) -> dict[str, str]:

        self.validate_configuration()

        return {
            "apikey": (
                settings.SUPABASE_SECRET_KEY
                .get_secret_value()
            ),
            "Accept": "application/json",
        }

    # ==========================================
    # Storage API Base URL
    # ==========================================

    @property
    def base_url(self) -> str:

        return settings.supabase_storage_url

    # ==========================================
    # Storage Bucket
    # ==========================================

    @property
    def bucket(self) -> str:

        return settings.SUPABASE_STORAGE_BUCKET

    # ==========================================
    # Read and Validate Uploaded File
    # ==========================================

    async def read_uploaded_file(
        self,
        file: UploadFile,
    ) -> tuple[bytes, str]:

        content_type = (
            file.content_type or ""
        ).strip().lower()

        try:

            if content_type not in (
                settings.AVATAR_ALLOWED_MIME_TYPES
            ):

                raise HTTPException(
                    status_code=(
                        status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
                    ),
                    detail=(
                        "Only JPEG, PNG and WebP "
                        "images are allowed."
                    ),
                )

            max_size = settings.avatar_max_size_bytes

            if (
                file.size is not None
                and file.size > max_size
            ):

                raise HTTPException(
                    status_code=413,
                    detail=(
                        "Profile picture must not exceed "
                        f"{settings.AVATAR_MAX_SIZE_MB} MB."
                    ),
                )

            await file.seek(0)

            chunks = []
            total_size = 0

            while True:

                chunk = await file.read(
                    64 * 1024
                )

                if not chunk:

                    break

                total_size += len(chunk)

                if total_size > max_size:

                    raise HTTPException(
                        status_code=413,
                        detail=(
                            "Profile picture must not exceed "
                            f"{settings.AVATAR_MAX_SIZE_MB} MB."
                        ),
                    )

                chunks.append(chunk)

            if total_size == 0:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Uploaded image is empty.",
                )

            return (
                b"".join(chunks),
                content_type,
            )

        finally:

            await file.close()

    # ==========================================
    # Validate Actual Image Content
    # ==========================================

    def validate_image(
        self,
        image: Image.Image,
        declared_content_type: str,
    ) -> None:

        image_format = image.format or ""

        actual_content_type = (
            self.IMAGE_FORMATS.get(image_format)
        )

        if (
            actual_content_type is None
            or actual_content_type
            not in settings.AVATAR_ALLOWED_MIME_TYPES
        ):

            raise HTTPException(
                status_code=(
                    status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
                ),
                detail="Unsupported image format.",
            )

        if actual_content_type != declared_content_type:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Uploaded image content does not "
                    "match its declared file type."
                ),
            )

        width, height = image.size

        if width <= 0 or height <= 0:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image dimensions.",
            )

        if (
            width * height
            > settings.AVATAR_MAX_IMAGE_PIXELS
        ):

            raise HTTPException(
                status_code=413,
                detail="Image resolution is too large.",
            )

        if getattr(image, "is_animated", False):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Animated profile pictures are not allowed.",
            )

    # ==========================================
    # Process and Optimize Avatar Image
    # ==========================================

    def process_image(
        self,
        image_data: bytes,
        declared_content_type: str,
    ) -> bytes:

        try:

            with warnings.catch_warnings():

                warnings.simplefilter(
                    "error",
                    Image.DecompressionBombWarning,
                )

                # Validate image structure

                with Image.open(
                    BytesIO(image_data)
                ) as image:

                    self.validate_image(
                        image=image,
                        declared_content_type=(
                            declared_content_type
                        ),
                    )

                    image.verify()

                # Reopen verified image for processing

                with Image.open(
                    BytesIO(image_data)
                ) as image:

                    self.validate_image(
                        image=image,
                        declared_content_type=(
                            declared_content_type
                        ),
                    )

                    image.load()

                    # Correct camera orientation

                    oriented_image = (
                        ImageOps.exif_transpose(image)
                    )

                    # Preserve transparency when present

                    has_transparency = (
                        "A" in oriented_image.getbands()
                        or "transparency"
                        in oriented_image.info
                    )

                    color_mode = (
                        "RGBA"
                        if has_transparency
                        else "RGB"
                    )

                    converted_image = (
                        oriented_image.convert(color_mode)
                    )

                    # Crop and resize to target dimensions

                    resized_image = ImageOps.fit(
                        converted_image,
                        settings.avatar_image_size,
                        method=Image.Resampling.LANCZOS,
                        centering=(0.5, 0.5),
                    )

                    # Create clean image without metadata

                    clean_image = Image.new(
                        color_mode,
                        resized_image.size,
                    )

                    clean_image.paste(resized_image)

                    # Convert to optimized WebP

                    output = BytesIO()

                    clean_image.save(
                        output,
                        format=settings.AVATAR_OUTPUT_FORMAT,
                        quality=settings.AVATAR_IMAGE_QUALITY,
                        method=4,
                    )

                    processed_data = output.getvalue()

                    if not processed_data:

                        raise HTTPException(
                            status_code=(
                                status.HTTP_400_BAD_REQUEST
                            ),
                            detail="Unable to process image.",
                        )

                    if (
                        len(processed_data)
                        > settings.avatar_max_size_bytes
                    ):

                        raise HTTPException(
                            status_code=413,
                            detail=(
                                "Processed image exceeds "
                                "the allowed file size."
                            ),
                        )

                    return processed_data

        except HTTPException:

            raise

        except (
            Image.DecompressionBombError,
            Image.DecompressionBombWarning,
        ) as exc:

            raise HTTPException(
                status_code=413,
                detail="Image resolution is too large.",
            ) from exc

        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
            SyntaxError,
        ) as exc:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted image file.",
            ) from exc

    # ==========================================
    # Generate Unique Avatar Object Path
    # ==========================================

    @staticmethod
    def generate_avatar_path(
        user_id: UUID,
    ) -> str:

        return (
            f"{user_id}/"
            f"{uuid4().hex}.webp"
        )

    # ==========================================
    # Validate Avatar Object Ownership
    # ==========================================

    @staticmethod
    def validate_object_path(
        user_id: UUID,
        object_path: str,
    ) -> None:

        parts = object_path.split("/")

        if len(parts) != 2:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid avatar storage path.",
            )

        owner_id, filename = parts

        if owner_id != str(user_id):

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You cannot access this avatar.",
            )

        if not filename.endswith(".webp"):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid avatar filename.",
            )

        file_id = filename.removesuffix(".webp")

        if (
            len(file_id) != 32
            or any(
                character not in "0123456789abcdef"
                for character in file_id
            )
        ):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid avatar filename.",
            )

    # ==========================================
    # Generate Public Avatar URL
    # ==========================================

    def get_public_url(
        self,
        user_id: UUID,
        object_path: str,
    ) -> str:

        self.validate_object_path(
            user_id=user_id,
            object_path=object_path,
        )

        encoded_path = quote(
            object_path,
            safe="/",
        )

        return (
            f"{self.base_url}/object/public/"
            f"{self.bucket}/{encoded_path}"
        )

    # ==========================================
    # Extract Object Path from Avatar URL
    # ==========================================

    def extract_object_path(
        self,
        user_id: UUID,
        avatar_url: str,
    ) -> str:

        expected_prefix = (
            f"{self.base_url}/object/public/"
            f"{self.bucket}/"
        )

        if not avatar_url.startswith(
            expected_prefix
        ):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid stored avatar URL.",
            )

        object_path = avatar_url[
            len(expected_prefix):
        ]

        self.validate_object_path(
            user_id=user_id,
            object_path=object_path,
        )

        return object_path

    # ==========================================
    # Upload Processed Avatar to Supabase
    # ==========================================

    async def upload_avatar(
        self,
        user_id: UUID,
        file: UploadFile,
    ) -> str:

        try:

            self.validate_configuration()

        except HTTPException:

            await file.close()

            raise

        # Read uploaded file

        image_data, content_type = (
            await self.read_uploaded_file(file)
        )

        # Process image outside the async event loop

        processed_image = await run_in_threadpool(
            self.process_image,
            image_data,
            content_type,
        )

        # Generate unique storage path

        object_path = self.generate_avatar_path(
            user_id=user_id,
        )

        encoded_path = quote(
            object_path,
            safe="/",
        )

        upload_url = (
            f"{self.base_url}/object/"
            f"{self.bucket}/{encoded_path}"
        )

        headers = self.get_headers()

        headers.update({
            "Content-Type": "image/webp",
            "Cache-Control": "max-age=31536000",
            "x-upsert": "false",
        })

        try:

            async with httpx.AsyncClient(
                timeout=httpx.Timeout(
                    30.0,
                    connect=10.0,
                ),
                follow_redirects=False,
            ) as client:

                response = await client.post(
                    upload_url,
                    headers=headers,
                    content=processed_image,
                )

        except httpx.TimeoutException as exc:

            logger.error(
                "Avatar storage upload timed out."
            )

            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Profile picture upload timed out.",
            ) from exc

        except httpx.RequestError as exc:

            logger.error(
                "Unable to connect to avatar storage."
            )

            raise HTTPException(
                status_code=(
                    status.HTTP_503_SERVICE_UNAVAILABLE
                ),
                detail="Profile picture storage is unavailable.",
            ) from exc

        if not response.is_success:

            logger.error(
                "Avatar upload failed with status %s.",
                response.status_code,
            )

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to upload profile picture.",
            )

        logger.info(
            "Avatar uploaded successfully."
        )

        return self.get_public_url(
            user_id=user_id,
            object_path=object_path,
        )

    # ==========================================
    # Delete Avatar from Supabase Storage
    # ==========================================

    async def delete_avatar(
        self,
        user_id: UUID,
        avatar_url: str,
    ) -> None:

        self.validate_configuration()

        object_path = self.extract_object_path(
            user_id=user_id,
            avatar_url=avatar_url,
        )

        delete_url = (
            f"{self.base_url}/object/"
            f"{self.bucket}"
        )

        headers = self.get_headers()

        headers["Content-Type"] = (
            "application/json"
        )

        try:

            async with httpx.AsyncClient(
                timeout=httpx.Timeout(
                    30.0,
                    connect=10.0,
                ),
                follow_redirects=False,
            ) as client:

                response = await client.request(
                    method="DELETE",
                    url=delete_url,
                    headers=headers,
                    json={
                        "prefixes": [object_path],
                    },
                )

        except httpx.TimeoutException as exc:

            logger.error(
                "Avatar deletion timed out."
            )

            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Profile picture deletion timed out.",
            ) from exc

        except httpx.RequestError as exc:

            logger.error(
                "Unable to connect to avatar storage."
            )

            raise HTTPException(
                status_code=(
                    status.HTTP_503_SERVICE_UNAVAILABLE
                ),
                detail="Profile picture storage is unavailable.",
            ) from exc

        if not response.is_success:

            logger.error(
                "Avatar deletion failed with status %s.",
                response.status_code,
            )

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to delete profile picture.",
            )

        logger.info(
            "Avatar deletion request completed."
        )


# ==========================================
# Service Instance
# ==========================================

storage_service = StorageService()