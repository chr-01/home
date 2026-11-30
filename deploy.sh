#!/usr/bin/env bash
# ============================================================
#  無名の主页 · 重构版 一键部署脚本
#  用法（服务器上执行其一）：
#    bash -c "$(curl -fsSL https://raw.githubusercontent.com/chr-01/home/main/deploy.sh)"
#    bash -c "$(curl -fsSL https://gh-proxy.com/https://raw.githubusercontent.com/chr-01/home/main/deploy.sh)"
#  可选参数：指定安装目录（默认 /www/wwwroot/home）
#    bash deploy.sh /www/wwwroot/home
# ============================================================
set -e

REPO_GIT="https://github.com/chr-01/home.git"
REPO_ZIP="https://gh-proxy.com/https://github.com/chr-01/home/archive/refs/heads/main.zip"
TARGET="${1:-/www/wwwroot/home}"

echo "==> 目标目录: $TARGET"
mkdir -p "$TARGET"

# ---- 备份已有配置（后台保存的数据） ----
BACKUP=""
if [ -f "$TARGET/server/data.json" ]; then
  BACKUP="$(mktemp)"
  cp "$TARGET/server/data.json" "$BACKUP"
  echo "==> 已备份现有配置（更新后自动恢复）"
fi

# ---- 拉取代码：git 优先，不通走镜像 zip ----
TMP="$(mktemp -d)"
if git clone --depth 1 "$REPO_GIT" "$TMP/repo" >/dev/null 2>&1; then
  echo "==> 代码拉取成功（git）"
else
  echo "==> git 直连失败，改用镜像下载..."
  curl -fsSL "$REPO_ZIP" -o "$TMP/repo.zip"
  unzip -q "$TMP/repo.zip" -d "$TMP"
  mv "$TMP"/home-* "$TMP/repo"
  echo "==> 代码拉取成功（镜像）"
fi

# ---- 覆盖文件（保留 node_modules 与 data.json） ----
cp -r "$TMP/repo/." "$TARGET/"
[ -n "$BACKUP" ] && cp "$BACKUP" "$TARGET/server/data.json" && echo "==> 配置已恢复"
rm -rf "$TMP"

# ---- 安装依赖并构建前端 ----
cd "$TARGET"
echo "==> 安装依赖（首次约 1-2 分钟）..."
npm install >/dev/null 2>&1 || npm install
echo "==> 构建前端..."
npm run build

# ---- 重启服务 ----
echo "==> 启动服务..."
pm2 delete home >/dev/null 2>&1 || true
pm2 start "$(pwd)/server/index.js" --name home >/dev/null 2>&1
pm2 save >/dev/null 2>&1 || true
sleep 1

# ---- 自检 ----
if curl -s --max-time 5 http://127.0.0.1:8050/api/auth/status | grep -q needSetup; then
  echo ""
  echo "  ✓ 部署完成！"
  echo "  - 主页: http://你的服务器IP:8050 或绑定域名"
  echo "  - 后台: http://你的域名/admin （首次进入请设置管理密码）"
  echo "  - 如用宝塔，请将站点反向代理到 127.0.0.1:8050"
else
  echo ""
  echo "  ✗ 服务未响应，请查看日志（截图反馈）:"
  pm2 logs home --lines 15 --nostream || true
fi
