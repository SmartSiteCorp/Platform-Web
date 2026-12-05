"""Verify the bundled reference PDFs with PyMuPDF and OpenCV ArUco/AprilTag."""
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
import pymupdf

ROOT = Path(__file__).parent / "phase-1-reference"


def verify_page(page, marker, detector):
    spatial = marker["spatial"]
    pattern = spatial["pattern"]
    drawings = page.get_drawings()
    white = next(p["rect"] for p in drawings if p["fill"] == (1, 1, 1))
    dark = next(p["rect"] for p in drawings if p["fill"] == (0, 0, 0))
    ruler = max(
        p["rect"].width
        for p in drawings
        if p["type"] == "s" and p["rect"].height < 0.01
    )
    mm = 25.4 / 72
    assert abs(ruler * mm - 100) < 0.001
    assert abs(dark.width * mm - 1000 * spatial["symbol"]["widthMeters"]) < 0.001
    assert abs(dark.height * mm - 1000 * spatial["symbol"]["heightMeters"]) < 0.001
    assert white.contains(dark) and white.width > dark.width
    assert not page.get_images(), "Expected a vector motif"
    raster = page.get_pixmap(matrix=pymupdf.Matrix(3, 3), clip=white)
    image = np.frombuffer(raster.samples, dtype=np.uint8).reshape(
        raster.height, raster.width, raster.n
    )
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    if pattern["type"] == "qr":
        decoded, _, _ = cv2.QRCodeDetector().detectAndDecode(gray)
        assert decoded == pattern["content"], f"Wrong QR payload: {decoded}"
        print(f"QR {decoded}")
    else:
        _, ids, _ = detector.detectMarkers(gray)
        actual = [] if ids is None else ids.flatten().tolist()
        assert actual == [pattern["tagId"]], f"Wrong AprilTag ID: {actual}"
        print(f"AprilTag tag36h11 {actual[0]}")


def main():
    fixture = json.loads((ROOT / "reference.json").read_text(encoding="utf-8"))
    assert hashlib.sha256((ROOT / "reference.ifc").read_bytes()).hexdigest() == fixture[
        "revision"
    ]["fileSha256"]
    detector = cv2.aruco.ArucoDetector(
        cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11)
    )
    markers = fixture["markers"]
    for filename, placements in [
        ("qr.pdf", markers[:1]),
        ("apriltag.pdf", markers[1:]),
        ("installation.pdf", markers),
    ]:
        with pymupdf.open(ROOT / filename) as pdf:
            assert len(pdf) == 2 * len(placements)
            for index, marker in enumerate(placements):
                print(filename, end=": ")
                sheet = pdf[2 * index].get_text()
                assert marker["markerId"] in sheet
                angle = "15.00" if marker["spatial"]["pattern"]["type"] == "qr" else "-23.00"
                assert f"{angle}°" in sheet, f"Rotation absente de {filename}"
                verify_page(pdf[2 * index + 1], marker, detector)


if __name__ == "__main__":
    main()
