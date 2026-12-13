from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["healthy"]

    application: str

    version: str

    environment: str

    timestamp: datetime


class DatabaseHealthResponse(BaseModel):
    status: Literal["healthy", "unhealthy"]

    database: Literal["connected", "disconnected"]


timestamp: datetime
