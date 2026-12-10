#!/usr/bin/env bash
# Khoi dong ca 4 validator o che do nen, log ghi vao thu muc logs/
set -e
cd "$(dirname "$0")/.."
mkdir -p logs
for id in v1 v2 v3 v4; do
  if [ -f "logs/$id.pid" ] && kill -0 "$(cat logs/$id.pid)" 2>/dev/null; then
    echo "  $id da chay san (PID $(cat logs/$id.pid))"
    continue
  fi
  # Chay thang "node --import tsx" (khong qua npx) de moi node chi la MOT tien trinh
  # -> stop-all.sh tat dung tien trinh do, ke ca tren Windows (Git Bash)
  node --import tsx src/main.ts "$id" > "logs/$id.log" 2>&1 &
  echo $! > "logs/$id.pid"
  echo "  Da khoi dong $id (PID $!) -> logs/$id.log"
done
echo ""
echo "Xem log:      npm run logs"
echo "Theo doi:     npm run cli -- watch"
echo "Dung tat ca:  npm run stop:all"
