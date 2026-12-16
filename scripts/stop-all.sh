#!/usr/bin/env bash
# Dừng mọi node do start-all.sh khởi động (gửi SIGTERM → node đóng cơ sở dữ liệu an toàn)
cd "$(dirname "$0")/.."
DIR="${TESTNET_DIR:-testnet}"
shopt -s nullglob
for pidfile in "$DIR"/logs/*.pid; do
  id="$(basename "$pidfile" .pid)"
  pid="$(cat "$pidfile")"
  kill "$pid" 2>/dev/null && echo "  Đã dừng $id (PID $pid)" || echo "  $id không còn chạy"
  rm -f "$pidfile"
done
