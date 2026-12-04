"""Saving and serving uploaded prescriptions.

Files are stored under settings.upload_path with a random name, and the order keeps the path
relative to that folder. They are only ever served to the patient who ordered and the
pharmacy handling the order, never from a public URL.
"""

import uuid

from fastapi import HTTPException
from fastapi.responses import FileResponse

from app.config import settings
from app.constants import PRESCRIPTION_MAX_BYTES

FOLDER = "prescriptions"

# The file's first bytes say what it really is, whatever its name claims
FILE_TYPES = [
    (b"\xff\xd8\xff", ".jpg", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", ".png", "image/png"),
    (b"%PDF-", ".pdf", "application/pdf"),
]
MEDIA_TYPES = {extension: media_type for _, extension, media_type in FILE_TYPES}

WRONG_FILE = "Please upload the prescription as a JPG, PNG or PDF file up to 5 MB"


def save_prescription(upload):
    """Checks an uploaded file and saves it. Returns the path to store on the order."""
    content = upload.file.read(PRESCRIPTION_MAX_BYTES + 1)
    if not content or len(content) > PRESCRIPTION_MAX_BYTES:
        raise HTTPException(status_code=400, detail=WRONG_FILE)

    extension = next(
        (extension for magic, extension, _ in FILE_TYPES if content.startswith(magic)), None
    )
    if extension is None:
        raise HTTPException(status_code=400, detail=WRONG_FILE)

    folder = settings.upload_path / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{extension}"
    (folder / name).write_bytes(content)
    return f"{FOLDER}/{name}"


def delete_prescription(relative_path):
    # Used when an order fails after its file was saved, so no orphan files are left
    (settings.upload_path / relative_path).unlink(missing_ok=True)


def prescription_response(order):
    if order.prescription_path is None:
        raise HTTPException(status_code=404, detail="This order has no prescription")
    path = settings.upload_path / order.prescription_path
    if not path.is_file():
        raise HTTPException(status_code=404, detail="The prescription file could not be found")
    return FileResponse(
        path,
        media_type=MEDIA_TYPES.get(path.suffix, "application/octet-stream"),
        filename=f"prescription-order-{order.id}{path.suffix}",
        # Opens in the browser instead of downloading
        content_disposition_type="inline",
    )
