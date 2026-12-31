# Watch away from home

Vein runs on the machine that can read your media. It needs ffmpeg and ffprobe. Its database, transcoder and web app run there too. Keep that machine awake. The server's upload speed and the player's download speed both matter.

The server sends playable originals directly, repackages incompatible containers where possible and converts the rest. Clerk handles optional sign-in only. Vein has no hosted video relay or automatic router configuration.

## Set up locally first

Run this from the folder containing the `vein` executable and `web` directory.

```fish
./vein serve --host 127.0.0.1
```

Open [localhost](http://localhost:8420) **on that machine** and create the owner account before allowing remote connections. For a headless server, use an SSH local port forward. Add a library and check local playback. Keep Vein on loopback for either HTTPS option below. Never forward the plain HTTP port 8420 to the internet.

## Private access with Tailscale

Install Tailscale on the server and the viewing devices, including [Apple TV](https://tailscale.com/kb/1280/appletv). Make sure the tailnet policy permits those devices to reach this server over TCP 443. Check for existing services before assigning the root of the host.

```fish
tailscale serve status
tailscale serve --bg http://127.0.0.1:8420
```

Use the exact HTTPS address printed by [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve). Serve keeps access within the tailnet. No router forwarding is needed. If Tailscale cannot establish a direct network path, a relayed connection may limit playback throughput.

Alternatively, if Vein already listens on the tailnet interface, enter its 100.x address or short MagicDNS name in the app. A private IP or short name defaults to HTTP on 8420 inside the private network. A full .ts.net name defaults to HTTPS for Serve.

## Public HTTPS for invited viewers

Use a DNS name pointing to a reachable server, with TCP 443 and certificate validation available to [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy). A home router may need forwarding to Caddy for ports 80 and 443. If your ISP uses carrier-grade NAT and you have no inbound route, use Tailscale or another reachable HTTPS gateway.

Example Caddyfile, substituting your hostname

```caddyfile
films.example.com {
    reverse_proxy 127.0.0.1:8420
}
```

Use a dedicated hostname at the root, without a path prefix. Keep range headers and query parameters intact. Disable caching on API and playback paths. Treat logs as private because playback and share links grant access. Anyone can reach the login page. Keep Vein updated, use strong unique passwords and review shared links and paired devices.

## Connect a player

1. In Vein's server settings set **Address for links** to the chosen HTTPS origin. This sets invitations, shares and pairing instructions. It does not open a port.
2. Invite each viewer and choose their libraries. Have them accept the invitation in a browser. Use a public address for viewers outside your tailnet.
3. Enter the same address in the iPhone, iPad or Apple TV app. A public name such as `films.example.com:8443` defaults to HTTPS. Local discovery is only for the LAN. Use the remote address from the start if the device travels.
4. Sign in or approve the displayed code at `/link` in the signed-in browser. A server address change requires a fresh sign-in. Never approve a code you did not request.
5. From another network, start a film on **Original**, seek near the end, then stop and resume on another device. Check the server's Activity page to see the playback mode. If playback stalls, try 720p (about 4 Mbps video) or 480p (about 1.8 Mbps) and allow headroom for audio, peaks and simultaneous viewers.

## Repeatable local check

After building, run `python3 -B scripts/remote_tests.py` from the repository with OpenSSL and ffmpeg available. The test uses a temporary loopback HTTPS proxy, a private test certificate and a generated clip. It checks authentication, byte-for-byte direct play, seeking, resume and decoding HLS segments out of order. It does not test DNS, router forwarding or a live tailnet.
