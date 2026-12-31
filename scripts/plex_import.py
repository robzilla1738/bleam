"""Preview Plex libraries or import them into the Vein owner's account."""

import argparse
import json
import os
import time
from dataclasses import dataclass
from getpass import getpass
from http.client import HTTPConnection, HTTPException, HTTPSConnection
from pathlib import PurePosixPath, PureWindowsPath
from urllib.parse import urlencode, urlsplit


@dataclass
class Library:
    name: str
    kind: str
    paths: list[str]
    plays: list[dict]


def server_url(value):
    url = urlsplit(value)
    if not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError("Use a server address without credentials, query or fragment.")
    if url.scheme != "https" and not (
        url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1", "::1"}
    ):
        raise ValueError("Use HTTPS or a local HTTP address on this machine.")
    return url


class Server:
    def __init__(self, url, headers):
        self.url = url
        self.headers = headers

    def request(self, path, data=None):
        # Keep credentials on the selected server. Never follow a redirect.
        connection = HTTPSConnection if self.url.scheme == "https" else HTTPConnection
        client = connection(self.url.hostname, self.url.port, timeout=60)
        headers = {"Accept": "application/json", **self.headers}
        body = None
        if data is not None:
            body = json.dumps(data).encode()
            headers["Content-Type"] = "application/json"
        try:
            client.request("GET" if body is None else "POST", self.url.path.rstrip("/") + path, body, headers)
            response = client.getresponse()
            if response.status != 200:
                reason = response.reason
                if path.startswith("/api/") and response.getheader("Content-Type", "").startswith(
                    "application/json"
                ):
                    reason = json.load(response).get("error", reason)
                raise ValueError(
                    f"{self.url.hostname} {path.split('?')[0]} returned {response.status} ({reason})"
                )
            return json.load(response)
        finally:
            client.close()


def source_path(path):
    if PureWindowsPath(path).is_absolute():
        return PureWindowsPath(path).as_posix()
    return path


def mapped_path(path, mappings):
    path = source_path(path)
    if ".." in PurePosixPath(path).parts:
        raise ValueError(f"Unexpected relative path in {path!r}")
    for source, target in mappings:
        if path == source or path.startswith(source + "/"):
            path = target + path[len(source) :]
            break
    clean = PurePosixPath(path)
    if clean.anchor != "/" or len(clean.parts) < 2 or ".." in clean.parts:
        raise ValueError(f"Map {path!r} to a media folder on the Vein server with --map.")
    return str(clean)


def plex_items(plex, key, kind):
    start = 0
    while True:
        params = urlencode(
            {
                "type": {"shows": 4, "books": 10}.get(kind, 1),
                "X-Plex-Container-Start": start,
                "X-Plex-Container-Size": 200,
            }
        )
        page = plex.request(f"/library/sections/{key}/all?{params}")["MediaContainer"]
        items = page.get("Metadata", [])
        if int(page.get("offset", start)) != start:
            raise ValueError(f"Plex returned an unexpected page for library {key}.")
        yield from items
        start += len(items)
        if start >= int(page.get("totalSize", start)):
            break
        if not items:
            raise ValueError(f"Plex stopped before the end of library {key}.")


def read_plays(items, paths, mappings):
    plays = {}
    skipped = 0
    for item in items:
        position = int(item.get("viewOffset", 0))
        times = int(item.get("viewCount", 0))
        if not (position or times):
            continue
        media = item.get("Media", [])
        if len(media) != 1 or len(media[0].get("Part", [])) != 1:
            skipped += 1
            continue
        filename = media[0]["Part"][0].get("file")
        if not filename:
            skipped += 1
            continue
        path = mapped_path(filename, mappings)
        if not any(path.startswith(root + "/") for root in paths):
            skipped += 1
            continue
        at = int(item.get("lastViewedAt", 0)) * 1000
        if path not in plays or plays[path]["at"] < at:
            plays[path] = {"path": path, "position": position, "times": times, "at": at}
    if skipped:
        print(f"  Skipping {skipped} ambiguous or unavailable file matches.")
    return sorted(plays.values(), key=lambda play: play["at"], reverse=True)


def plan(plex, selected, books, mappings):
    sections = plex.request("/library/sections")["MediaContainer"].get("Directory", [])
    missing = (set(selected) | set(books)) - {str(s["key"]) for s in sections}
    if missing:
        raise ValueError(f"Unknown Plex library IDs: {', '.join(sorted(missing))}")
    libraries = []
    for section in sections:
        key = str(int(section["key"]))
        if selected and key not in selected:
            continue
        kind = {"movie": "movies", "show": "shows", "artist": "music"}.get(section["type"])
        if kind == "movies" and section.get("agent") == "com.plexapp.agents.none":
            kind = "videos"
        if key in books:
            if kind != "music":
                raise ValueError(f"Library {key} must be a Plex music library to import as books.")
            kind = "books"
        name = section["title"]
        if not kind or not section.get("Location"):
            print(f"[{key}] Skipping {name!r} (unsupported type or no folders).")
            continue
        paths = sorted({mapped_path(loc["path"], mappings) for loc in section["Location"]})
        print(f"[{key}] {name!r} ({kind}) {paths}", flush=True)
        plays = []
        if kind != "music":
            plays = read_plays(plex_items(plex, key, kind), paths, mappings)
            print(f"  {len(plays)} watched marks or resume positions")
        libraries.append(Library(name, kind, paths, plays))
    for i, lib in enumerate(libraries):
        for other in libraries[:i]:
            if overlaps(lib.paths, other.paths):
                raise ValueError(f"{lib.name!r} and {other.name!r} overlap. Select one with --section.")
    return libraries


def pair(vein):
    link = vein.request("/api/link", {"device": "Plex import"})
    print(f"Sign in as owner at {vein.url.geturl().rstrip('/')}/link and enter {link['code']}.", flush=True)
    query = urlencode({"secret": link["secret"]})
    while True:
        state = vein.request(f"/api/link/{link['code']}?{query}")
        if state["approved"]:
            session = state["session"]
            vein.headers["Authorization"] = "Bearer " + session["token"]
            return session["user"]
        time.sleep(2)


def overlaps(paths, known):
    return any(
        left == right or left in right.parents or right in left.parents
        for left in map(PurePosixPath, paths)
        for right in map(PurePosixPath, known)
    )


def apply(vein, libraries):
    known = vein.request("/api/libraries")["libraries"]
    for lib in libraries:
        if not any(overlaps(lib.paths, entry["paths"]) for entry in known):
            draft = {"name": lib.name, "kind": lib.kind, "paths": lib.paths}
            known = vein.request("/api/libraries", draft)["libraries"]
        matches = [entry for entry in known if overlaps(lib.paths, entry["paths"])]
        if len(matches) != 1 or matches[0]["kind"] != lib.kind or sorted(matches[0]["paths"]) != lib.paths:
            print(f"Skipping {lib.name!r}. Folders overlap another Vein library.")
            continue
        entry = matches[0]
        print(f"Using Vein library {entry['name']!r}.", flush=True)
        if not lib.plays:
            continue
        if entry["scanning"]:
            print("  Waiting for Vein to scan the files. You can interrupt and rerun later.", flush=True)
        while entry["scanning"]:
            time.sleep(3)
            known = vein.request("/api/libraries")["libraries"]
            (entry,) = [row for row in known if row["id"] == entry["id"]]
        totals = {"imported": 0, "existing": 0, "unmatched": 0}
        for i in range(0, len(lib.plays), 100):
            result = vein.request(
                "/api/import-plays", {"library": entry["id"], "plays": lib.plays[i : i + 100]}
            )
            for key in totals:
                totals[key] += result[key]
        print("  " + ", ".join(f"{count} {key}" for key, count in totals.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plex", type=server_url, default="http://127.0.0.1:32400")
    parser.add_argument("--vein", type=server_url, default="http://127.0.0.1:8420")
    parser.add_argument(
        "--section", action="append", default=[], help="only this Plex library ID (repeatable)"
    )
    parser.add_argument("--books", action="append", default=[], help="treat this music section ID as books")
    parser.add_argument("--map", action="append", default=[], metavar="FROM=TO", help="remap a path prefix")
    parser.add_argument("--apply", action="store_true", help="pair with Vein and import after preview")
    args = parser.parse_args()
    mappings = []
    for mapping in args.map:
        source, _, target = mapping.partition("=")
        source = source_path(source).rstrip("/")
        if not source or not target.startswith("/"):
            parser.error("Use --map FROM=/absolute/path")
        mappings.append((source, mapped_path(target, [])))
    mappings.sort(key=lambda pair: len(pair[0]), reverse=True)
    token = os.environ.get("PLEX_TOKEN") or getpass("Plex token: ")
    plex = Server(args.plex, {"X-Plex-Token": token, "X-Plex-Client-Identifier": "vein-import"})
    libraries = plan(plex, args.section, args.books, mappings)
    if not args.apply:
        print("Preview only. Add --apply to import these libraries into Vein.")
        return
    if not libraries:
        raise ValueError("No supported libraries selected.")
    vein = Server(args.vein, {})
    user = pair(vein)
    try:
        if not user["owner"]:
            raise ValueError("Only the Vein owner can import libraries.")
        apply(vein, libraries)
    finally:
        vein.request("/api/sign-out", {})


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, HTTPException, KeyError) as error:
        raise SystemExit(f"Import stopped. {error}") from error
    except KeyboardInterrupt:
        raise SystemExit("Import interrupted. Rerun to resume.") from None
