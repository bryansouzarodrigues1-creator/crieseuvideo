#!/usr/bin/env python3
"""Reassemble the exact reviewed V0.6 media archive. No network required."""
import hashlib
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
media = root / "public" / "referencias"
prefix = "CrieSeuVideo_Midia_Upload_Web.zip.part"
expected = {
    "001": (26214400, "f39cd5d68790f5ad162185dedda2f25e8144a3ac"),
    "002": (26214400, "9c7a3224bb2f7b1975bec130675a161572f1178b"),
    "003": (26214400, "4096994b823fc2e68b7d5c061285b491e17fcef1"),
    "004": (26214400, "58552205475df0a409b77cea109da20bad0290ea"),
    "005": (3205492, "7bb6cf2e76b116aef1b530739fc078b70994d88b"),
}
ids = {"motion-01","camadas-02","dimensao-03","historias-04","imaginacao-05","cabos","pc","999","cidade","luz","rev-02","rev-02-narrado","rev-03","rev-04","rev-04-v2"}
names = {f"{id}.{ext}" for id in ids for ext in ("mp4","jpg")} | {"manifest.json"}
sha256 = "4d29db6156116d8dcd4cdc7cad4a8a7a2238a5b7b485cb3739021a2e50f8063d"
parts = [media / (prefix + n) for n in expected]
missing = [p.name for p in parts if not p.is_file()]
if missing:
    raise SystemExit("Missing archive parts: " + ", ".join(missing))
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    archive = tmp / "media.zip"
    digest = hashlib.sha256()
    with archive.open("wb") as out:
        for n, p in zip(expected, parts):
            data = p.read_bytes()
            size, blob_sha = expected[n]
            if len(data) != size or hashlib.sha1(f"blob {size}\0".encode() + data).hexdigest() != blob_sha:
                raise SystemExit("Unexpected content: " + p.name)
            digest.update(data)
            out.write(data)
    if digest.hexdigest() != sha256:
        raise SystemExit("Archive checksum mismatch")
    stage = tmp / "stage"
    stage.mkdir()
    with zipfile.ZipFile(archive) as z:
        if z.testzip() is not None:
            raise SystemExit("ZIP CRC failure")
        required = {"public/referencias/" + n for n in names}
        if set(z.namelist()) != required | {"LEIA-ME.txt"} or len(z.namelist()) != len(required)+1:
            raise SystemExit("Unexpected archive paths")
        for n in names:
            data = z.read("public/referencias/" + n)
            if n.endswith(".mp4") and data[4:8] != b"ftyp":
                raise SystemExit("Invalid MP4: " + n)
            if n.endswith(".jpg") and data[:2] != b"\xff\xd8":
                raise SystemExit("Invalid JPEG: " + n)
            (stage / n).write_bytes(data)
    items = json.loads((stage / "manifest.json").read_text(encoding="utf8"))["items"]
    if len(items) != 15 or {item["id"] for item in items} != ids or any(type(item["audio"]) is not bool or not isinstance(item["duration"],(int,float)) or item["duration"] <= 0 for item in items):
        raise SystemExit("Invalid manifest")
    for n in sorted(names - {"manifest.json"}):
        shutil.copyfile(stage / n, media / n)
    shutil.copyfile(stage / "manifest.json", media / "manifest.json")
    for p in parts:
        p.unlink()
print("PASS: 15 MP4s, 15 JPEGs, manifest; verified archive SHA-256 and all five part hashes.")
