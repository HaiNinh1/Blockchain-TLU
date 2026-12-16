#!/usr/bin/env bash
# Khởi động toàn bộ node của testnet/ ở chế độ nền (mỗi node một tiến trình).
# Log: testnet/logs/<id>.log   PID: testnet/logs/<id>.pid
set -e
cd "$(dirname "$0")/.."
DIR="${TESTNET_DIR:-testnet}"
if [ ! -f "$DIR/genesis.json" ]; then
  echo "Chưa có mạng trong $DIR/. Tạo trước bằng:  npm run testnet"
  exit 1
fi
mkdir -p "$DIR/logs"
for cfg in "$DIR"/nodes/*/config.json; do
  id="$(basename "$(dirname "$cfg")")"
  pidfile="$DIR/logs/$id.pid"
  if [ -f "$pidfile" ] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
    echo "  $id đã chạy sẵn (PID $(cat "$pidfile"))"
    continue
  fi
  # Gọi thẳng node (không qua npx/npm) để mỗi node là MỘT tiến trình → stop-all tắt đúng tiến trình đó
  node --disable-warning=ExperimentalWarning --import tsx src/main.ts --config "$cfg" > "$DIR/logs/$id.log" 2>&1 &
  echo $! > "$pidfile"
  port="$(grep -o '"port": *[0-9]*' "$cfg" | grep -o '[0-9]*$')"
  echo "  Đã khởi động $id (PID $!)  http://127.0.0.1:$port   log: $DIR/logs/$id.log"
done
echo ""
echo "Giao diện web:  http://127.0.0.1:4001/ui/"
echo "Theo dõi:       npm run cli -- watch"
echo "Kịch bản demo:  npm run cli -- scenario"
echo "Dừng tất cả:    npm run stop:all"
