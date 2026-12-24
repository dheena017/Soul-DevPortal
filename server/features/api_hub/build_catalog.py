"""
Packs the catalog of the free-api-hub app into catalog.json.gz, which the portal reads.
Run again after that catalog changes:  python server/features/api_hub/build_catalog.py
"""

from __future__ import annotations

import gzip
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parents[2] / "Soul-DevPortal-Projects" / "free-api-hub" / "server" / "app" / "data" / "apis.json"
KEEP = ("slug", "name", "description", "detailed_description", "category", "base_url", "auth_type", "pricing_tier",
        "cors_supported", "https", "documentation_url", "tags", "use_cases", "features", "rate_limit", "sample_response")


def pack(item: dict) -> dict:
    # The source calls every endpoint "Verified" although nothing was checked, so those words are left out
    endpoints = [{"id": e["id"], "name": e["name"], "path": e["path"], "method": e["method"],
                  "description": "" if e["description"].startswith("Verified endpoint") else e["description"],
                  "params": e["params"] or {}, "headers": e["headers"] or {}, "body": e["body"]} for e in item["endpoints"]]
    packed = {key: item[key] for key in KEEP if item.get(key) not in (None, "", [])}
    # A bare "/" is the provider's home page, not a documented endpoint
    packed["documented"] = any(e["path"].strip("/") or e["params"] for e in endpoints)
    packed["endpoints"] = endpoints
    return packed


def main() -> None:
    items = [pack(i) for i in json.loads(SOURCE.read_text(encoding="utf-8"))]
    data = json.dumps(items, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    (HERE / "catalog.json.gz").write_bytes(gzip.compress(data, 9, mtime=0))
    print(f"{len(items)} APIs, {sum(i['documented'] for i in items)} with a documented endpoint")


if __name__ == "__main__":
    main()
