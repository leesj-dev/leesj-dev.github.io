#!/bin/bash
# content/metrics.json을 다시 세고, 값이 바뀌었으면 커밋해서 push한다.
# Mac의 launchd(scripts/com.leesj.metrics.plist)가 매일 실행한다.
#
# 작업 중인 파일이 섞이지 않게 origin/master를 따로 꺼낸 worktree에서 커밋한다.
set -euo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
tree="$HOME/Library/Caches/leesj-metrics"
# 이 제목의 커밋은 커밋 수에서 뺀다(scripts/metrics.mjs).
subject='SLOC·커밋 수 자동 갱신'

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
set +u
. "$HOME/.nvm/nvm.sh" --no-use
nvm use --silent "$(cat "$repo/.nvmrc")"
set -u

date
git -C "$repo" fetch --quiet origin master
[ -e "$tree/.git" ] || { git -C "$repo" worktree prune; git -C "$repo" worktree add --quiet --detach "$tree" origin/master; }
git -C "$tree" reset --quiet --hard origin/master

# Git에 올리지 않는 로컬 소스 목록은 원래 폴더의 것을 쓴다.
rm -f "$tree/scripts/metrics.local.json"
[ ! -f "$repo/scripts/metrics.local.json" ] || cp "$repo/scripts/metrics.local.json" "$tree/scripts/"

PROJECTS_DIR=$(dirname "$repo") node "$tree/scripts/metrics.mjs"

# 측정 날짜만 달라졌으면 커밋하지 않는다.
if (cd "$tree" && node -e '
  const { execFileSync } = require("node:child_process");
  const projects = (text) => JSON.stringify(JSON.parse(text).projects);
  const before = execFileSync("git", ["show", "HEAD:content/metrics.json"], { encoding: "utf8" });
  const after = require("node:fs").readFileSync("content/metrics.json", "utf8");
  process.exit(projects(before) === projects(after) ? 0 : 1);
'); then
  echo '바뀐 값이 없습니다.'
  exit 0
fi

git -C "$tree" commit --quiet -m "$subject" content/metrics.json
git -C "$tree" push --quiet origin HEAD:master
echo '커밋하고 push했습니다.'

# 원래 폴더가 깨끗한 master이면 따라오게 해 둔다.
if [ "$(git -C "$repo" branch --show-current)" = master ] && [ -z "$(git -C "$repo" status --porcelain)" ]; then
  git -C "$repo" fetch --quiet origin master
  git -C "$repo" merge --quiet --ff-only origin/master || true
fi
