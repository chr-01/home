#!/usr/bin/env bash
# ============ 主页一键启动/重启脚本 ============
# 用法：bash /www/wwwroot/home/start.sh
set -e
cd "$(dirname "$0")"
echo "==> 工作目录: $(pwd)"

if [ ! -f server/index.js ]; then
  echo "✗ server/index.js 不存在！"
  echo "  多半是解压时套娃了（目录变成了 home/home）"
  echo "  修复：mv /www/wwwroot/home/home/* /www/wwwroot/home/ && rm -rf /www/wwwroot/home/home"
  exit 1
fi

if [ ! -d node_modules/express ]; then
  echo "==> 首次运行，安装依赖（约 1 分钟）..."
  npm install --omit=dev
fi

echo "==> 重启 pm2 服务..."
pm2 delete home 2>/dev/null || true
pm2 start "$(pwd)/server/index.js" --name home
pm2 save >/dev/null 2>&1 || true

sleep 1
echo "==> pm2 状态:"
pm2 status home || true

echo "==> 自检:"
if curl -s --max-time 5 http://127.0.0.1:8050/api/auth/status | grep -q needSetup; then
  echo "✓ 服务正常！访问 https://你的域名/ 和 /admin"
else
  echo "✗ 服务未响应，最近日志如下（截图发我）:"
  pm2 logs home --lines 15 --nostream || true
fi
