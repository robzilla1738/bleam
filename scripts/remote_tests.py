"""After scripts/build.sh server, run python3 scripts/remote_tests.py."""

import json
import os
import secrets
import socket
import ssl
import subprocess
import tempfile
import time
import unittest
from contextlib import contextmanager
from http.client import HTTPConnection, HTTPSConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urljoin

LOCAL = "127.0.0.1"


@contextmanager
def local_server(folder):
    with socket.socket() as sock:
        sock.bind((LOCAL, 0))
        port = sock.getsockname()[1]
    binary = os.environ.get("VEIN_BINARY", Path(__file__).resolve().parents[1] / "build/vein")
    command = [binary, "worker", "--host", LOCAL, "--port", str(port), "--data", folder / "data"]
    env = {"PATH": os.environ["PATH"], "HOME": str(folder)}
    with subprocess.Popen(command, stdin=subprocess.PIPE, env=env) as process:
        try:
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError("Vein exited before accepting connections")
                try:
                    with socket.create_connection((LOCAL, port), timeout=1):
                        break
                except ConnectionRefusedError:
                    time.sleep(0.1)
            else:
                raise TimeoutError("Vein did not start")
            yield port
        finally:
            process.stdin.close()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                raise


class Proxy(BaseHTTPRequestHandler):
    def log_message(self, *args):
        # Playback URLs are private.
        pass

    def forward(self):
        upstream = HTTPConnection(LOCAL, self.server.vein_port, timeout=60)
        try:
            headers = dict(self.headers)
            headers["X-Forwarded-Proto"] = "https"
            headers["Connection"] = "close"
            body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            upstream.request(self.command, self.path, body, headers)
            response = upstream.getresponse()
            self.send_response_only(response.status)
            for name, value in response.getheaders():
                if name.lower() != "connection":
                    self.send_header(name, value)
            self.end_headers()
            self.wfile.write(response.read())
        finally:
            upstream.close()

    do_GET = do_POST = forward


@contextmanager
def proxy(folder, vein_port):
    cert, key = folder / "local.crt", folder / "local.key"
    subprocess.run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "ec",
            "-pkeyopt",
            "ec_paramgen_curve:prime256v1",
            "-nodes",
            "-days",
            "1",
            "-subj",
            "/CN=localhost",
            "-addext",
            f"subjectAltName=IP:{LOCAL}",
            "-keyout",
            key,
            "-out",
            cert,
        ],
        check=True,
    )
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(cert, key)
    with HTTPServer((LOCAL, 0), Proxy) as server:
        server.vein_port = vein_port
        server.socket = tls.wrap_socket(server.socket, server_side=True)
        thread = Thread(target=server.serve_forever)
        thread.start()
        client = HTTPSConnection(
            LOCAL, server.server_port, timeout=65, context=ssl.create_default_context(cafile=cert)
        )
        try:
            yield client
        finally:
            client.close()
            server.shutdown()
            thread.join()


def film(folder):
    movies = folder / "Movies"
    movies.mkdir()
    path = movies / "Color Bars (2024).mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=320x240:rate=12",
            "-f",
            "lavfi",
            "-i",
            "anullsrc",
            "-t",
            "24",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-g",
            "48",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            path,
        ],
        check=True,
    )
    return path


class PlaybackTests(unittest.TestCase):
    def request(self, path, data=None, status=200, headers=None):
        self.connection.request(
            "GET" if data is None else "POST", path, None if data is None else json.dumps(data), headers or {}
        )
        response = self.connection.getresponse()
        body = response.read()
        self.assertEqual(response.status, status, body[:150])
        return response.headers, body

    def api(self, path, data=None):
        headers = {"Content-Type": "application/json"}
        if self.token:
            headers["Authorization"] = "Bearer " + self.token
        return json.loads(self.request("/api/" + path, data, headers=headers)[1])

    def test_playback_over_https(self):
        with tempfile.TemporaryDirectory(prefix="vein-remote-") as tmp:
            folder = Path(tmp).resolve()
            source = film(folder)
            with local_server(folder) as port, proxy(folder, port) as self.connection:
                self.token = ""
                credentials = {"name": "Owner", "password": secrets.token_hex(16), "device": "Test"}
                self.token = self.api("setup", dict(server_name="Home", **credentials))["token"]
                self.api("sign-out", {})
                self.request("/api/libraries", status=401, headers={"Authorization": "Bearer " + self.token})
                self.token = self.api("sign-in", credentials)["token"]
                self.api("libraries", {"name": "Movies", "kind": "movies", "paths": [str(source.parent)]})
                for _ in range(200):
                    (library,) = self.api("libraries")["libraries"]
                    if not library["scanning"]:
                        break
                    time.sleep(0.1)
                self.assertFalse(library["scanning"], "Library scan timed out")
                (item,) = self.api(f"libraries/{library['id']}/items")["items"]
                caps = {
                    "containers": ["mp4"],
                    "video": ["h264"],
                    "audio": ["aac"],
                    "hls": True,
                    "max_height": 1080,
                }
                play = {"item": item["id"], "caps": caps, "quality": 0, "audio": -1}
                direct = self.api("play", play)
                self.assertEqual(direct["mode"], "direct")
                self.check_ranges(direct["url"], source.read_bytes())
                self.api(
                    "progress",
                    {
                        "session": direct["session"],
                        "item": item["id"],
                        "position": 16000,
                        "duration": direct["duration"],
                        "state": "stopped",
                    },
                )
                hls = self.api("play", dict(play, quality=120))
                self.assertEqual(hls["mode"], "transcode")
                self.assertEqual(hls["start"], 16000)
                self.check_hls(hls["url"])

    def check_ranges(self, url, original):
        self.assertEqual(self.request(url)[1], original)
        headers, part = self.request(url, status=206, headers={"Range": "bytes=4096-8191"})
        self.assertEqual(headers["Accept-Ranges"], "bytes")
        self.assertEqual(headers["Content-Range"], f"bytes 4096-8191/{len(original)}")
        self.assertEqual(part, original[4096:8192])
        self.request(url, status=416, headers={"Range": f"bytes={len(original)}-"})

    def check_hls(self, url):
        master = self.request(url)[1].decode()
        self.assertIn("#EXT-X-STREAM-INF:", master)
        media = urljoin(url, master.splitlines()[-1])
        playlist = self.request(media)[1].decode()
        self.assertIn('#EXT-X-MAP:URI="init.mp4"', playlist)
        self.assertIn("#EXT-X-ENDLIST", playlist)
        segments = [line for line in playlist.splitlines() if line.endswith(".m4s")]
        self.assertGreater(len(segments), 1)
        init = self.request(urljoin(media, "init.mp4"))[1]
        for segment in (segments[-1], segments[0]):
            data = self.request(urljoin(media, segment))[1]
            self.assertIn(b"moof", data)
            subprocess.run(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-xerror",
                    "-i",
                    "pipe:0",
                    "-map",
                    "0:v:0",
                    "-map",
                    "0:a:0",
                    "-f",
                    "null",
                    "-",
                ],
                input=init + data,
                check=True,
            )


if __name__ == "__main__":
    unittest.main()
