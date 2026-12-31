#!/usr/bin/env bash
set -euo pipefail

# Script đồng bộ nhanh dự án WorkZenChill lên GitHub
cd "$(dirname "$0")"

MSG="${1:-sync: cập nhật mã nguồn $(date '+%Y-%m-%d %H:%M')}"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo "❌ Thư mục chưa khởi tạo Git."
    exit 1
fi

git add -A
if git diff --cached --quiet; then
    echo "✅ Không có thay đổi mới để commit."
else
    git commit -m "$MSG"
fi

BRANCH="$(git branch --show-current)"
git push -u origin "$BRANCH"
echo "🚀 Đã đồng bộ lên GitHub (nhánh: $BRANCH)"
