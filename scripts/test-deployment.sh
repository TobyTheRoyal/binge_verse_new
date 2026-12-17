#!/usr/bin/env bash
set -euo pipefail
# Standalone project, no host ports, disposable data and a local Caddy test certificate.
export DOMAIN=localhost MONGODB_URI='mongodb://mongo:27017/?replicaSet=rs0' MONGODB_DB=binge_temp_test OMDB_API_KEY= TMDB_API_KEY=dummy REDIS_PASSWORD=dummy OWNER_NAME=Test OWNER_EMAIL=test@example.org
project=binge-smoke-$$
compose() { docker compose -p "$project" --env-file deploy/.env.example -f deploy/compose.yaml -f scripts/deployment-test.yaml "$@"; }
trap 'compose down -v' EXIT
compose up -d mongo redis
for i in {1..35}; do
  if compose exec -T mongo mongosh --quiet --eval 'db.adminCommand({ping:1})' >/dev/null 2>&1; then break; fi
  sleep 1
done
compose exec -T mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"mongo:27017"}]})'
compose up -d --wait --wait-timeout 160 || { compose logs --tail 16; exit 1; }
compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile
printf 'test-account-password-only' | compose exec -T app node dist-server/server/account.js create
ca=$(compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt)
compose exec -T -e "TEST_CA=$ca" app node --input-type=module <<'JS'
import assert from "node:assert/strict";
import https from "node:https";
const request = (path, body, cookie) =>
  new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "caddy",
        servername: "localhost",
        ca: process.env.TEST_CA,
        path,
        headers: {
          Host: "localhost",
          Origin: "https://localhost",
          "content-type": "application/json",
          Cookie: cookie || "",
        },
        method: body ? "POST" : "GET",
      },
      (res) => {
        let text = "";
        res.on("data", (d) => (text += d));
        res.on("end", () => resolve({ status: res.statusCode, text, headers: res.headers }));
      },
    );
    req.setTimeout(15000, () => req.destroy(new Error("Timed out")));
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
assert.equal((await request("/ready")).status, 200);
assert.equal((await request("/demo")).status, 200);
assert.equal((await request("/api/register", {})).status, 403);
assert.equal((await request("/api/demo", {})).status, 200);
const auth = await request("/api/login", {
  email: "test@example.org",
  password: "test-account-password-only",
});
assert.equal(auth.status, 200);
const cookie = auth.headers["set-cookie"][0];
assert.match(cookie, /Secure/);
const archive = await request("/api/export", null, cookie.split(";")[0]);
assert.equal(archive.status, 200);
assert.equal(JSON.parse(archive.text).format, "bingeverse-library-v1");
assert.equal(archive.headers["cache-control"], "no-store");
console.log("Production HTTPS, Redis, MongoDB, demo, owner login and download OK");
JS
