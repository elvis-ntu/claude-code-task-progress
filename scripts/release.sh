#!/usr/bin/env bash
# 一個指令發版：測試 → 升版號 → 提交 → 推上 GitHub → 確認 GitHub 上真的是新版 → 更新這台電腦。
#
#   scripts/release.sh -m "這版改了什麼"            # 升 patch（0.2.28 → 0.2.29）
#   scripts/release.sh minor -m "..."              # 升 minor（0.2.28 → 0.3.0）；major 同理
#   scripts/release.sh 0.3.0 -m "..."              # 指定版本
#
# 為什麼要有它（2026-12-17）：Claude Code 只看 plugin.json 的 version 判斷有沒有新版，
# 推了程式碼忘了升版號，每台電腦都以為自己是最新的；步驟又多（升版、提交、推、marketplace update、
# plugin update、reload），漏一步就「更新失敗」。這裡把能自動的全做完，最後只剩 /reload-plugins 要人打。
set -euo pipefail

die() { printf '\n✖ %s\n' "$*" >&2; exit 1; }
step() { printf '\n▶ %s\n' "$*"; }

cd "$(dirname "$0")/.."
MANIFEST=.claude-plugin/plugin.json
NAME=task-progress

bump=patch
msg=
while [ $# -gt 0 ]; do
  case "$1" in
    -m) [ $# -ge 2 ] || die "-m needs a message"; msg="$2"; shift 2 ;;
    patch|minor|major) bump="$1"; shift ;;
    [0-9]*.[0-9]*.[0-9]*) bump="$1"; shift ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    *) die "unknown argument: $1 (see --help)" ;;
  esac
done
[ -n "$msg" ] || die 'a message is required: scripts/release.sh -m "what changed"'

# ---- 1. 分支與遠端：只從 main 發，而且不能落後 GitHub（別台電腦推過的話先 pull）
step "Checking the branch"
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$branch" = main ] || die "release from main (now on $branch)"
git fetch -q origin main
behind=$(git rev-list --count HEAD..origin/main)
[ "$behind" = 0 ] || die "this copy is $behind commit(s) behind GitHub: run git pull first"

# ---- 2. 測試與驗證：任何一項失敗就不發
step "Running the tests"
out=$(claude plugin test . 2>&1) || { printf '%s\n' "$out" | tail -40; die "tests failed"; }
if printf '%s\n' "$out" | grep -q '(fail)'; then
  printf '%s\n' "$out" | grep -A6 '(fail)'; die "tests failed"
fi
printf '  %s tests passed\n' "$(printf '%s\n' "$out" | grep -c '(pass)')"
claude plugin validate . >/dev/null 2>&1 || { claude plugin validate . 2>&1 | tail -20; die "validation failed"; }

# ---- 3. 新版本號
old=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "$MANIFEST" | head -1)
[ -n "$old" ] || die "no version in $MANIFEST"
IFS=. read -r ma mi pa <<<"$old"
case "$bump" in
  patch) new="$ma.$mi.$((pa + 1))" ;;
  minor) new="$ma.$((mi + 1)).0" ;;
  major) new="$((ma + 1)).0.0" ;;
  *) new="$bump" ;;
esac
[ "$new" != "$old" ] || die "the new version equals the current one ($old)"
step "Version $old → $new"

# 更新說明（README 最上面連過去的那份）要先寫好這一版改了什麼，沒寫就不發：README 寫著最新版號，點進去卻找不到
for f in docs/release-notes.md docs/release-notes.zh-TW.md; do
  grep -qE "^## ${new//./\\.}( |\$)" "$f" || die "$f has no \"## $new\" section: write what changed there first"
done

# sed -i 在 macOS 和 Git Bash 寫法不同：寫到暫存檔再搬回來
sed "s/\"version\":[[:space:]]*\"$old\"/\"version\": \"$new\"/" "$MANIFEST" > "$MANIFEST.tmp" && mv "$MANIFEST.tmp" "$MANIFEST"
grep -q "\"version\": \"$new\"" "$MANIFEST" || die "could not write the version into $MANIFEST"
# 每種語言的 README 最上面寫著目前最新版號（<!-- version -->X<!-- /version -->），一起換掉
for f in README*.md; do
  sed "s|<!-- version -->[^<]*<!-- /version -->|<!-- version -->$new<!-- /version -->|" "$f" > "$f.tmp" && mv "$f.tmp" "$f"
  grep -q "<!-- version -->$new<!-- /version -->" "$f" || die "could not write the version into $f"
done

# ---- 4. 提交並推上 GitHub
step "Committing and pushing"
git add -A
case "$msg" in *"$new"*) full="$msg" ;; *) full=$(printf '%s\n' "$msg" | sed "1s/\$/; bump to $new/") ;; esac
printf '%s\n' "$full" | git commit -q -F -
git push -q origin main
printf '  pushed %s\n' "$(git rev-parse --short HEAD)"

# ---- 5. 確認 GitHub 上真的是新版（用 API，不用有快取的 raw.githubusercontent.com）
step "Checking GitHub"
repo=$(git remote get-url origin | sed -E 's#(git@github.com:|https://github.com/)##; s#\.git$##')
seen=
for _ in $(seq 1 20); do
  seen=$(curl -fsS -H 'Accept: application/vnd.github.raw' "https://api.github.com/repos/$repo/contents/$MANIFEST" 2>/dev/null \
    | sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' | head -1) || true
  [ "$seen" = "$new" ] && break
  sleep 3
done
[ "$seen" = "$new" ] || die "GitHub still shows ${seen:-nothing} instead of $new"
printf '  GitHub has %s\n' "$new"

# ---- 6. 更新這台電腦：先 marketplace（不然 plugin update 看舊清單），再外掛，最後確認
step "Updating this computer"
id=$(claude plugin list --json 2>/dev/null | grep -o "\"$NAME@[^\"]*\"" | head -1 | tr -d '"') || true
if [ -z "$id" ]; then
  printf '  %s is not installed from a marketplace here; skipped\n' "$NAME"
else
  claude plugin marketplace update "${id#*@}" >/dev/null
  claude plugin update "$id" >/dev/null
  have=$(claude plugin list --json 2>/dev/null | tr -d '\n' | grep -o "\"id\": *\"$id\"[^}]*" | sed -n 's/.*"version": *"\([^"]*\)".*/\1/p')
  [ "$have" = "$new" ] || die "this computer still has ${have:-unknown} after updating; run: claude plugin marketplace update ${id#*@} && claude plugin update $id"
  printf '  installed %s (%s)\n' "$new" "$id"
fi

printf '\n✔ Released %s. In each open Claude Code session run /reload-plugins.\n' "$new"
printf '  Other computers: /task-progress version shows where each one stands; /task-progress update brings it up to date.\n'
