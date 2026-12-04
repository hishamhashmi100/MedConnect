"""Saving and removing optional photos: profile photos and medicine photos.

Unlike prescriptions these are not private, so they live in their own "images" folder, which is
served publicly under /media. Prescriptions are kept outside it and are never reachable there.
"""

import uuid

from fastapi import HTTPException

from app.config import settings
from app.constants import IMAGE_MAX_BYTES

MEDIA_URL = "/media"

# The file's first bytes say what it really is, whatever its name claims
IMAGE_TYPES = [
    (b"\xff\xd8\xff", ".jpg"),
    (b"\x89PNG\r\n\x1a\n", ".png"),
]

WRONG_IMAGE = "Please choose a JPG, PNG or WebP image up to 2 MB"


def images_path():
    return settings.upload_path / "images"


def image_url(relative_path):
    # Empty when no photo was added, so the page shows its usual placeholder
    return f"{MEDIA_URL}/{relative_path}" if relative_path else None


def image_extension(content):
    for magic, extension in IMAGE_TYPES:
        if content.startswith(magic):
            return extension
    # WebP files start with RIFF, then the size, then WEBP
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return ".webp"
    return None


def save_image(upload, folder):
    """Checks an uploaded image and saves it. Returns the path to store, e.g. avatars/ab12.jpg"""
    content = upload.file.read(IMAGE_MAX_BYTES + 1)
    if not content or len(content) > IMAGE_MAX_BYTES:
        raise HTTPException(status_code=400, detail=WRONG_IMAGE)
    extension = image_extension(content)
    if extension is None:
        raise HTTPException(status_code=400, detail=WRONG_IMAGE)

    target = images_path() / folder
    target.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{extension}"
    (target / name).write_bytes(content)
    return f"{folder}/{name}"


def delete_image(relative_path):
    if relative_path:
        (images_path() / relative_path).unlink(missing_ok=True)


def replace_image(db, row, field, upload, folder):
    """Saves a new photo on row.field, removing the old file only once the change is saved."""
    old = getattr(row, field)
    new = save_image(upload, folder)
    setattr(row, field, new)
    try:
        db.commit()
    except Exception:
        delete_image(new)
        raise
    delete_image(old)


def remove_image(db, row, field):
    old = getattr(row, field)
    setattr(row, field, None)
    db.commit()
    delete_image(old)
