#!/usr/bin/env bash
cd "$(dirname "$0")/.."
for id in v1 v2 v3 v4; do
  if [ -f "logs/$id.pid" ]; then
    pid=$(cat "logs/$id.pid")
    kill "$pid" 2>/dev/null && echo "  Da dung $id (PID $pid)" || echo "  $id khong con chay"
    rm -f "logs/$id.pid"
  fi
done
