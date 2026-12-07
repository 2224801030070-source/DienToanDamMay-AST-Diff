import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Use isolated temporary SQLite DB for API integration tests
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"

from app.core.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    try:
        os.unlink(_tmp_db.name)
    except OSError:
        pass


client = TestClient(app)


def test_health_and_settings():
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["database"] == "connected"
    assert all(body["parsers"].values())

    s = client.get("/api/settings/info")
    assert s.status_code == 200
    assert set(s.json()["supported_languages"]) == {"c", "cpp", "java", "javascript", "python"}


def test_compare_and_history_flow():
    resp = client.post(
        "/api/compare",
        json={
            "language": "python",
            "title": "Integration Format Test",
            "original_code": "def f(x):\n    return x+1\n",
            "modified_code": "def f( x ):\n    return   x + 1\n",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["classification"] == "PURE_FORMATTING"
    assert data["analysis_id"] is not None

    hist = client.get("/api/history")
    assert hist.status_code == 200
    assert hist.json()["total"] >= 1

    detail = client.get(f"/api/history/{data['analysis_id']}")
    assert detail.status_code == 200
    assert detail.json()["original_root_hash"] == data["original_root_hash"]


def test_upload_rejects_disallowed_extension():
    resp = client.post(
        "/api/compare/upload",
        files={
            "original_file": ("bad.exe", b"binary", "application/octet-stream"),
            "modified_file": ("bad2.exe", b"binary", "application/octet-stream"),
        },
    )
    assert resp.status_code == 400


def test_dataset_generate_and_evaluation_flow():
    gen = client.post(
        "/api/dataset/generate",
        json={"language": "python", "count_per_category": 3, "include_comment_and_logic": True, "split": "test"},
    )
    assert gen.status_code == 200
    assert gen.json()["generated_count"] >= 6

    ds = client.get("/api/dataset")
    assert ds.status_code == 200
    assert ds.json()["total"] >= 6
    assert ds.json()["target_total"] == 1000

    ev = client.post("/api/evaluation/run", json={"run_name": "PyTest Run", "dataset_split": "test"})
    assert ev.status_code == 200
    ev_body = ev.json()
    assert ev_body["total_samples"] >= 6
    assert ev_body["accuracy"] >= 90.0

    dash = client.get("/api/dashboard/stats")
    assert dash.status_code == 200
    assert dash.json()["system_accuracy"] == ev_body["accuracy"]

