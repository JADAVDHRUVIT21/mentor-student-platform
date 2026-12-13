import os

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault(
    "APP_ENV",
    "testing",
)

os.environ.setdefault(
    "DEBUG",
    "false",
)

from app.main import app  # noqa: E402


@pytest.fixture
def client():

    with TestClient(app) as test_client:
        yield test_client
