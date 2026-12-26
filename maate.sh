#!/usr/bin/env bash
# ============================================
# MAATE on one computer, for a phone
#
#   ./maate.sh start                    a free, temporary https address
#   ./maate.sh start maate.example.com  your own domain, on a server with ports 80 and 443 open
#   ./maate.sh start --voice            also the own voice (needs 8 GB of memory)
#   ./maate.sh stop                     stops it, keeps all records
#   ./maate.sh logs [api|web|ocr|ai]    what it is doing
#   ./maate.sh backup                   records and papers in one file
# ============================================
set -euo pipefail
cd "$(dirname "$0")"
ENV=.env.phone
dc() { docker compose --env-file "$ENV" -f docker-compose.phone.yml "$@"; }
say() { printf '\n%s\n' "$*"; }
fail() { say "$*" >&2; exit 1; }

command -v docker >/dev/null || fail "Docker is missing. Install Docker Desktop from https://docs.docker.com/get-docker/ and start it."
docker info >/dev/null 2>&1 || fail "Docker is not running. Start Docker Desktop, wait until it says it is running, and try again."

get() { sed -n "s/^$1=//p" "$ENV" | tail -1; }
put() {
  local rest
  rest=$(grep -v "^$1=" "$ENV" || true)
  printf '%s\n%s=%s\n' "$rest" "$1" "$2" | sed '/^$/d' > "$ENV"
}
secret() { LC_ALL=C tr -dc 'a-f0-9' < /dev/urandom 2>/dev/null | head -c 64 || true; }

prepare() {
  umask 077
  if [ ! -s "$ENV" ] && docker volume inspect maate-phone_postgres >/dev/null 2>&1; then
    fail "There are records here, but $ENV is gone, and it holds their password. Put it back: in a backup file it is called keys.env."
  fi
  touch "$ENV"
  local k
  for k in POSTGRES_PASSWORD REDIS_PASSWORD FILES_PASSWORD JWT_SECRET JWT_REFRESH_SECRET MFA_ENCRYPTION_KEY; do
    [ -n "$(get $k)" ] || put $k "$(secret)"
  done
}

# The keys that let reminders reach the phone
push_keys() {
  [ -z "$(get VAPID_PRIVATE_KEY)" ] || return 0
  local keys
  keys=$(dc run --rm --no-deps -T api node -e 'const k=require("web-push").generateVAPIDKeys();console.log(k.publicKey+" "+k.privateKey)')
  put VAPID_PUBLIC_KEY "${keys% *}"
  put VAPID_PRIVATE_KEY "${keys#* }"
}

tunnel_address() {
  local a i
  for i in $(seq 60); do
    a=$(dc --profile tunnel logs --no-color --no-log-prefix tunnel 2>/dev/null | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | grep -v '//api\.' | tail -1 || true)
    [ -n "$a" ] && { echo "$a"; return; }
    sleep 1
  done
  fail "No address came back. Check your internet connection, then look at: ./maate.sh logs tunnel"
}

start() {
  local domain='' voice='' a address
  for a in "$@"; do
    case "$a" in
      --voice) voice=1 ;;
      -*) fail "I do not know $a" ;;
      *) domain="${a#https://}"; domain="${domain%/}" ;;
    esac
  done
  prepare
  local profiles=()
  [ -z "$voice" ] || profiles+=(--profile voice)
  put VOICE_SERVICE_URL "${voice:+http://voice:8000}"
  put ADDRESS https://not-yet.invalid

  say "Building Maate. The first time takes 10 to 30 minutes."
  dc ${profiles[@]+"${profiles[@]}"} build
  push_keys

  if [ -n "$domain" ]; then
    put SITE "$domain"; put HTTP_PORT 80; put HTTPS_PORT 443
    dc --profile tunnel rm -sf tunnel >/dev/null 2>&1 || true
    address="https://$domain"
  else
    put SITE :80; put HTTP_PORT 127.0.0.1:8088; put HTTPS_PORT 127.0.0.1:8443
    # A tunnel that still runs keeps its address, and so the phone keeps working
    dc --profile tunnel up -d --no-deps tunnel
    address=$(tunnel_address)
  fi
  put ADDRESS "$address"
  dc ${profiles[@]+"${profiles[@]}"} up -d --wait --wait-timeout 300 api
  dc ${profiles[@]+"${profiles[@]}"} up -d

  local i
  for i in $(seq 60); do curl -sfo /dev/null -m 5 "$address/api/v1/health" && break; [ "$i" = 60 ] && say "It runs, but $address does not answer yet. Give it a few minutes."; sleep 2; done

  say "Maate is running. Open this on the phone:"
  say "    $address/get-app"
  [ -n "$(get GOOGLE_VISION_API_KEY)" ] || echo "    Handwriting: not read well yet. Put GOOGLE_VISION_API_KEY=... in $ENV and start again."
  [ -n "$(get GROQ_API_KEY)" ] || echo "    Free questions to the AI: off. Put GROQ_API_KEY=... in $ENV and start again."
  [ -n "$domain" ] || echo "    This address works while this computer is awake. It changes when the tunnel restarts."
}

backup() {
  local out
  umask 077
  out="maate-backup-$(date +%Y%m%d-%H%M).tar.gz"
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  dc exec -T postgres pg_dump -U maate maate > "$tmp/records.sql"
  dc exec -T files tar -C /data -cf - . > "$tmp/papers.tar"
  cp "$ENV" "$tmp/keys.env"
  tar -C "$tmp" -czf "$out" .
  say "Saved $out. It holds health records and keys, so keep it somewhere safe."
}

case "${1:-}" in
  start) shift; start "$@" ;;
  stop) [ -f "$ENV" ] || fail "Maate was never started here."; dc --profile tunnel --profile voice down ;;
  logs) shift; dc --profile tunnel --profile voice logs --tail 200 -f "$@" ;;
  backup) backup ;;
  *) sed -n '5,10p' "$0" | sed 's/^# *//' ;;
esac
