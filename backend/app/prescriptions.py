"""Saving and serving private uploads: prescriptions and drug sale licence certificates.

Files are stored under settings.upload_path with a random name, and the row keeps the path
relative to that folder. They are never served from a public URL: a prescription only to the
patient who ordered and the pharmacy handling the order, a licence only to its pharmacy and
the admin team.
"""

import uuid

from fastapi import HTTPException
from fastapi.responses import FileResponse

from app.config import settings
from app.constants import PRESCRIPTION_MAX_BYTES

FOLDER = "prescriptions"
LICENCE_FOLDER = "licences"

# The file's first bytes say what it really is, whatever its name claims
FILE_TYPES = [
    (b"\xff\xd8\xff", ".jpg", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", ".png", "image/png"),
    (b"%PDF-", ".pdf", "application/pdf"),
]
MEDIA_TYPES = {extension: media_type for _, extension, media_type in FILE_TYPES}

WRONG_FILE = "Please upload the {what} as a JPG, PNG or PDF file up to 5 MB"


def save_private_file(upload, folder_name, what):
    """Checks an uploaded file and saves it. Returns the path to store on the row."""
    wrong_file = WRONG_FILE.format(what=what)
    content = upload.file.read(PRESCRIPTION_MAX_BYTES + 1)
    if not content or len(content) > PRESCRIPTION_MAX_BYTES:
        raise HTTPException(status_code=400, detail=wrong_file)

    extension = next(
        (extension for magic, extension, _ in FILE_TYPES if content.startswith(magic)), None
    )
    if extension is None:
        raise HTTPException(status_code=400, detail=wrong_file)

    folder = settings.upload_path / folder_name
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{extension}"
    (folder / name).write_bytes(content)
    return f"{folder_name}/{name}"


def delete_private_file(relative_path):
    # Used when a file is replaced, or a request fails after its file was saved
    if relative_path:
        (settings.upload_path / relative_path).unlink(missing_ok=True)


def private_file_response(relative_path, download_name, what):
    if relative_path is None:
        raise HTTPException(status_code=404, detail=f"No {what} has been uploaded")
    path = settings.upload_path / relative_path
    if not path.is_file():
        raise HTTPException(status_code=404, detail=f"The {what} file could not be found")
    return FileResponse(
        path,
        media_type=MEDIA_TYPES.get(path.suffix, "application/octet-stream"),
        filename=f"{download_name}{path.suffix}",
        # Opens in the browser instead of downloading
        content_disposition_type="inline",
    )


def save_prescription(upload):
    return save_private_file(upload, FOLDER, "prescription")


def delete_prescription(relative_path):
    delete_private_file(relative_path)


def prescription_response(order):
    if order.prescription_path is None:
        raise HTTPException(status_code=404, detail="This order has no prescription")
    return private_file_response(
        order.prescription_path, f"prescription-order-{order.id}", "prescription"
    )


def save_licence(upload):
    return save_private_file(upload, LICENCE_FOLDER, "licence certificate")


def licence_response(profile):
    return private_file_response(
        profile.license_scan_path, f"licence-pharmacy-{profile.id}", "licence certificate"
    )
