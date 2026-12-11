"""Makes a plain one-page PDF standing in for a drug sale licence certificate.

Only seed.py uses it, so the demo pharmacies have a certificate for the admin to open and
check. Every page says clearly that it is a sample and not a real licence.
"""

import uuid

from app.config import settings
from app.prescriptions import LICENCE_FOLDER


def pdf_text(value):
    # Brackets and backslashes have a meaning inside PDF strings
    return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_pdf(lines):
    """lines is a list of (font size, text), drawn top to bottom."""
    commands = ["BT", "72 760 Td"]
    for index, (size, value) in enumerate(lines):
        if index:
            commands.append(f"0 -{size + 14} Td")
        commands.append(f"/F1 {size} Tf ({pdf_text(value)}) Tj")
    commands.append("ET")
    stream = "\n".join(commands).encode("latin-1")

    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref_at = len(pdf)
    pdf += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        pdf += f"{offset:010d} 00000 n \n".encode()
    pdf += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_at}\n%%EOF\n"
    ).encode()
    return bytes(pdf)


def save_sample_licence(pharmacy_name, licence_number, address, expires_on):
    """Writes the sample certificate and returns the path to store on the pharmacy."""
    content = build_pdf(
        [
            (11, "SAMPLE FOR THE MEDCONNECT DEMO - NOT A REAL LICENCE"),
            (20, "Drug Sale Licence (Retail)"),
            (13, f"Pharmacy: {pharmacy_name}"),
            (13, f"Address: {address}"),
            (13, f"Licence number: {licence_number}"),
            (13, f"Valid until: {expires_on.strftime('%d %B %Y')}"),
        ]
    )
    folder = settings.upload_path / LICENCE_FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.pdf"
    (folder / name).write_bytes(content)
    return f"{LICENCE_FOLDER}/{name}"
