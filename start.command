#!/bin/bash
cd "$(dirname "$0")"
if command -v python3 >/dev/null 2>&1; then
  python3 server.py
else
  echo "没找到 Python 3，请先安装：https://www.python.org/downloads/"
fi
read -p "按回车键关闭…"
