from unittest.mock import AsyncMock


def test_root_endpoint(client):

    response = client.get("/")

    assert response.status_code == 200

    data = response.json()

    assert data["success"] is True
    assert data["status"] == "running"


def test_application_health(client):

    response = client.get("/api/v1/health")

    assert response.status_code == 200

    data = response.json()

    assert data["status"] == "healthy"
    assert data["version"] == "1.0.0"
    assert "timestamp" in data


def test_database_health_success(
    client,
    monkeypatch,
):

    monkeypatch.setattr(
        "app.api.v1.health.check_database_connection",
        AsyncMock(return_value=True),
    )

    response = client.get("/api/v1/health/database")

    assert response.status_code == 200

    data = response.json()

    assert data["status"] == "healthy"
    assert data["database"] == "connected"


def test_database_health_failure(
    client,
    monkeypatch,
):

    monkeypatch.setattr(
        "app.api.v1.health.check_database_connection",
        AsyncMock(side_effect=ConnectionError("Database unavailable")),
    )

    response = client.get("/api/v1/health/database")

    assert response.status_code == 503

    data = response.json()

    assert data["status"] == "unhealthy"
    assert data["database"] == "disconnected"


def test_not_found_error(client):

    response = client.get("/invalid-endpoint")

    assert response.status_code == 404

    data = response.json()

    assert data["success"] is False

    assert data["error"]["code"] == "HTTP_404"
