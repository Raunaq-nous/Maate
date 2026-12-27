#!/usr/bin/env bash
# ============================================
# MAATE on one computer, for a phone
#
#   ./maate.sh start                    a free, temporary https address
#   ./maate.sh start --tailscale        a free address that stays the same (asks you to sign in once)
#   ./maate.sh start maate.example.com  your own domain, on a server with ports 80 and 443 open
#   ./maate.sh start --voice            also the own voice (needs 8 GB of memory)
#   ./maate.sh check                    says what is wrong when the phone gets no answer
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

# The newest one: after a restart the tunnel has another address
tunnel_seen() { dc --profile tunnel logs --no-color --no-log-prefix tunnel 2>/dev/null | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | grep -v '//api\.' | tail -1 || true; }

tunnel_address() {
  local a i
  for i in $(seq 60); do
    a=$(tunnel_seen)
    [ -n "$a" ] && { echo "$a"; return; }
    sleep 1
  done
  fail "No address came back. Check your internet connection, then look at: ./maate.sh logs tunnel"
}

ts() { dc --profile tailscale exec -T tailscale tailscale "$@"; }

tailscale_address() {
  local a i
  dc --profile tailscale up -d --no-deps tailscale
  for i in $(seq 30); do ts version >/dev/null 2>&1 && [ -n "$(ts status --json --peers=false 2>/dev/null)" ] && break; sleep 1; done
  say "Connecting to Tailscale. If a link appears below, open it, sign in and approve. This waits 10 minutes for you.
You do not need Tailscale. To go on without it, press Ctrl+C and run: ./maate.sh start --temporary"
  ts up --hostname=maate --accept-dns=false --timeout=10m || fail "Tailscale did not sign in. Run the same command again for a new link, or go on without it: ./maate.sh start --temporary"
  # Also asks once, with a link, to switch Funnel on for the account
  # It can end without an error and without opening anything, so look at what is open
  if ! ts funnel --bg --yes http://door:80 || ! ts funnel status --json | grep -q AllowFunnel; then
    fail "Tailscale did not open the address yet. Open the link above, allow HTTPS and Funnel for your account, and run the same command again."
  fi
  a=$(ts status --json --peers=false | sed -n 's/^ *"DNSName": "\(.*\)\.",*$/\1/p' | head -1)
  [ -n "$a" ] || fail "Tailscale gave no address. Look at: ./maate.sh logs tailscale"
  address="https://$a"
}

start() {
  local domain='' voice='' way='' a address
  for a in "$@"; do
    case "$a" in
      --voice) voice=1 ;;
      --tailscale) way=tailscale ;;
      --temporary) way=tunnel ;;
      -*) fail "I do not know $a" ;;
      *) domain="${a#https://}"; domain="${domain%/}" ;;
    esac
  done
  prepare
  # A plain start keeps the address that was chosen before
  [ -n "$way" ] || way=$(get ACCESS)
  [ "$way" != domain ] || [ -n "$domain" ] || domain=$(get SITE)
  [ -z "$domain" ] || way=domain
  local profiles=()
  [ -z "$voice" ] || profiles+=(--profile voice)
  put VOICE_SERVICE_URL "${voice:+http://voice:8000}"
  [ -n "$(get ADDRESS)" ] || put ADDRESS https://not-yet.invalid

  say "Building Maate. The first time takes 10 to 30 minutes."
  dc ${profiles[@]+"${profiles[@]}"} build
  push_keys

  put CLIENT_IP_HEADERS ''
  [ "$way" = tailscale ] || dc --profile tailscale rm -sf tailscale >/dev/null 2>&1 || true
  if [ "$way" = tailscale ]; then
    put SITE :80; put HTTP_PORT 127.0.0.1:8088; put HTTPS_PORT 127.0.0.1:8443
    # The old address goes only when the new one is there. Until then the phone keeps working.
    tailscale_address
    put CLIENT_IP_HEADERS X-Forwarded-For
    dc --profile tunnel rm -sf tunnel >/dev/null 2>&1 || true
  elif [ -n "$domain" ]; then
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
  # Remembered only now: a sign-in that was given up must not come back at the next start
  put ACCESS "${way:-tunnel}"
  dc ${profiles[@]+"${profiles[@]}"} up -d --wait --wait-timeout 300 api
  dc ${profiles[@]+"${profiles[@]}"} up -d

  local i
  for i in $(seq 60); do curl -sfo /dev/null -m 5 "$address/api/v1/health" && break; [ "$i" = 60 ] && say "It runs, but $address does not answer yet. Give it a few minutes."; sleep 2; done

  say "Maate is running. Open this on the phone:"
  say "    $address/get-app"
  [ -n "$(get GOOGLE_VISION_API_KEY)" ] || echo "    Handwriting: not read well yet. Put GOOGLE_VISION_API_KEY=... in $ENV and start again."
  [ -n "$(get GROQ_API_KEY)" ] || echo "    Free questions to the AI: off. Put GROQ_API_KEY=... in $ENV and start again."
  if [ "$way" = tailscale ]; then
    echo "    This address stays the same, also after a restart. It works while this computer is awake."
    if ts status --json --peers=false 2>/dev/null | grep -q '"KeyExpiry"'; then
      echo "    One more thing, or it stops in a few months: open https://login.tailscale.com/admin/machines,"
      echo "    find maate, tap the three dots and choose Disable key expiry."
    fi
  fi
  [ -n "$domain" ] || [ "$way" = tailscale ] || echo "    This address works while this computer is awake. It changes when the tunnel restarts."
}

check() {
  [ -f "$ENV" ] || fail "Maate was never started in this folder. Run: ./maate.sh start"
  local up s down='' address now
  up=$(dc --profile tunnel --profile tailscale ps --status running --services 2>/dev/null || true)
  for s in door web api ocr ai files postgres redis; do
    printf '%s\n' "$up" | grep -qx "$s" || down="$down $s"
  done
  [ -z "$down" ] || fail "Not running:$down. Run: ./maate.sh start"
  if [ "$(get ACCESS)" != domain ]; then
    curl -sfo /dev/null -m 10 http://127.0.0.1:8088/api/v1/health || fail "Maate runs but does not answer on this computer. Look at: ./maate.sh logs api"
  fi
  say "On this computer: Maate works."
  address=$(get ADDRESS)
  case "$(get ACCESS)" in
    tailscale) printf '%s\n' "$up" | grep -qx tailscale || fail "The connection to the outside is not running. Run: ./maate.sh start" ;;
    domain) ;;
    *)
      printf '%s\n' "$up" | grep -qx tunnel || fail "The connection to the outside is not running, so the phone finds nothing. Run: ./maate.sh start"
      now=$(tunnel_seen)
      [ -z "$now" ] || [ "$now" = "$address" ] || fail "The address has changed since the last start, and the phone still has the old one. Run ./maate.sh start and open the new address on the phone."
      ;;
  esac
  curl -sfo /dev/null -m 15 "$address/api/v1/health" || fail "From outside: no answer at $address. Check the internet connection of this computer, then run: ./maate.sh start"
  say "From outside: Maate answers. If the phone still says offline, it has an old address. Open this in Chrome on the phone and tap Open Maate:"
  say "    $address/get-app"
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
  stop) [ -f "$ENV" ] || fail "Maate was never started here."; dc --profile tunnel --profile tailscale --profile voice down ;;
  logs) shift; dc --profile tunnel --profile tailscale --profile voice logs --tail 200 -f "$@" ;;
  check) check ;;
  backup) backup ;;
  *) sed -n '5,12p' "$0" | sed 's/^# *//' ;;
esac
