#!/usr/bin/env bash
# Xoá dữ liệu chuỗi của mọi node (giữ nguyên khoá, genesis, cấu hình) để chạy lại từ block 0
cd "$(dirname "$0")/.."
DIR="${TESTNET_DIR:-testnet}"
bash scripts/stop-all.sh
rm -rf "$DIR"/nodes/*/data "$DIR"/logs
echo "  Đã xoá dữ liệu chuỗi trong $DIR/nodes/*/data"
