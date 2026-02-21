#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if [ -f ".env" ]; then
  EXISTING_URL="$(awk -F= '/^EXPO_PUBLIC_API_URL=/ {print $2}' .env | tail -n 1 || true)"
  if [[ "$EXISTING_URL" == https://*workers.dev* ]]; then
    echo "Detected deployed Worker URL in .env: $EXISTING_URL"
    echo "Skipping local worker and starting Expo only."
    npm run start
    exit 0
  fi
fi

detect_local_ip() {
  local ip

  ip="$(ipconfig getifaddr en0 2>/dev/null || true)"
  if [ -n "$ip" ]; then
    echo "$ip"
    return 0
  fi

  ip="$(ipconfig getifaddr en1 2>/dev/null || true)"
  if [ -n "$ip" ]; then
    echo "$ip"
    return 0
  fi

  ip="$(ifconfig | awk '/inet / && $2 != "127.0.0.1" { print $2; exit }')"
  if [ -n "$ip" ]; then
    echo "$ip"
    return 0
  fi

  return 1
}

LOCAL_IP="$(detect_local_ip || true)"
if [ -z "$LOCAL_IP" ]; then
  echo "Failed to detect local IP address."
  exit 1
fi

cat > .env <<EOF
EXPO_PUBLIC_API_URL=http://$LOCAL_IP:8787
EOF

echo "EXPO_PUBLIC_API_URL set to http://$LOCAL_IP:8787"

pkill -f "wrangler dev --config wrangler.toml" >/dev/null 2>&1 || true

echo "Starting Worker..."
npm run worker:dev >/tmp/checkin-worker.log 2>&1 &
WORKER_PID=$!

cleanup() {
  if kill -0 "$WORKER_PID" >/dev/null 2>&1; then
    kill "$WORKER_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

echo "Waiting for Worker on http://127.0.0.1:8787/health ..."
for _ in $(seq 1 25); do
  if curl -fsS http://127.0.0.1:8787/health >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! curl -fsS http://127.0.0.1:8787/health >/dev/null 2>&1; then
  echo "Worker failed to start. Recent logs:"
  tail -n 60 /tmp/checkin-worker.log || true
  exit 1
fi

echo "Worker is ready."
echo "Starting Expo..."
npm run start
