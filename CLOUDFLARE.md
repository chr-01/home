# Cloudflare 部署指南

本项目可部署在 **Cloudflare Workers / Pages** 上，数据库使用 Cloudflare 自家的 **Workers KV**（免费 1GB，装一份站点配置绰绰有余）。

> 本文是补充文档；一键部署 / Vercel / 手动部署见 `README.md`。

## 架构说明

| 组件 | 说明 |
|---|---|
| 前端 | Vite 构建的 `dist/`，由 Cloudflare 静态资源托管 |
| API | `worker.js`（Workers）/ `functions/api/[[path]].js`（Pages），逻辑在 `api-handler.js` |
| 数据库 | Workers KV 绑定 `HOME_CONFIG`（配置以 JSON 存一个键，改完即存） |
| 后台 | `/admin`（`_redirects` 重写到 `admin.html`），登录后可视化管理 |

## 部署步骤（Workers，推荐）

1. Cloudflare 控制台 → **Workers & Pages** → **Create** → **Worker / Import a repository** → 选择你的仓库
2. 构建设置（已自动识别）：构建命令 `npm run build`，输出目录 `dist` → **Deploy**
   > 项目根目录的 `wrangler.toml` 已显式声明入口与静态资源，兼容 Vite 4（无需升级 Vite）
3. **创建 KV 数据库**（后台保存数据用）：
   - 左侧 **KV** → **Create namespace**（名字随意，如 `home-config`）
4. **绑定到 Worker**：进入 `home` Worker → **Settings → Bindings** → **Add** → **KV namespace**
   - Variable name 填 `HOME_CONFIG`（必须一模一样）
   - Namespace 选刚创建的 → **Deploy**（绑定需要一次新部署才生效）
5. 打开 `https://你的域名/admin` 设置管理密码 → 开始配置站点

也可以用命令行创建并填入 `wrangler.toml`：

```bash
npx wrangler kv namespace create HOME_CONFIG
# 把输出的 id 填入 wrangler.toml 中注释掉的 [[kv_namespaces]] 段落并取消注释
```

## 部署步骤（Pages）

1. **Workers & Pages** → **Create** → **Pages** → Connect to repository
2. 构建命令 `npm run build`，输出目录 `dist`
3. 项目 → **Settings → Functions → KV namespace bindings** → 添加变量 `HOME_CONFIG` → 选择 KV 命名空间
4. 重新部署后访问 `/admin` 使用

## 环境变量清单

| 变量 | 必需 | 作用 |
|---|---|---|
| `HOME_CONFIG`（KV 绑定） | ✅ | 站点配置持久化（缺失时 API 会返回明确的错误提示） |
| `VITE_*`（可选） | – | 构建期兜底文案，与 README 配置表一致 |

> 与 Vercel 版不同：Cloudflare 用 **KV 绑定**而不是 `UPSTASH_*` 环境变量；两套后端接口行为完全一致。

## 常见问题

- **后台保存后刷新就丢？** KV 绑定没配（`HOME_CONFIG`）。看 API 返回的错误提示，按上面第 4 步绑定后重新部署。
- **`/admin` 打开 404？** 确认构建产物里有 `admin.html` 与 `_redirects`（`npm run build` 会自动生成）。
- **修改了 `wrangler.toml`/绑定？** 需要重新触发一次部署。
