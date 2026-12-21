"""
Đẩy toàn bộ ảnh trong thư mục uploads/ của backend lên Cloudinary, GIỮ NGUYÊN đường dẫn:
    uploads/tours/abc.jpg  ->  public_id "viettrip/tours/abc"
    URL: https://res.cloudinary.com/<cloud>/image/upload/viettrip/tours/abc.jpg
Nhờ vậy chỉ cần đổi tiền tố "/uploads/" trong DB là xong (xem file SQL đi kèm).

Cách chạy (PowerShell, ở thư mục booking-tour):
    pip install requests
    $env:CLOUDINARY_CLOUD_NAME="..."; $env:CLOUDINARY_API_KEY="..."; $env:CLOUDINARY_API_SECRET="..."
    python upload_to_cloudinary.py uploads

Chạy lại nhiều lần không sao: ảnh đã có sẽ được bỏ qua (overwrite=false).
"""
import hashlib
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

ROOT_FOLDER = "viettrip"
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}

CLOUD = os.environ.get("CLOUDINARY_CLOUD_NAME", "").strip()
KEY = os.environ.get("CLOUDINARY_API_KEY", "").strip()
SECRET = os.environ.get("CLOUDINARY_API_SECRET", "").strip()


def sign(params: dict) -> str:
    to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params)) + SECRET
    return hashlib.sha1(to_sign.encode("utf-8")).hexdigest()


def upload(path: Path, base: Path) -> tuple[str, str]:
    rel = path.relative_to(base).as_posix()            # tours/abc.jpg
    public_id = f"{ROOT_FOLDER}/{rel.rsplit('.', 1)[0]}"  # viettrip/tours/abc
    params = {"public_id": public_id, "overwrite": "false", "timestamp": str(int(time.time()))}
    data = {**params, "api_key": KEY, "signature": sign(params)}
    with path.open("rb") as f:
        r = requests.post(f"https://api.cloudinary.com/v1_1/{CLOUD}/image/upload",
                          data=data, files={"file": (path.name, f)}, timeout=120)
    if r.status_code != 200:
        return rel, f"LỖI {r.status_code}: {r.text[:200]}"
    return rel, "OK " + r.json().get("secure_url", "")


def main():
    if not (CLOUD and KEY and SECRET):
        sys.exit("Thiếu biến môi trường CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET")
    base = Path(sys.argv[1] if len(sys.argv) > 1 else "uploads").resolve()
    if not base.is_dir():
        sys.exit(f"Không thấy thư mục: {base}")

    files = [p for p in base.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
    print(f"Tìm thấy {len(files)} ảnh trong {base}. Bắt đầu upload...")

    errors = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(upload, p, base) for p in files]
        for i, fut in enumerate(as_completed(futures), 1):
            rel, status = fut.result()
            if not status.startswith("OK"):
                errors += 1
            print(f"[{i}/{len(files)}] {rel}: {status}")

    print(f"\nXong. Thành công {len(files) - errors}, lỗi {errors}.")
    print(f"Tiền tố URL mới: https://res.cloudinary.com/{CLOUD}/image/upload/{ROOT_FOLDER}/")


if __name__ == "__main__":
    main()
