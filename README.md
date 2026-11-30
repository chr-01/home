<p>
<strong><h2>Home · 个人主页</h2></strong>
基于 <a href="https://github.com/imsyy/home">imsyy/home</a> 二次开发的动态个人主页：<br>
可视化后台管理 + 玻璃拟态音乐播放器 + 多源天气 + 视频背景，开箱即用
</p>

> **⚠️ 本项目为二次开发（重构版）**
> 原项目：[imsyy/home](https://github.com/imsyy/home)（MIT 协议）。
> 本仓库在原版基础上**重构了后端与后台管理系统**，新增大量功能（详见下方「二次开发改进」）。
> 感谢原作者 [imsyy](https://github.com/imsyy) 的开源工作。

### 预览

- [HLの主页](https://3ty.pw)（作者部署实例）

### 功能

**原版功能（保留）**

- [x] 载入动画 / 站点简介
- [x] Hitokoto 一言
- [x] 日期时间 / 时光进度条
- [x] 实时天气
- [x] 音乐播放器
- [x] 移动端适配
- [x] PWA 支持

**二次开发新增**

- [x] **可视化后台管理**（密码登录，分页管理：站点 / 网站 / 音乐 / 联系方式 / 背景 / 天气）
- [x] **玻璃拟态音乐播放器**（播放列表、进度条、支持接口变量与直链两种歌曲源）
- [x] **联系方式增强**：跳转链接 / 页面内玻璃弹窗（QQ号、微信号、二维码），图标下拉选择
- [x] **多源天气**：服务端代理 + Open-Meteo / wttr.in / 高德链式兜底，城市后台可配
- [x] **背景自定义**：内置随机壁纸 / 自定义图片 / 视频（静音循环）
- [x] **站点信息全后台可控**：标题、描述、页脚、主页大字（域名）、简介，改完刷新即生效
- [x] **UI 设置**：花体字图标开关、播放器位置（外显 / 一言打开·原版交互）、背景自定义，附**一键切换原版 UI**
- [x] **后台安全**：加盐哈希密码、登录会话、防暴力破解、接口不泄露敏感字段
- [x] 一键部署脚本 / Vercel 部署支持

### 二次开发改进（相对原版）

| 模块 | 改进内容 |
|---|---|
| **后端** | 新增 Node.js/Express 服务（配置持久化到 `server/data.json`），提供 REST API；支持密码认证与会话管理 |
| **后台** | 单文件分页管理界面：网站列表、音乐、联系方式、背景、天气、站点信息全部可视化配置，无需改代码重新构建 |
| **音乐** | 玻璃拟态播放器、播放列表；每首歌支持「接口变量」或「直链」二选一 |
| **联系方式** | 图标下拉预设（QQ/微信/GitHub 等 9 款 + 自定义）；支持页面内玻璃弹窗展示 QQ号/微信号/二维码 |
| **天气** | 服务端代理（访客不受网络限制），多数据源自动兜底 |
| **标题/页脚** | 加载期标题与站点标题统一；花体字随后台域名字段自动变化 |
| **移动端** | 修复控件重叠、弹窗过透等布局问题 |
| **部署** | `deploy.sh` 一键部署、`start.sh` 一键启停、Vercel Serverless 支持（可选 Upstash 持久化） |

### 部署

#### 方式一：服务器一键部署（推荐，全功能）

准备：一台 Linux 服务器（已装 Node.js ≥ 18 与 pm2），执行：

```bash
# 直连
bash -c "$(curl -fsSL https://raw.githubusercontent.com/chr-01/home/main/deploy.sh)"

# 国内网络不通时用镜像
bash -c "$(curl -fsSL https://gh-proxy.com/https://raw.githubusercontent.com/chr-01/home/main/deploy.sh)"
```

脚本会自动：拉取仓库 → 安装依赖 → 构建前端 → pm2 启动 → 自检输出结果。
**更新同理**：再次执行该命令即可（已有的后台配置 `server/data.json` 会自动保留）。

自定义安装目录：`bash deploy.sh /www/wwwroot/mysite`

> 使用宝塔面板的用户：新建站点后，将站点**反向代理到 `127.0.0.1:8050`** 即可。

#### 方式二：Vercel 部署

> ⚠️ Vercel 部署**强制要求配置数据库环境变量**（后台保存数据依赖它），未配置时构建会直接失败并给出指引。

1. Fork 本仓库，登录 [Vercel](https://vercel.com) → **Add New → Project** 导入仓库（框架选 Vite，其余默认）Deploy
2. **创建数据库（必做）**：
   - 在 Vercel 项目页面左侧菜单点 **Storage** → **Create** → 选择 **Upstash for Redis**（有免费套餐）
   - 创建数据库（名字随意），创建完成后点 **Connect to Project** 选择你的项目——环境变量会**自动注入**
   - 也可以在数据库的 `.env.local` 标签页里手动把 `KV_REST_API_URL` 和 `KV_REST_API_TOKEN` 两项复制到项目 Settings → Environment Variables
3. **重新 Deploy 一次**（环境变量只对新部署生效）
   - 在 Vercel 项目页面左侧菜单点 **Developments** → **右侧三个点**（如果没有三个点，请先进入你的项目，再点击Deployments！如果严格遵守本教程，项目名应该叫home） → 选择 **Redeploy**
4. （可选）构建期文案定制：添加 `VITE_*` 环境变量（见下方配置表）

两种变量命名都支持（任选其一即可）：

| 来源 | 变量名 |
|---|---|
| Vercel Storage 集成（自动注入） | `KV_REST_API_URL` + `KV_REST_API_TOKEN` |
| Upstash 控制台（手动配置） | `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` |

> 后台数据保存在 Upstash 中，**重新部署 / 冷启动都不会丢失**。
> 若不想要数据库又只是想看看效果：本地 `npm run dev` 即可（无需数据库）。

#### 方式三：手动部署

```bash
git clone https://github.com/chr-01/home.git
cd home
npm install
npm run build          # 构建前端，产物在 dist/
node server/index.js   # 或 pm2 start server/index.js --name home
```
#### 方式四：Cloudflare部署
-请查看[Cloudflare.md](https://github.com/chr-01/home/blob/main/CLOUDFLARE.md)

### 后台管理

- 地址：`https://你的域名/admin`
- **首次进入设置管理密码**（加盐哈希存储，支持修改密码）
- 分页管理：**站点设置 / 网站列表 / 音乐设置 / 联系方式 / UI 设置 / 天气设置**
- 所有修改保存后**主页刷新即生效**，无需重新部署
- 行为说明：
  - 音乐条目可开「使用直链」开关，与接口变量二选一
  - 联系方式选「弹窗显示」时点击图标弹出玻璃小窗（不跳转），选「跳转链接」则打开网址
  - **UI 设置**：花体字左侧图标显示开关、播放器位置（外显 / 一言打开·原版交互）、背景（随机/图片/视频）
  - **一键切换为原版 UI**：一键恢复 imsyy 原版风格（显示图标 + 一言打开播放器 + 默认背景）；
    一言打开模式下与原版交互一致：悬停一言卡片顶部浮现「打开音乐播放器」条，点击打开播放器；
    点击一言文字任何时候都切换下一条。全新安装默认为：隐藏图标 + 默认背景 + 外显播放器

### 配置说明

后台可配置的全部内容（`server/data.json` 持久化）：

| 配置 | 说明 |
|---|---|
| 站点设置 | 页面标题、描述、关键词、域名（主页大花体字）、页脚作者/备案/建站日期、简介两行 |
| 网站列表 | 卡片名称、链接、图标（下拉预设或自定义） |
| 音乐 | 接口模板（`{id}` 等变量）+ 歌曲列表（变量模式 / 直链模式） |
| 联系方式 | 图标、名称、悬停提示、行为（跳转/弹窗）、链接或弹窗文字与二维码 |
| UI 设置 | 花体字图标开关、播放器位置（外显 / 一言打开·原版交互）、背景（随机 / 图片 URL / 视频 URL） |
| 天气 | 数据源（Open-Meteo / wttr.in / 高德）、城市、高德 Key（选填） |

构建期兜底文案在 `.env` 中（后台未配置时使用），主要字段：

```bash
VITE_SITE_NAME = "Exampleの主页"      # 页面标题兜底
VITE_SITE_URL = "example.com"        # 主页大字兜底
VITE_CREDIT_NAME = "Example"         # 页脚固定署名（构建时确定）
VITE_CREDIT_URL = "https://github.com/example"
```

### 目录结构

```
home/
├── api/index.js        # Vercel Serverless 入口
├── deploy.sh           # 一键部署脚本
├── start.sh            # 一键启动/重启脚本
├── server/
│   ├── index.js        # Express 后端（API + 静态资源 + 认证）
│   ├── admin.html      # 后台管理界面（单文件分页）
│   └── data.json       # 运行时配置（后台保存的数据）
├── src/                # Vue 3 前端源码
├── public/             # 静态资源（图标/壁纸/字体）
├── vercel.json         # Vercel 部署配置
└── vite.config.js      # Vite 构建配置
```

### 本地开发

```bash
npm install
npm run dev             # 前端开发（热更新）
node server/index.js    # 另开终端启动后端
npm run build           # 构建生产版本
```

### 致谢

- 原项目：[imsyy/home](https://github.com/imsyy/home)（MIT License）
- 天气数据：[Open-Meteo](https://open-meteo.com) / [wttr.in](https://wttr.in) / 高德开放平台
- 一言：[Hitokoto](https://hitokoto.cn)

### License

[MIT](./LICENSE) Copyright © 2024 imsyy（原作者） & chr-01（二次开发）
