import pytest


@pytest.mark.integration
def test_live_database_connection(client):

    response = client.get("/api/v1/health/database")

    assert response.status_code == 200

    data = response.json()

    assert data["database"] == "connected"
