#!/usr/bin/env python3
"""Download OpenSkiMap bulk GeoJSON at most daily and build local trail catalogs.

Source data is ODbL. This script deliberately uses bulk files, never runtime vector tiles.
"""
from __future__ import annotations
import argparse, json, math, os, subprocess, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("POWDERPILOT_TRAIL_CACHE", Path.home()/".cache"/"powderpilot"/"openskimap"))
OUT = ROOT / "src" / "data" / "generated" / "trails.json"
BASE = "https://tiles.openskimap.org"
FILES = {
    "ski_areas": f"{BASE}/geojson/ski_areas.geojson",
    "runs": f"{BASE}/geojson/runs.geojson",
    "lifts": f"{BASE}/geojson/lifts.geojson",
    "metadata": f"{BASE}/metadata.json",
}
RESORTS = {
    "arapahoe-basin-co": ("Arapahoe Basin", "1e281ff389476a82150ad7ef7be5f1ea48edd5e5"),
    "copper-mountain-co": ("Copper Mountain", "0bab3102857cf4c7243d3db844c283a24413fa28"),
    "eldora-co": ("Eldora", "a2909bf21b379e545b5be4f1dbe9b6c334e9e41c"),
    "steamboat-co": ("Steamboat", "5267096488ef4504f32f94de066e28cd88b7830e"),
    "winter-park-co": ("Winter Park", "eac3283b22abc1d56081b11e2c4867209961f982"),
    "aspen-mountain-co": ("Aspen Mountain", "2a2d5ad1138c3aac0abe644e073bee96589412d4"),
    "aspen-highlands-co": ("Aspen Highlands", "0469463129ab65721499780f98a6394662564f32"),
    "buttermilk-co": ("Buttermilk", "aecc514c89c8ea9a6b3b8bac5e7468ef23917b60"),
    "snowmass-co": ("Snowmass", "03b56bd47b26c384d82474a2fb4b3fbc3a0c4a31"),
}

def download_once_daily() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    for key, url in FILES.items():
        suffix = ".json" if key == "metadata" else ".geojson"
        dest = CACHE / f"{key}{suffix}"
        if dest.exists() and time.time() - dest.stat().st_mtime < 86400:
            continue
        subprocess.run(["curl", "-L", "--fail", "--retry", "2", "-A", "PowderPilot trail data updater (ODbL)", url, "-o", str(dest)], check=True)

def read_upstream_build_timestamp(metadata):
    timestamp = metadata.get("run", {}).get("finishedAt")
    if not isinstance(timestamp, str) or not timestamp:
        raise ValueError("OpenSkiMap metadata is missing run.finishedAt")
    return timestamp

def provenance(metadata, generated_at):
    return {"buildTimestamp": read_upstream_build_timestamp(metadata), "generatedAt": generated_at}

def patch_metadata_only(metadata_path: Path):
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    catalog = json.loads(OUT.read_text(encoding="utf-8"))
    generated_at = catalog.get("source", {}).get("generatedAt") or catalog.get("source", {}).get("buildTimestamp")
    source = provenance(metadata, generated_at)
    catalog["source"].update(source)
    for resort in catalog["resorts"].values():
        resort.setdefault("source", {}).update(source)
    OUT.write_text(json.dumps(catalog, separators=(",", ":")), encoding="utf-8")
    print(f"patched provenance in {OUT}")

def point_line_distance(p, a, b):
    x, y = p[:2]; x1, y1 = a[:2]; x2, y2 = b[:2]
    if x1 == x2 and y1 == y2: return math.hypot(x-x1, y-y1)
    t = max(0, min(1, ((x-x1)*(x2-x1)+(y-y1)*(y2-y1))/((x2-x1)**2+(y2-y1)**2)))
    return math.hypot(x-(x1+t*(x2-x1)), y-(y1+t*(y2-y1)))

def simplify(points, tolerance=0.000015):
    if len(points) <= 2: return [[round(v, 6) for v in p[:2]] for p in points]
    distances = [point_line_distance(points[i], points[0], points[-1]) for i in range(1, len(points)-1)]
    if not distances or max(distances) <= tolerance:
        return [[round(v, 6) for v in points[0][:2]], [round(v, 6) for v in points[-1][:2]]]
    idx = distances.index(max(distances)) + 1
    return simplify(points[:idx+1], tolerance)[:-1] + simplify(points[idx:], tolerance)

def simplify_geometry(geometry):
    if geometry["type"] == "LineString":
        return {"type":"LineString", "coordinates":simplify(geometry["coordinates"])}
    if geometry["type"] == "MultiLineString":
        return {"type":"MultiLineString", "coordinates":[simplify(line) for line in geometry["coordinates"]]}
    return geometry

def iter_features(path: Path):
    with path.open(encoding="utf-8") as source:
        for line in source:
            line = line.strip().rstrip(",")
            if not line.startswith("{") or line.startswith('{"type": "FeatureCollection"'):
                continue
            try: yield json.loads(line)
            except json.JSONDecodeError: continue

def memberships(feature):
    return {area.get("properties",{}).get("id") for area in feature.get("properties",{}).get("skiAreas",[])}

def compact(feature, kind):
    p = feature["properties"]
    props = {"id":p.get("id"), "name":p.get("name") or p.get("ref")}
    if kind == "runs":
        props.update({"difficulty":p.get("difficulty") or "unknown", "grooming":p.get("grooming"), "snowmaking":p.get("snowmaking"), "gladed":p.get("gladed")})
    else:
        props.update({"liftType":p.get("liftType") or "lift", "capacity":p.get("capacity"), "detachable":p.get("detachable"), "heated":p.get("heating")})
    return {"type":"Feature", "geometry":simplify_geometry(feature["geometry"]), "properties":props}

def main(metadata_only: Path | None = None):
    if metadata_only:
        patch_metadata_only(metadata_only)
        return
    download_once_daily()
    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    metadata = json.loads((CACHE / "metadata.json").read_text(encoding="utf-8"))
    source = provenance(metadata, generated_at)
    result = {slug:{"name":name,"runs":{"type":"FeatureCollection","features":[]},"lifts":{"type":"FeatureCollection","features":[]},"source":source.copy()} for slug,(name,_) in RESORTS.items()}
    by_id = {area_id:slug for slug,(_,area_id) in RESORTS.items()}
    for kind in ("runs", "lifts"):
        for feature in iter_features(CACHE/f"{kind}.geojson"):
            if not feature.get("geometry") or feature["geometry"].get("type") not in ("LineString","MultiLineString"): continue
            if kind == "runs" and "downhill" not in feature.get("properties",{}).get("uses",[]): continue
            for area_id in memberships(feature):
                slug = by_id.get(area_id)
                if slug: result[slug][kind]["features"].append(compact(feature, kind))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"source":{"name":"OpenSkiData / OpenSkiMap","license":"ODbL-1.0","url":"https://openskimap.org/",**source},"resorts":result}, separators=(",",":")), encoding="utf-8")
    for slug, catalog in result.items():
        print(f"{slug}: {len(catalog['runs']['features'])} runs, {len(catalog['lifts']['features'])} lifts")
    print(f"wrote {OUT} ({OUT.stat().st_size:,} bytes)")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--metadata-only", type=Path, help="patch an existing catalog from metadata.json without downloading bulk files")
    args = parser.parse_args()
    main(args.metadata_only)
