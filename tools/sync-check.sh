#!/usr/bin/env bash
# GitHub とローカルの差分を報告する（セッション開始時のフックから実行）。
# 何も書き換えない：fetch して状況を表示するだけ。取り込みは CLAUDE.md の「同期」の手順で行う。
cd "$(dirname "$0")/.." || exit 0

echo "=== 同期チェック（tools/sync-check.sh）==="

if ! git fetch --prune --quiet origin 2>/dev/null; then
  echo "GitHub に接続できませんでした（オフライン？）。手元の情報だけで表示します。"
fi

branch=$(git rev-parse --abbrev-ref HEAD)
echo "現在のブランチ: $branch"

# 未コミットの変更
changes=$(git status --porcelain)
if [ -n "$changes" ]; then
  echo "未コミットの変更あり（取り込む前にコミットすること）:"
  echo "$changes" | sed 's/^/  /'
fi

# main と origin/main の差
if git rev-parse --verify -q origin/main >/dev/null; then
  read -r ahead behind < <(git rev-list --left-right --count main...origin/main)
  if [ "$ahead" = 0 ] && [ "$behind" = 0 ]; then
    echo "main は origin/main と同じです。"
  else
    [ "$behind" != 0 ] && echo "main は origin/main より $behind コミット遅れています（取り込みが必要）。"
    [ "$ahead" != 0 ] && echo "main は origin/main より $ahead コミット進んでいます（push が必要）。"
  fi
fi

# main に未取り込みのリモートブランチ（クラウドの作業）
pending=0
for b in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin/ | grep -v -e '^origin$' -e '^origin/HEAD$' -e '^origin/main$'); do
  n=$(git rev-list --count "main..$b")
  if [ "$n" != 0 ]; then
    pending=1
    if git merge-base --is-ancestor main "$b"; then how="早送りで取り込み可"; else how="main と分岐（通常のマージが必要）"; fi
    echo "未取り込みのブランチ: $b（$n コミット、$how）"
    git log --format='    %h %s' "main..$b" | head -10
  else
    echo "取り込み済みのブランチ（GitHub 上で削除してよい）: $b"
  fi
done
[ "$pending" = 0 ] && echo "未取り込みのクラウドのブランチはありません。"

# 配布版が古くないか
dist="dist/pc/PDF校正ツール.html"
if [ ! -f "$dist" ]; then
  echo "配布版 $dist がありません（node build.mjs が必要）。"
elif [ -n "$(find packages apps build.mjs -newer "$dist" -type f 2>/dev/null | head -1)" ]; then
  echo "src が配布版より新しいので、node build.mjs が必要です。"
fi
exit 0
