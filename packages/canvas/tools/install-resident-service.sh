#!/usr/bin/env bash
# Install (or update) the resident agent as a systemd user service that restarts itself.
# Usage: tools/install-resident-service.sh <https://site>
# Optional: PAIRED_CLAUDE_BIN=<path to the Claude Code command to use>
set -euo pipefail
site="${1:?usage: install-resident-service.sh https://your-paired-site}"
here="$(cd "$(dirname "$0")/.." && pwd)"
secret="$HOME/.config/paired/resident-secret"
app="$HOME/.local/share/paired"
unit="$HOME/.config/systemd/user/paired-resident.service"
claude="${PAIRED_CLAUDE_BIN:-$(command -v claude)}"
[ -s "$secret" ] || { echo "Put the server's CANVAS_RESIDENT_SECRET in $secret first." >&2; exit 1; }
chmod 600 "$secret"
mkdir -p "$app" "$(dirname "$unit")"
# One file, so the service does not depend on this checkout.
(cd "$here" && node -e '
  const { createRequire } = require("node:module");
  const vite = createRequire(require.resolve("vite/package.json", { paths: [process.cwd()] }));
  vite("esbuild").buildSync({ entryPoints: ["tools/resident-agent.ts"], bundle: true, platform: "node", format: "esm", outfile: process.argv[1], logLevel: "warning" });
' "$app/resident-agent.mjs.new")
mv "$app/resident-agent.mjs.new" "$app/resident-agent.mjs"
cat > "$unit" <<UNIT
[Unit]
Description=Paired: answers questions written on $site with this computer's Claude login
StartLimitIntervalSec=0

[Service]
Environment=PAIRED_URL=$site
Environment=PAIRED_RESIDENT_SECRET_FILE=$secret
Environment=PAIRED_CLAUDE_BIN=$claude
ExecStart=$(command -v node) $app/resident-agent.mjs
Restart=always
RestartSec=10
MemoryMax=1G
NoNewPrivileges=yes
PrivateTmp=yes

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable paired-resident
systemctl --user restart paired-resident
systemctl --user --no-pager status paired-resident | head -5
echo "To keep it running while you are signed out: loginctl enable-linger"
