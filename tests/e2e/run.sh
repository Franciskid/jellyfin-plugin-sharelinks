#!/usr/bin/env bash
# Runs the guest flow against real Jellyfin servers in Docker.
#
#   tests/e2e/run.sh                 # 10.11.11 and 12.4
#   tests/e2e/run.sh 12.4 10.11.0    # any image tags of jellyfin/jellyfin
#
# Needs docker and python3. Builds the plugin, starts each server on an empty
# config with a tiny generated show, then checks what a guest can list, play and
# leave behind. Exits non-zero on the first version that fails.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
VERSIONS=("$@")
[ ${#VERSIONS[@]} -eq 0 ] && VERSIONS=(10.11.11 12.4)
PORT=${SHARELINKS_E2E_PORT:-18096}
WORK=$(mktemp -d)
NAME=sharelinks-e2e
trap 'docker rm -f $NAME >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT

echo "e2e: building the plugin"
mkdir -p "$WORK/plugin"
docker run --rm -v "$ROOT:/src:ro" -v "$WORK/plugin:/out" -v sharelinks-nuget:/root/.nuget/packages mcr.microsoft.com/dotnet/sdk:9.0 \
  sh -c "cp -r /src /tmp/src && dotnet build /tmp/src/Jellyfin.Plugin.ShareLinks/Jellyfin.Plugin.ShareLinks.csproj -c Release -o /tmp/b -v q -nologo >/dev/null && cp /tmp/b/Jellyfin.Plugin.ShareLinks.dll /out/"
cp "$ROOT/Jellyfin.Plugin.ShareLinks/meta.json" "$WORK/plugin/"

for version in "${VERSIONS[@]}"; do
  echo "e2e: Jellyfin $version"
  run="$WORK/$version"
  mkdir -p "$run/config/plugins/ShareLinks" "$run/cache" "$run/media"
  cp "$WORK/plugin/"* "$run/config/plugins/ShareLinks/"

  # Two seasons of two one-minute episodes, made with the server's own ffmpeg.
  docker run --rm --entrypoint sh -v "$run/media:/media" "jellyfin/jellyfin:$version" -c '
    for s in 1 2; do d="/media/Shows/Test Show (2020)/Season 0$s"; mkdir -p "$d"; for e in 1 2; do
      /usr/lib/jellyfin-ffmpeg/ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x240:rate=10 -f lavfi -i sine \
        -t 60 -c:v libx264 -preset ultrafast -c:a aac -shortest "$d/Test Show S0${s}E0${e}.mkv"; done; done'

  docker rm -f $NAME >/dev/null 2>&1 || true
  docker run -d --name $NAME -p "$PORT:8096" -v "$run/config:/config" -v "$run/cache:/cache" -v "$run/media:/media:ro" "jellyfin/jellyfin:$version" >/dev/null
  if ! python3 "$ROOT/tests/e2e/check.py" "http://localhost:$PORT"; then
    echo "e2e: FAILED on Jellyfin $version. Server log tail:"
    docker logs $NAME 2>&1 | tail -40
    exit 1
  fi
done

echo "e2e: all passed (${VERSIONS[*]})"
