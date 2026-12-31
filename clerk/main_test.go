package main

import (
	"crypto/rand"
	"crypto/rsa"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
)

func TestSession(t *testing.T) {
	private, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	key := jose.JSONWebKey{Key: private, KeyID: "fixture"}
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: key}, nil)
	if err != nil {
		t.Fatal(err)
	}
	c := config{Issuer: "https://issuer.example", Origin: "https://media.example", Keys: jose.JSONWebKeySet{Keys: []jose.JSONWebKey{key.Public()}}}
	now := time.Now()
	for _, tc := range []struct {
		name  string
		patch map[string]any
	}{
		{"active", nil},
		{"other server", map[string]any{"azp": "https://another.example"}},
		{"other issuer", map[string]any{"iss": "https://unrelated.example"}},
		{"pending", map[string]any{"sts": "pending"}},
		{"expired", map[string]any{"exp": now.Add(-time.Minute).Unix()}},
		{"no expiry", map[string]any{"exp": nil}},
		{"future", map[string]any{"nbf": now.Add(time.Minute).Unix()}},
		{"no session", map[string]any{"sid": ""}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			claims := map[string]any{"iss": c.Issuer, "azp": c.Origin, "sub": "user_test", "sid": "sess_test", "nbf": now.Add(-time.Minute).Unix(), "exp": now.Add(time.Minute).Unix()}
			for k, v := range tc.patch {
				claims[k] = v
			}
			token, err := jwt.Signed(signer).Claims(claims).Serialize()
			if err != nil {
				t.Fatal(err)
			}
			id, err := verify(c, token, now)
			if tc.patch == nil {
				if err != nil || id != "user_test" {
					t.Fatalf("session rejected: %v", err)
				}
			} else if err == nil {
				t.Fatal("accepted invalid session")
			}
		})
	}
}
