import express from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Vercel 服务器函数只允许写 /tmp；普通服务器写项目目录
const dataFile = process.env.VERCEL
  ? "/tmp/home-data.json"
  : path.join(__dirname, "data.json");
const distDir = path.join(__dirname, "..", "dist");
const PORT = process.env.PORT || 8050;

// 兼容不同运行目录（本地 server/ 与 Vercel 打包后的目录结构）
const resolveServerFile = (name) => {
  const candidates = [
    path.join(__dirname, name),
    path.join(__dirname, "..", "server", name),
    path.join(process.cwd(), "server", name),
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return candidates[0];
};

// 可选 Upstash Redis 持久化（Vercel 冷启动不丢数据）：
// 在环境变量里配置 UPSTASH_REDIS_REST_URL 与 UPSTASH_REDIS_REST_TOKEN 即自动启用
// 兼容两种命名：Upstash 官方（UPSTASH_*）与 Vercel Storage 集成（KV_REST_API_*）
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const REDIS_KEY = "home:data";

const defaultData = () => ({
  links: [],
  music: { apiTemplate: "", songs: [] },
  background: { type: "default", url: "" },
  site: {
    domain: "example.com",
    title: "Exampleの主页",
    description: "Hello World ! 这是一个示例主页",
    keywords: "無名,个人主页",
    author: "Example",
    icp: "",
    start: "2020-10-24",
    descHello: "Hello World !",
    descText: "这是我的个人主页，欢迎来做客～",
  },
  social: [],
  ui: {
    showClockIcon: false, // 花体字左侧图标（false = 隐藏）
    playerMode: "external", // external = 外显 | hitokoto = 单击一言打开
  },
  weather: {
    provider: "openmeteo", // openmeteo | wttr | amap
    city: "北京",
    amapKey: "",
  },
});

function readData() {
  try {
    return { ...defaultData(), ...JSON.parse(fs.readFileSync(dataFile, "utf-8")) };
  } catch {
    return defaultData();
  }
}

function writeData(data) {
  try {
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("配置写入失败:", e.message);
  }
  // 异步镜像到 Upstash（成功与否不影响主流程）
  if (REDIS_URL && REDIS_TOKEN) {
    fetch(`${REDIS_URL}/set/${REDIS_KEY}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(data)),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }
}

// 冷启动时从 Upstash 恢复配置（配置了才生效）
if (REDIS_URL && REDIS_TOKEN) {
  try {
    const res = await fetch(`${REDIS_URL}/get/${REDIS_KEY}`, {
      headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
      signal: AbortSignal.timeout(5000),
    });
    const json = await res.json();
    if (json && json.result) {
      const remote = JSON.parse(json.result);
      fs.writeFileSync(dataFile, JSON.stringify(remote, null, 2), "utf-8");
      console.log("已从 Upstash 恢复配置");
    }
  } catch (e) {
    console.error("Upstash 恢复失败（使用本地配置）:", e.message);
  }
}

/* ---------------- 管理员认证 ---------------- */

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const hashPassword = (salt, pwd) => sha256(salt + pwd);

// 会话（内存态，重启需重新登录）
const sessions = new Map(); // token -> 过期时间戳
const SESSION_TTL = 24 * 60 * 60 * 1000; // 24h
const loginAttempts = new Map(); // ip -> { count, resetAt }
const MAX_ATTEMPTS = 10;
const LOCK_TIME = 10 * 60 * 1000;

const clientIp = (req) =>
  (req.get("x-forwarded-for") || req.ip || "").split(",")[0].trim() || "unknown";

const createSession = () => {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, Date.now() + SESSION_TTL);
  return token;
};

const isValidToken = (req) => {
  const token = req.get("X-Admin-Token") || "";
  const exp = sessions.get(token);
  if (!exp) return false;
  if (Date.now() > exp) {
    sessions.delete(token);
    return false;
  }
  return true;
};

const requireAuth = (req, res, next) => {
  if (isValidToken(req)) return next();
  res.status(401).json({ error: "未登录或登录已过期" });
};

const checkPassword = (data, password) => {
  if (!data.adminHash || !data.adminSalt || !password) return false;
  return hashPassword(data.adminSalt, password) === data.adminHash;
};

const setPassword = (data, password) => {
  data.adminSalt = crypto.randomBytes(16).toString("hex");
  data.adminHash = hashPassword(data.adminSalt, password);
};

// 支持用环境变量 ADMIN_PASSWORD 预置密码（首次启动且未设置时生效）
if (process.env.ADMIN_PASSWORD) {
  const d = readData();
  if (!d.adminHash) {
    setPassword(d, process.env.ADMIN_PASSWORD);
    writeData(d);
    console.log("已通过环境变量初始化管理密码");
  }
}

/* ---------------- 认证接口 ---------------- */

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/auth/status", (req, res) => {
  const data = readData();
  res.json({ needSetup: !data.adminHash, authed: isValidToken(req) });
});

app.post("/api/auth/setup", (req, res) => {
  const data = readData();
  if (data.adminHash) return res.status(400).json({ error: "已设置过密码，请直接登录" });
  const { password } = req.body || {};
  if (!password || password.length < 6) {
    return res.status(400).json({ error: "密码至少 6 位" });
  }
  setPassword(data, password);
  writeData(data);
  res.json({ token: createSession() });
});

app.post("/api/auth/login", (req, res) => {
  const ip = clientIp(req);
  const attempt = loginAttempts.get(ip);
  if (attempt && attempt.count >= MAX_ATTEMPTS && Date.now() < attempt.resetAt) {
    return res.status(429).json({ error: "尝试次数过多，请 10 分钟后再试" });
  }
  const data = readData();
  const { password } = req.body || {};
  if (!data.adminHash) return res.status(400).json({ error: "尚未设置密码" });
  if (!checkPassword(data, password)) {
    const a = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + LOCK_TIME };
    a.count += 1;
    loginAttempts.set(ip, a);
    return res.status(401).json({ error: "密码错误" });
  }
  loginAttempts.delete(ip);
  res.json({ token: createSession() });
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  sessions.delete(req.get("X-Admin-Token") || "");
  res.json({ ok: true });
});

app.post("/api/auth/change-password", requireAuth, (req, res) => {
  const data = readData();
  const { oldPassword, newPassword } = req.body || {};
  if (!checkPassword(data, oldPassword)) {
    return res.status(401).json({ error: "原密码错误" });
  }
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: "新密码至少 6 位" });
  }
  setPassword(data, newPassword);
  writeData(data);
  // 使旧会话全部失效
  sessions.clear();
  res.json({ token: createSession() });
});

/* ---------------- API ---------------- */

// 全量配置（不含密码字段）；apiVersion 供后台检测服务端是否为旧版
app.get("/api/config", (req, res) => {
  const { adminHash, adminSalt, ...rest } = readData();
  res.json({ ...rest, apiVersion: 4 });
});

// 网站列表
app.get("/api/links", (req, res) => {
  res.json(readData().links || []);
});

app.post("/api/links", requireAuth, (req, res) => {
  const { icon = "Link", name, link } = req.body || {};
  if (!name || !link) return res.status(400).json({ error: "name 与 link 必填" });
  const data = readData();
  data.links = data.links || [];
  data.links.push({ icon, name, link });
  writeData(data);
  res.json(data.links);
});

app.put("/api/links", requireAuth, (req, res) => {
  const { list = [] } = req.body || {};
  const data = readData();
  data.links = (Array.isArray(list) ? list : []).map((l) => ({
    icon: String(l.icon || ""),
    name: String(l.name || ""),
    link: String(l.link || ""),
  }));
  writeData(data);
  res.json(data.links);
});

app.put("/api/links/:index", requireAuth, (req, res) => {
  const data = readData();
  const idx = Number(req.params.index);
  if (!data.links || !data.links[idx]) return res.status(404).json({ error: "条目不存在" });
  data.links[idx] = { ...data.links[idx], ...req.body };
  writeData(data);
  res.json(data.links);
});

app.delete("/api/links/:index", requireAuth, (req, res) => {
  const data = readData();
  const idx = Number(req.params.index);
  if (!data.links || !data.links[idx]) return res.status(404).json({ error: "条目不存在" });
  data.links.splice(idx, 1);
  writeData(data);
  res.json(data.links);
});

// 音乐配置（全局 API 模板 + 歌曲列表）
app.get("/api/music", (req, res) => {
  res.json(readData().music);
});

app.put("/api/music", requireAuth, (req, res) => {
  const { apiTemplate = "", songs = [] } = req.body || {};
  const data = readData();
  data.music = {
    apiTemplate: String(apiTemplate),
    songs: (Array.isArray(songs) ? songs : []).map((s) => ({
      name: String(s.name || ""),
      artist: String(s.artist || ""),
      vars: s.vars && typeof s.vars === "object" ? s.vars : {},
      url: String(s.url || ""),
      direct: !!s.direct, // true = 使用直链，忽略接口变量
    })),
  };
  writeData(data);
  res.json(data.music);
});

// 背景配置
app.get("/api/background", (req, res) => {
  res.json(readData().background);
});

app.put("/api/background", requireAuth, (req, res) => {
  const { type, url } = req.body || {};
  const data = readData();
  data.background = {
    type: ["default", "image", "video"].includes(type) ? type : "default",
    url: String(url || ""),
  };
  writeData(data);
  res.json(data.background);
});

// 站点信息（标题/描述/页脚/简介）
app.get("/api/site", (req, res) => {
  res.json(readData().site);
});

app.put("/api/site", requireAuth, (req, res) => {
  const data = readData();
  const allowed = [
    "domain", "title", "description", "keywords", "author",
    "icp", "start", "descHello", "descText",
  ];
  data.site = { ...data.site };
  for (const k of allowed) {
    if (k in (req.body || {})) data.site[k] = String(req.body[k] ?? "");
  }
  writeData(data);
  res.json(data.site);
});

// 联系方式（社交链接）
app.get("/api/social", (req, res) => {
  res.json(readData().social || []);
});

app.put("/api/social", requireAuth, (req, res) => {
  const { list = [] } = req.body || {};
  const data = readData();
  data.social = (Array.isArray(list) ? list : []).map((s) => ({
    name: String(s.name || ""),
    icon: String(s.icon || ""),
    tip: String(s.tip || ""),
    url: String(s.url || ""),
    // link = 跳转链接；contact = 页面内弹窗显示 info/qr
    type: s.type === "contact" ? "contact" : "link",
    info: String(s.info || ""),
    qr: String(s.qr || ""),
  }));
  writeData(data);
  res.json(data.social);
});

// UI 设置（图标 / 播放器位置）
app.get("/api/ui", (req, res) => {
  res.json(readData().ui);
});

app.put("/api/ui", requireAuth, (req, res) => {
  const { showClockIcon, playerMode } = req.body || {};
  const data = readData();
  data.ui = {
    showClockIcon: !!showClockIcon,
    playerMode: playerMode === "hitokoto" ? "hitokoto" : "external",
  };
  writeData(data);
  res.json(data.ui);
});

// 天气配置（接口 + 城市）
app.get("/api/weather", (req, res) => {
  res.json(readData().weather);
});

app.put("/api/weather", requireAuth, (req, res) => {
  const { provider, city, amapKey } = req.body || {};
  const data = readData();
  data.weather = {
    provider: ["openmeteo", "wttr", "amap"].includes(provider) ? provider : "openmeteo",
    city: String(city || ""),
    amapKey: String(amapKey || ""),
  };
  writeData(data);
  res.json(data.weather);
});

/* ---------------- 天气实况（服务端代理 + 多源兜底） ---------------- */

const wmoText = (code) => {
  const map = {
    0: "晴", 1: "晴", 2: "多云", 3: "阴", 45: "雾", 48: "雾",
    51: "毛毛雨", 53: "毛毛雨", 55: "毛毛雨", 56: "冻雨", 57: "冻雨",
    61: "小雨", 63: "中雨", 65: "大雨", 66: "冻雨", 67: "冻雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
    80: "阵雨", 81: "阵雨", 82: "暴雨", 85: "阵雪", 86: "阵雪",
    95: "雷阵雨", 96: "雷阵雨", 99: "雷暴",
  };
  return map[code] || "未知";
};
const DIRS = ["北风", "东北偏北风", "东北风", "东北偏东风", "东风", "东南偏东风", "东南风", "东南偏南风",
  "南风", "西南偏南风", "西南风", "西南偏西风", "西风", "西北偏西风", "西北风", "西北偏北风"];
const degToDir = (deg) => DIRS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
const shortToDir = (s) => {
  const i = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"].indexOf(String(s).toUpperCase());
  return i >= 0 ? DIRS[i] : s;
};
const kmhToLevel = (kmh) => {
  const t = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  for (let i = 0; i < t.length; i++) if (kmh < t[i]) return String(i);
  return "12";
};
const fetchJson = async (url, ms = 7000) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error("http " + res.status);
  return res.json();
};

const wxOpenMeteo = async (city) => {
  const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`);
  const loc = geo.results?.[0];
  if (!loc) throw new Error("城市未找到");
  const w = (await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code`)).current;
  return {
    city: loc.name, weather: wmoText(w.weather_code),
    temperature: String(Math.round(w.temperature_2m)),
    winddirection: degToDir(w.wind_direction_10m), windpower: kmhToLevel(w.wind_speed_10m),
  };
};
const wxWttr = async (city) => {
  const c = (await fetchJson(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=zh`, 9000)).current_condition?.[0];
  if (!c) throw new Error("wttr 返回为空");
  return {
    city, weather: c.lang_zh?.[0]?.value || c.weatherDesc?.[0]?.value || "未知",
    temperature: c.temp_C, winddirection: shortToDir(c.winddir16Point),
    windpower: kmhToLevel(Number(c.windspeedKmph)),
  };
};
const wxAmap = async (city, key) => {
  const lives = (await fetchJson(`https://restapi.amap.com/v3/weather/weatherInfo?city=${encodeURIComponent(city)}&key=${key}`)).lives?.[0];
  if (!lives) throw new Error("高德返回为空");
  return {
    city: lives.city || city, weather: lives.weather, temperature: lives.temperature,
    winddirection: (lives.winddirection || "").endsWith("风") ? lives.winddirection : lives.winddirection + "风",
    windpower: lives.windpower,
  };
};

app.get("/api/weather-now", async (req, res) => {
  const cfg = readData().weather || {};
  const city = cfg.city || "北京";
  const chain = [cfg.provider || "openmeteo", ...["openmeteo", "wttr", "amap"].filter((p) => p !== cfg.provider)];
  for (const p of chain) {
    try {
      let data;
      if (p === "openmeteo") data = await wxOpenMeteo(city);
      else if (p === "wttr") data = await wxWttr(city);
      else if (p === "amap" && cfg.amapKey) data = await wxAmap(city, cfg.amapKey);
      else continue;
      return res.json({ ...data, provider: p });
    } catch {
      // 尝试下一个数据源
    }
  }
  res.status(502).json({ error: "天气获取失败" });
});

/* ---------------- 后台管理页 ---------------- */

app.get(["/admin", "/admin/"], (req, res) => {
  res.sendFile(resolveServerFile("admin.html"));
});

/* ---------------- 前端静态资源 ---------------- */

app.use(express.static(distDir));

app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api")) {
    res.sendFile(path.join(distDir, "index.html"), (err) => {
      if (err) res.status(404).send("Not Found");
    });
  } else {
    next();
  }
});

// Vercel 由平台托管监听；普通服务器自行启动
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n  主页:  http://localhost:${PORT}`);
    console.log(`  后台:  http://localhost:${PORT}/admin\n`);
  });
}

export default app;
