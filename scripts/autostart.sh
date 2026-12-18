#!/bin/bash
# Start Second Brain OS automatically when you log in on your Mac (launchd LaunchAgents).
#
#   scripts/autostart.sh install    build the dashboard and start both services, now and at every login
#   scripts/autostart.sh uninstall  stop them and remove the autostart
#   scripts/autostart.sh status     show whether they run
#   scripts/autostart.sh restart    rebuild the dashboard and restart both (after code changes)
#
# Two services, both only reachable from this computer (127.0.0.1):
#   API        http://127.0.0.1:8787  (reads .env; keys are never logged)
#   Dashboard  http://127.0.0.1:4173  (the built app; install it from here into your Dock)
# Logs: ~/Library/Logs/SecondBrainOS/
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AGENTS="$HOME/Library/LaunchAgents"
LOGS="$HOME/Library/Logs/SecondBrainOS"
NODE="$(command -v node || true)"
API_LABEL="com.secondbrainos.api"
WEB_LABEL="com.secondbrainos.dashboard"
DOMAIN="gui/$(id -u)"
PATHS="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

[ -n "$NODE" ] || { echo "Node.js niet gevonden. Installeer Node en probeer opnieuw." >&2; exit 1; }

plist() { # label workdir args...
  local label="$1" dir="$2"; shift 2
  local args=""
  for a in "$NODE" "$@"; do args+="    <string>${a}</string>"$'\n'; done
  cat > "$AGENTS/$label.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${label}</string>
  <key>ProgramArguments</key>
  <array>
${args}  </array>
  <key>WorkingDirectory</key>
  <string>${dir}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${PATHS}</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <key>ProcessType</key>
  <string>Background</string>
  <key>StandardOutPath</key>
  <string>${LOGS}/${label#com.secondbrainos.}.log</string>
  <key>StandardErrorPath</key>
  <string>${LOGS}/${label#com.secondbrainos.}.log</string>
</dict>
</plist>
EOF
  plutil -lint -s "$AGENTS/$label.plist"
}

loaded() { launchctl print "$DOMAIN/$1" >/dev/null 2>&1; }

# bootout returns before launchd has finished removing the job; bootstrapping
# again too early fails with "Input/output error" and leaves it stopped.
stop() {
  for l in "$API_LABEL" "$WEB_LABEL"; do
    launchctl bootout "$DOMAIN/$l" 2>/dev/null || true
    for _ in $(seq 1 50); do loaded "$l" || break; sleep 0.2; done
  done
}

start() {
  for l in "$API_LABEL" "$WEB_LABEL"; do
    for try in 1 2 3 4 5; do
      launchctl bootstrap "$DOMAIN" "$AGENTS/$l.plist" 2>/dev/null && break
      loaded "$l" && break
      [ "$try" = 5 ] && { echo "Kon $l niet starten." >&2; return 1; }
      sleep 1
    done
  done
}

# Restart in place (kill and relaunch) without unloading; load if missing.
kick() {
  for l in "$API_LABEL" "$WEB_LABEL"; do
    if loaded "$l"; then launchctl kickstart -k "$DOMAIN/$l"; else start_one "$l"; fi
  done
}

start_one() {
  local l="$1"
  for try in 1 2 3 4 5; do
    launchctl bootstrap "$DOMAIN" "$AGENTS/$l.plist" 2>/dev/null && return 0
    loaded "$l" && return 0
    sleep 1
  done
  echo "Kon $l niet starten." >&2; return 1
}

build() {
  echo "Dashboard bouwen…"
  (cd "$ROOT" && npm run build --silent >/dev/null)
}

case "${1:-status}" in
  install)
    mkdir -p "$AGENTS" "$LOGS"
    build
    stop
    plist "$API_LABEL" "$ROOT/apps/api" "$ROOT/node_modules/tsx/dist/cli.mjs" "--env-file-if-exists=../../.env" "src/main.ts"
    plist "$WEB_LABEL" "$ROOT/apps/dashboard" "$ROOT/node_modules/vite/bin/vite.js" "preview" "--strictPort"
    start
    echo "Aan. Open http://127.0.0.1:4173 en installeer de app (Safari: Archief → Zet in Dock)."
    ;;
  restart)
    build
    kick
    echo "Opnieuw gestart."
    ;;
  uninstall)
    stop
    rm -f "$AGENTS/$API_LABEL.plist" "$AGENTS/$WEB_LABEL.plist"
    echo "Uit. Second Brain OS start niet meer vanzelf. (Logs blijven in $LOGS.)"
    ;;
  status)
    for l in "$API_LABEL" "$WEB_LABEL"; do
      if launchctl print "$DOMAIN/$l" >/dev/null 2>&1; then
        echo "$l: $(launchctl print "$DOMAIN/$l" | awk -F'= ' '/^\tstate/{print $2; exit}')"
      else
        echo "$l: niet ingesteld"
      fi
    done
    ;;
  *)
    echo "Gebruik: $0 install | uninstall | status | restart" >&2
    exit 2
    ;;
esac
