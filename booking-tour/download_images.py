# -*- coding: utf-8 -*-
"""
Tải ảnh từ Unsplash về thư mục uploads/ của dự án VietTrip, đúng tên file mà seed_viettrip.sql đang dùng.

Chuẩn bị (1 lần, miễn phí):
  1. Đăng ký tài khoản tại https://unsplash.com/developers -> "New Application" -> lấy "Access Key".
  2. Đặt file này + images_manifest.json vào thư mục gốc dự án (cùng cấp thư mục uploads/).

Chạy (Python 3.8+, không cần cài thư viện):
  Windows (PowerShell):  $env:UNSPLASH_ACCESS_KEY="xxxx"; python download_images.py
  hoặc:                  python download_images.py --key xxxx
  Chỉ định thư mục khác: python download_images.py --key xxxx --out D:\\booking-tour\\uploads

- Mỗi điểm đến tìm 1 lần (~35 lượt gọi API, dưới hạn mức 50 lượt/giờ của tài khoản Demo).
- Chạy lại được: ảnh đã có sẽ bỏ qua, kết quả tìm kiếm được lưu ở uploads/.unsplash_cache.json.
- Ghi nguồn ảnh vào uploads/CREDITS.md (nên đưa vào báo cáo / README).
"""
import argparse, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
API = "https://api.unsplash.com/search/photos"


def get_json(url, key):
    req = urllib.request.Request(url, headers={"Authorization": f"Client-ID {key}", "Accept-Version": "v1"})
    with urllib.request.urlopen(req, timeout=30) as r:
        remaining = r.headers.get("X-Ratelimit-Remaining")
        return json.loads(r.read().decode("utf-8")), remaining


def search(term, page, key, orientation="landscape"):
    qs = urllib.parse.urlencode({"query": term, "page": page, "per_page": 30, "orientation": orientation, "content_filter": "high"})
    data, remaining = get_json(f"{API}?{qs}", key)
    print(f"   tìm \"{term}\" trang {page}: {len(data.get('results', []))} ảnh (còn {remaining} lượt gọi API/giờ)")
    return [{"id": p["id"], "raw": p["urls"]["raw"], "author": p["user"]["name"],
             "author_url": p["user"]["links"]["html"], "page": p["links"]["html"]} for p in data.get("results", [])]


def download(url, dest, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "VietTrip-seed/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_suffix(".part")
            tmp.write_bytes(data)
            tmp.replace(dest)
            return True
        except Exception as e:
            print(f"   lỗi tải {dest.name} (lần {i + 1}): {e}")
            time.sleep(2 * (i + 1))
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", default=os.environ.get("UNSPLASH_ACCESS_KEY"))
    ap.add_argument("--out", default=str(HERE / "uploads"))
    ap.add_argument("--manifest", default=str(HERE / "images_manifest.json"))
    args = ap.parse_args()
    if not args.key:
        sys.exit("Thiếu Access Key: python download_images.py --key <ACCESS_KEY>  (lấy tại https://unsplash.com/developers)")

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    queries, images = manifest["queries"], manifest["images"]

    cache_file = out / ".unsplash_cache.json"
    cache = json.loads(cache_file.read_text(encoding="utf-8")) if cache_file.exists() else {}

    need = {}
    for img in images:
        need[img["query"]] = need.get(img["query"], 0) + 1

    # ---------- 1. Tìm ảnh cho từng nhóm (điểm đến / danh mục) ----------
    for qkey, count in need.items():
        if len(cache.get(qkey, [])) >= count:
            continue
        print(f"[{qkey}] cần {count} ảnh")
        photos, seen = list(cache.get(qkey, [])), {p["id"] for p in cache.get(qkey, [])}
        try:
            for term in queries.get(qkey, [qkey]):
                for page in (1, 2):
                    if len(photos) >= count: break
                    res = search(term, page, args.key, "squarish" if qkey.startswith("avatar") else "landscape")
                    for p in res:
                        if p["id"] not in seen:
                            seen.add(p["id"]); photos.append(p)
                    if len(res) < 30: break
                if len(photos) >= count: break
        except urllib.error.HTTPError as e:
            cache_file.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
            if e.code in (401, 403):
                sys.exit(f"Unsplash từ chối ({e.code}): sai Access Key hoặc đã hết 50 lượt/giờ. Đợi 1 tiếng rồi chạy lại (ảnh đã tải được giữ nguyên).")
            raise
        cache[qkey] = photos
        cache_file.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")

    # ---------- 2. Tải ảnh ----------
    used, ok, skip, fail = {}, 0, 0, 0
    credits = {}
    for img in images:
        pool = cache.get(img["query"]) or []
        if not pool:
            print(f"Không có ảnh cho nhóm {img['query']} -> bỏ qua {img['path']}"); fail += 1; continue
        idx = used.get(img["query"], 0)
        used[img["query"]] = idx + 1
        photo = pool[idx % len(pool)]          # thiếu ảnh thì dùng lại từ đầu
        credits[photo["id"]] = photo
        dest = out / img["path"]
        if dest.exists() and dest.stat().st_size > 0:
            skip += 1; continue
        url = f"{photo['raw']}&w={img['w']}&h={img['h']}&fit=crop&crop=entropy&q=75&fm=jpg"
        if download(url, dest):
            ok += 1
            if ok % 25 == 0: print(f"   đã tải {ok} ảnh...")
        else:
            fail += 1

    lines = ["# Nguồn ảnh", "", "Ảnh từ [Unsplash](https://unsplash.com) theo Unsplash License (miễn phí, dùng cho mục đích phi thương mại và thương mại).", "",
             "| Tác giả | Ảnh |", "|---|---|"]
    lines += [f"| [{p['author']}]({p['author_url']}) | {p['page']} |" for p in credits.values()]
    (out / "CREDITS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\nXong: tải mới {ok}, đã có sẵn {skip}, lỗi {fail}. Thư mục: {out}")
    if fail:
        print("Chạy lại lệnh để tải nốt các ảnh lỗi.")


if __name__ == "__main__":
    main()
