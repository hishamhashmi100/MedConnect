"""Drug sale licence certificate: the pharmacy uploads a scan, the admin checks it and approves."""

from datetime import date, timedelta

from conftest import PDF_FILE, PNG_FILE, auth, make_pharmacy, make_user

from app.config import settings

NEXT_YEAR = (date.today() + timedelta(days=365)).isoformat()


def upload(client, pharmacy, content=PDF_FILE, expires_on=NEXT_YEAR, name="licence.pdf"):
    return client.put(
        "/api/pharmacy/licence",
        files={"scan": (name, content)},
        data={"expires_on": expires_on},
        headers=auth(pharmacy),
    )


def test_pharmacy_uploads_licence_and_admin_approves(client, db):
    admin = make_user(db, "admin", "admin@example.com")
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", status="pending")

    # Nothing to check yet, so the admin can't approve
    blocked = client.post(f"/api/admin/pharmacies/{profile.id}/approve", headers=auth(admin))
    assert blocked.status_code == 400
    assert "licence certificate" in blocked.json()["detail"]

    saved = upload(client, pharmacy)
    assert saved.status_code == 200
    assert saved.json()["has_license_scan"] is True
    assert saved.json()["license_expires_on"] == NEXT_YEAR
    assert saved.json()["license_expired"] is False

    queued = client.get("/api/admin/pharmacies", headers=auth(admin)).json()
    assert queued[0]["has_license_scan"] is True

    # The admin opens the scan; it is served inline and never from a public link
    scan = client.get(f"/api/admin/pharmacies/{profile.id}/licence", headers=auth(admin))
    assert scan.status_code == 200
    assert scan.content == PDF_FILE
    assert scan.headers["content-type"] == "application/pdf"
    assert scan.headers["content-disposition"].startswith("inline")

    approved = client.post(f"/api/admin/pharmacies/{profile.id}/approve", headers=auth(admin))
    assert approved.status_code == 200
    assert approved.json()["approval_status"] == "approved"


def test_pharmacy_sees_its_own_licence(client, db):
    pharmacy, _ = make_pharmacy(db, "store@example.com", "DSL-1001", status="pending")
    missing = client.get("/api/pharmacy/licence", headers=auth(pharmacy))
    assert missing.status_code == 404

    upload(client, pharmacy, content=PNG_FILE, name="licence.png")
    scan = client.get("/api/pharmacy/licence", headers=auth(pharmacy))
    assert scan.status_code == 200
    assert scan.content == PNG_FILE


def test_only_admins_open_a_pharmacys_licence(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", status="pending")
    other, _ = make_pharmacy(db, "other@example.com", "DSL-2002")
    upload(client, pharmacy)

    for user in (patient, other):
        response = client.get(f"/api/admin/pharmacies/{profile.id}/licence", headers=auth(user))
        assert response.status_code == 403
    # Nor is it anywhere under the public /media folder
    assert client.get(f"/media/{profile.license_scan_path}").status_code == 404


def test_expired_or_wrong_licence_files_are_refused(client, db):
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", status="pending")

    expired = upload(client, pharmacy, expires_on=date.today().isoformat())
    assert expired.status_code == 400
    assert "expired" in expired.json()["detail"]

    not_a_scan = upload(client, pharmacy, content=b"hello", name="licence.txt")
    assert not_a_scan.status_code == 400
    assert "JPG, PNG or PDF" in not_a_scan.json()["detail"]

    db.refresh(profile)
    assert profile.license_scan_path is None


def test_licence_that_expires_while_waiting_cant_be_approved(client, db):
    admin = make_user(db, "admin", "admin@example.com")
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", status="pending")
    upload(client, pharmacy)
    db.refresh(profile)
    profile.license_expires_on = date.today() - timedelta(days=1)
    db.commit()

    listed = client.get("/api/admin/pharmacies", headers=auth(admin)).json()
    assert listed[0]["license_expired"] is True
    response = client.post(f"/api/admin/pharmacies/{profile.id}/approve", headers=auth(admin))
    assert response.status_code == 400
    assert "expired" in response.json()["detail"]


def test_new_licence_goes_back_for_review_and_replaces_the_old_file(client, db):
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001")
    upload(client, pharmacy)
    db.refresh(profile)
    first_file = settings.upload_path / profile.license_scan_path
    assert first_file.is_file()

    # Approved again by hand, then the pharmacy uploads its renewed licence
    profile.approval_status = "approved"
    db.commit()
    renewed = upload(client, pharmacy, content=PNG_FILE, name="renewed.png")

    assert renewed.json()["approval_status"] == "pending"
    assert not first_file.exists()
