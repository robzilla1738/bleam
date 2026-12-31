# Optional Clerk sign-in

Local accounts, invitations, passwords and device pairing work without Clerk. An owner can enable a single trusted web origin for Clerk. No Clerk secret key or extra running service is needed. The optional Go helper verifies signed sessions against a local copy of the instance's public keys.

## Configure

From source, use Go 1.24 or newer and run `scripts/clerk.sh` with your publishable key and exact origin. The development instance only works on loopback.

```fish
scripts/clerk.sh $CLERK_PUBLISHABLE_KEY http://localhost:8420
env VEIN_CLERK_CONFIG="$PWD/build/clerk.json" build/vein serve --host 127.0.0.1
```

For deployment, configure a production Clerk instance with your own domain, sign-in methods and production OAuth credentials. Use its live publishable key and the public HTTPS origin without a trailing slash. For a prebuilt package, run the following from the directory with both executables, replacing the example hostname.

```fish
./vein-clerk configure $CLERK_PUBLISHABLE_KEY https://films.example.com > clerk.json
env VEIN_CLERK_CONFIG="$PWD/clerk.json" ./vein serve --host 127.0.0.1
```

Keep the file outside the web root, writable only by the administrator. Reconfigure and restart after signing key rotation. An unknown signing key fails closed. Unset `VEIN_CLERK_CONFIG` to disable Clerk. Keep local passwords available for recovery.

## Connect

Create a local owner or accept an invitation. Sign in to Vein on the configured origin, open **You → Connect Clerk**, authenticate with Clerk and confirm the current Vein password. Future web sign-ins can use **Sign in with Clerk**. On Apple devices choose code pairing and approve at `/link` in your browser.

An issuer and Clerk user ID can only map to one Vein user on that server. A new Clerk account alone cannot open a library. Vein checks the signature, issuer, origin, time window, session and subject before issuing a separate Vein device session. This session remains valid independently of Clerk. Revoke devices in Vein when access changes. Disconnecting Clerk signs out other viewer devices. Changing or resetting the local password also removes the connection.

See the [Clerk JavaScript setup](https://clerk.com/docs/js-frontend/getting-started/quickstart), [session checks](https://clerk.com/docs/guides/sessions/manual-jwt-verification) and [content security policy](https://clerk.com/docs/guides/secure/best-practices/csp-headers).
