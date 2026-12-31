"""Run with python3 -B scripts/plex_import_tests.py."""

import unittest
from urllib.parse import parse_qs, urlsplit

from plex_import import Library, apply, mapped_path, plan, server_url


class PlexFixture:
    def request(self, path):
        if path == "/library/sections":
            return {
                "MediaContainer": {
                    "Directory": [
                        {"key": "1", "title": "TV", "type": "show", "Location": [{"path": "/tv"}]},
                        {"key": "2", "title": "Novels", "type": "artist", "Location": [{"path": "/books"}]},
                        {"key": "3", "title": "Music", "type": "artist", "Location": [{"path": "/songs"}]},
                    ]
                }
            }
        url = urlsplit(path)
        section = url.path.split("/")[3]
        query = parse_qs(url.query)
        start = int(query["X-Plex-Container-Start"][0])
        if section == "2" and query["type"] == ["10"]:
            return {
                "MediaContainer": {
                    "Metadata": [{"viewOffset": 13000, "Media": [{"Part": [{"file": "/books/One.m4b"}]}]}]
                }
            }
        if section != "1" or query["type"] != ["4"]:
            raise AssertionError(path)
        file = {"Part": [{"file": "/tv/Season 1/Episode 1.mkv"}]}
        pages = [
            [{"viewCount": 1, "lastViewedAt": 22, "Media": [file]}],
            [
                {"viewOffset": 75000, "viewCount": 1, "lastViewedAt": 30, "Media": [file]},
                {"viewCount": 2, "Media": [file, file]},
                {"viewOffset": 4400, "Media": [{"Part": [{"file": "/tv2/other.mkv"}]}]},
            ],
        ]
        return {"MediaContainer": {"offset": start, "totalSize": 4, "Metadata": pages[start]}}


class VeinFixture:
    def __init__(self):
        self.libraries = []
        self.batches = []

    def request(self, path, data=None):
        if path == "/api/libraries":
            if data:
                self.libraries.append(dict(id=len(self.libraries) + 1, scanning=False, **data))
            return {"libraries": self.libraries}
        if path != "/api/import-plays":
            raise AssertionError(path)
        self.batches.append(data)
        return {"imported": len(data["plays"]), "existing": 0, "unmatched": 0}


class ImportTests(unittest.TestCase):
    def test_pages_and_exact_matches(self):
        tv, books, music = plan(PlexFixture(), [], ["2"], [("/tv", "/media/TV")])
        self.assertEqual(
            tv.plays,
            [{"path": "/media/TV/Season 1/Episode 1.mkv", "position": 75000, "times": 1, "at": 30000}],
        )
        self.assertEqual(books.kind, "books")
        self.assertEqual(books.plays[0]["position"], 13000)
        self.assertEqual(music.kind, "music")

    def test_reuses_matching_folders_and_skips_partial_overlap(self):
        vein = VeinFixture()
        (tv,) = plan(PlexFixture(), ["1"], [], [])
        apply(vein, [tv, tv, Library("Duplicate", "videos", ["/tv/Season 1"], tv.plays)])
        self.assertEqual(len(vein.libraries), 1)
        self.assertEqual([batch["library"] for batch in vein.batches], [1, 1])

    def test_windows_plex_paths_can_move_to_a_unix_mount(self):
        path = mapped_path(r"D:\Films\One.mp4", [("D:/Films", "/media")])
        self.assertEqual(path, "/media/One.mp4")

    def test_rejects_risky_inputs(self):
        for path in ["/", "../tv", "/tv/../music"]:
            with self.assertRaises(ValueError):
                mapped_path(path, [])
        for address in ["http://media.example.org", "https://me@example.org", "file:///tmp"]:
            with self.assertRaises(ValueError):
                server_url(address)


if __name__ == "__main__":
    unittest.main()
