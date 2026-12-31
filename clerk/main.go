// vein-clerk configures an instance once, then verifies sessions offline.
// The server pipes each proof on stdin so tokens never appear in process lists.
package main

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
)

type config struct {
	Key    string             `json:"key"`
	Issuer string             `json:"issuer"`
	Origin string             `json:"origin"`
	Keys   jose.JSONWebKeySet `json:"jwks"`
}

func configure(key, origin string) (config, error) {
	var c config
	u, err := url.Parse(origin)
	local := err == nil && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1")
	if err != nil || u.Hostname() == "" || origin != u.Scheme+"://"+u.Host || !(u.Scheme == "https" || local && u.Scheme == "http") {
		return c, errors.New("use an HTTPS origin without a trailing slash, or localhost for development")
	}
	if !strings.HasPrefix(key, "pk_live_") && !(local && strings.HasPrefix(key, "pk_test_")) {
		return c, errors.New("use a Clerk publishable key (development keys only on localhost)")
	}
	raw, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(key[8:], "="))
	if err != nil || !regexp.MustCompile(`^[a-zA-Z0-9.-]+\$$`).Match(raw) {
		return c, errors.New("invalid Clerk frontend domain")
	}
	c.Key, c.Origin, c.Issuer = key, origin, "https://"+strings.TrimSuffix(string(raw), "$")
	client := http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := client.Get(c.Issuer + "/.well-known/jwks.json")
	if err != nil {
		return c, fmt.Errorf("fetch Clerk public keys: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return c, fmt.Errorf("fetch Clerk public keys: %s", resp.Status)
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 65536)).Decode(&c.Keys); err != nil {
		return c, err
	}
	if len(c.Keys.Keys) == 0 {
		return c, errors.New("Clerk returned no signing keys")
	}
	for _, k := range c.Keys.Keys {
		if !k.IsPublic() || !k.Valid() || k.KeyID == "" {
			return c, errors.New("invalid Clerk public key")
		}
	}
	return c, nil
}

func verify(c config, token string, now time.Time) (string, error) {
	t, err := jwt.ParseSigned(token, []jose.SignatureAlgorithm{jose.RS256})
	if err != nil {
		return "", err
	}
	keys := c.Keys.Key(t.Headers[0].KeyID)
	if len(keys) != 1 {
		return "", errors.New("unknown signing key")
	}
	var claims struct {
		jwt.Claims
		AuthorizedParty string `json:"azp"`
		Session         string `json:"sid"`
		Status          string `json:"sts"`
	}
	if err := t.Claims(keys[0].Key, &claims); err != nil {
		return "", err
	}
	if err := claims.ValidateWithLeeway(jwt.Expected{Issuer: c.Issuer, Time: now}, 0); err != nil {
		return "", err
	}
	if c.Issuer == "" || c.Origin == "" || claims.AuthorizedParty != c.Origin || claims.Expiry == nil || claims.Expiry.Time().Compare(now) <= 0 || claims.NotBefore == nil ||
		!strings.HasPrefix(claims.Subject, "user_") || claims.Session == "" || (claims.Status != "" && claims.Status != "active") {
		return "", errors.New("not an active Vein session")
	}
	return claims.Subject, nil
}

func main() {
	if len(os.Args) == 4 && os.Args[1] == "configure" {
		c, err := configure(os.Args[2], os.Args[3])
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		if err := json.NewEncoder(os.Stdout).Encode(c); err != nil {
			os.Exit(1)
		}
		return
	}
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: vein-clerk configure PUBLISHABLE_KEY ORIGIN")
		os.Exit(1)
	}
	var c config
	if json.Unmarshal([]byte(os.Args[1]), &c) != nil {
		os.Exit(1)
	}
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, 16385))
	if err != nil || len(raw) > 16384 {
		os.Exit(1)
	}
	id, err := verify(c, string(raw), time.Now())
	if err != nil {
		os.Exit(2)
	}
	fmt.Print(id)
}
