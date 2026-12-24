#!/bin/sh
# Account checks against a local backend (npx wrangler dev in worker/).
B=http://127.0.0.1:8787/api
for i in $(seq 1 40); do curl -s -o /dev/null $B/me && break; sleep 1; done
U="prueba$$"
R=$(curl -s $B/register -d "{\"login\":\"$U\",\"password\":\"clave-de-prueba\",\"look\":{\"head\":\"Mage\"}}"); echo "register: $R" | sed 's/"token":"[^"]*"/"token":"…"/'
T=$(echo "$R" | sed 's/.*"token":"\([^"]*\)".*/\1/')
echo "duplicate: $(curl -s $B/register -d "{\"login\":\"$U\",\"password\":\"otra-clave\"}")"
echo "wrong pass: $(curl -s $B/login -d "{\"login\":\"$U\",\"password\":\"mala\"}")"
echo "email: $(curl -s $B/register -d "{\"login\":\"$U@example.test\",\"password\":\"clave-de-prueba\"}" | sed 's/"token":"[^"]*"/"token":"…"/')"
echo "save: $(curl -s $B/save -H "authorization: Bearer $T" -d '{"name":"Ana","result":"win"}')"
echo "me: $(curl -s $B/me -H "authorization: Bearer $T")"
echo "no token: $(curl -s $B/me)"
