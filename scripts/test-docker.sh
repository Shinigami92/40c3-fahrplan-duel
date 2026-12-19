#!/usr/bin/env sh
# Runs the Playwright tests in the same Linux image as CI (see .github/workflows/deploy.yml), so screenshots match.
# Usage: pnpm test:docker [playwright args], e.g. pnpm test:docker --update-snapshots
set -eu
cd "$(dirname "$0")/.."
IMAGE=$(sed -n 's/^ *image: *\(mcr\.microsoft\.com\/playwright.*\)$/\1/p' .github/workflows/deploy.yml)
# name@digest without the tag: Docker Desktop refuses "name:tag@digest" together with --platform
IMAGE=$(echo "$IMAGE" | sed 's/:[^@/]*@/@/')
PNPM=$(sed -n 's/^ *"packageManager": *"pnpm@\([^"]*\)".*/\1/p' package.json)
# linux/amd64 like the CI runners, also on Apple silicon: arm64 renders text slightly differently.
# node_modules and the pnpm store live in Docker volumes: the host's (macOS) native binaries don't run on Linux.
exec docker run --rm --platform linux/amd64 --ipc=host \
  -v "$PWD":/work -w /work \
  -v 40c3-duel-node-modules:/work/node_modules \
  -v 40c3-duel-pnpm-store:/root/.local/share/pnpm \
  "$IMAGE" sh -c "npm install --global --silent pnpm@$PNPM && pnpm install --frozen-lockfile && pnpm build && pnpm exec playwright test \"\$@\"" sh "$@"
