/**
 * Cloudflare Pages Functions 入口（/api/* 全部接口）
 * 数据库：Workers KV 绑定 HOME_CONFIG（存一个 JSON 配置）
 * 接口行为与 server/index.js（Express 版）完全一致
 */

const API_VERSION = 4;
const SESSION_TTL = 24 * 60 * 60; // 24h

/* ---------------- 默认配置 ---------------- */

const defaultData = () => ({
  links: [],
  music: { apiTemplate: "", songs: [] },
  background: { type: "default", url: "" },
  site: {
    domain: "example.com",
    title: "Exampleの主页",
    description: "Hello World ! 这是一个示例主页",
    keywords: "Example,个人主页",
    author: "Example",
    icp: "",
    start: "2026-01-01",
    descHello: "Hello World !",
    descText: "这是我的个人主页，欢迎来做客～",
  },
  social: [],
  ui: { showClockIcon: false, playerMode: "external" },
  weather: { provider: "openmeteo", city: "北京", amapKey: "" },
});

/* ---------------- 工具 ---------------- */

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const sha256hex = async (str) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

const randHex = (bytes = 16) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");

/* ---------------- 数据层（KV） ---------------- */

const getData = async (env) => {
  const raw = await env.HOME_CONFIG.get("data");
  return raw ? { ...defaultData(), ...JSON.parse(raw) } : defaultData();
};

const putData = async (env, data) => {
  await env.HOME_CONFIG.put("data", JSON.stringify(data));
};

/* ---------------- 会话 / 密码 ---------------- */

const getToken = (req) => req.headers.get("X-Admin-Token") || "";

const isAuthed = async (env, req) => {
  const token = getToken(req);
  if (!token) return false;
  return (await env.HOME_CONFIG.get(`session:${token}`)) === "1";
};

const createSession = async (env) => {
  const token = randHex(32);
  await env.HOME_CONFIG.put(`session:${token}`, "1", { expirationTtl: SESSION_TTL });
  return token;
};

const hashPassword = (salt, pwd) => sha256hex(salt + pwd);

const checkPassword = async (data, password) => {
  if (!data.adminHash || !data.adminSalt || !password) return false;
  return (await hashPassword(data.adminSalt, password)) === data.adminHash;
};

const requireAuth = async (env, req) => isAuthed(env, req);

/* ---------------- 天气实况（多源兜底） ---------------- */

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

const wxOpenMeteo = async (city) => {
  const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`)).json();
  const loc = geo.results?.[0];
  if (!loc) throw new Error("城市未找到");
  const w = (await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code`)).json()).current;
  return {
    city: loc.name, weather: wmoText(w.weather_code),
    temperature: String(Math.round(w.temperature_2m)),
    winddirection: degToDir(w.wind_direction_10m), windpower: kmhToLevel(w.wind_speed_10m),
  };
};
const wxWttr = async (city) => {
  const c = (await (await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=zh`)).json()).current_condition?.[0];
  if (!c) throw new Error("wttr 返回为空");
  return {
    city, weather: c.lang_zh?.[0]?.value || c.weatherDesc?.[0]?.value || "未知",
    temperature: c.temp_C, winddirection: shortToDir(c.winddir16Point),
    windpower: kmhToLevel(Number(c.windspeedKmph)),
  };
};
const wxAmap = async (city, key) => {
  const lives = (await (await fetch(`https://restapi.amap.com/v3/weather/weatherInfo?city=${encodeURIComponent(city)}&key=${key}`)).json()).lives?.[0];
  if (!lives) throw new Error("高德返回为空");
  return {
    city: lives.city || city, weather: lives.weather, temperature: lives.temperature,
    winddirection: (lives.winddirection || "").endsWith("风") ? lives.winddirection : lives.winddirection + "风",
    windpower: lives.windpower,
  };
};

/* ---------------- 路由 ---------------- */

export async function handleApi(request, env) {
  if (!env.HOME_CONFIG) {
    return json({
      error: "未绑定数据库：请在 Pages → Settings → Functions → KV namespace bindings 添加变量 HOME_CONFIG",
    }, 500);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  const method = request.method;
  const seg = path.split("/").filter(Boolean);
  const body = method === "GET" || method === "HEAD" ? {} : await request.json().catch(() => ({}));

  /* ---- 认证 ---- */
  if (seg[0] === "auth") {
    if (seg[1] === "status" && method === "GET") {
      const data = await getData(env);
      return json({ needSetup: !data.adminHash, authed: await isAuthed(env, request) });
    }
    if (seg[1] === "setup" && method === "POST") {
      const data = await getData(env);
      if (data.adminHash) return json({ error: "已设置过密码，请直接登录" }, 400);
      const { password } = body;
      if (!password || password.length < 6) return json({ error: "密码至少 6 位" }, 400);
      data.adminSalt = randHex(16);
      data.adminHash = await hashPassword(data.adminSalt, password);
      await putData(env, data);
      return json({ token: await createSession(env) });
    }
    if (seg[1] === "login" && method === "POST") {
      const data = await getData(env);
      if (!data.adminHash) return json({ error: "尚未设置密码" }, 400);
      if (!(await checkPassword(data, body.password))) return json({ error: "密码错误" }, 401);
      return json({ token: await createSession(env) });
    }
    if (seg[1] === "logout" && method === "POST") {
      if (!(await requireAuth(env, request))) return json({ error: "未登录或登录已过期" }, 401);
      await env.HOME_CONFIG.delete(`session:${getToken(request)}`);
      return json({ ok: true });
    }
    if (seg[1] === "change-password" && method === "POST") {
      if (!(await requireAuth(env, request))) return json({ error: "未登录或登录已过期" }, 401);
      const data = await getData(env);
      if (!(await checkPassword(data, body.oldPassword))) return json({ error: "原密码错误" }, 401);
      if (!body.newPassword || body.newPassword.length < 6) return json({ error: "新密码至少 6 位" }, 400);
      data.adminSalt = randHex(16);
      data.adminHash = await hashPassword(data.adminSalt, body.newPassword);
      await putData(env, data);
      return json({ token: await createSession(env) });
    }
  }

  /* ---- 公开读 ---- */
  if (method === "GET") {
    const data = await getData(env);
    if (path === "" || path === "config") {
      const { adminHash, adminSalt, ...rest } = data;
      return json({ ...rest, apiVersion: API_VERSION });
    }
    if (seg[0] === "links") return json(data.links || []);
    if (seg[0] === "music") return json(data.music);
    if (seg[0] === "background") return json(data.background);
    if (seg[0] === "site") return json(data.site);
    if (seg[0] === "social") return json(data.social || []);
    if (seg[0] === "ui") return json(data.ui);
    if (seg[0] === "weather") return json(data.weather);

    if (seg[0] === "weather-now") {
      const cfg = data.weather || {};
      const city = cfg.city || "北京";
      const chain = [cfg.provider || "openmeteo", ...["openmeteo", "wttr", "amap"].filter((p) => p !== cfg.provider)];
      for (const p of chain) {
        try {
          let d;
          if (p === "openmeteo") d = await wxOpenMeteo(city);
          else if (p === "wttr") d = await wxWttr(city);
          else if (p === "amap" && cfg.amapKey) d = await wxAmap(city, cfg.amapKey);
          else continue;
          return json({ ...d, provider: p });
        } catch { /* 下一个 */ }
      }
      return json({ error: "天气获取失败" }, 502);
    }
  }

  /* ---- 写操作（需登录） ---- */
  if (method === "POST" || method === "PUT" || method === "DELETE") {
    if (!(await requireAuth(env, request))) return json({ error: "未登录或登录已过期" }, 401);
    const data = await getData(env);

    if (seg[0] === "links") {
      if (method === "PUT" && seg.length === 1) {
        data.links = (Array.isArray(body.list) ? body.list : []).map((l) => ({
          icon: String(l.icon || ""), name: String(l.name || ""), link: String(l.link || ""),
        }));
      } else if (method === "POST" && seg.length === 1) {
        data.links.push({ icon: String(body.icon || ""), name: String(body.name || ""), link: String(body.link || "") });
      } else if (method === "PUT" && seg.length === 2) {
        const idx = Number(seg[1]);
        if (!data.links[idx]) return json({ error: "条目不存在" }, 404);
        data.links[idx] = {
          icon: String(body.icon || ""), name: String(body.name || ""), link: String(body.link || ""),
        };
      } else if (method === "DELETE" && seg.length === 2) {
        const idx = Number(seg[1]);
        if (!data.links[idx]) return json({ error: "条目不存在" }, 404);
        data.links.splice(idx, 1);
      }
      await putData(env, data);
      return json(data.links);
    }

    if (seg[0] === "music" && method === "PUT") {
      data.music = {
        apiTemplate: String(body.apiTemplate || ""),
        songs: (Array.isArray(body.songs) ? body.songs : []).map((s) => ({
          name: String(s.name || ""), artist: String(s.artist || ""),
          vars: s.vars && typeof s.vars === "object" ? s.vars : {},
          url: String(s.url || ""), direct: !!s.direct,
        })),
      };
      await putData(env, data);
      return json(data.music);
    }

    if (seg[0] === "background" && method === "PUT") {
      data.background = {
        type: ["default", "image", "video"].includes(body.type) ? body.type : "default",
        url: String(body.url || ""),
      };
      await putData(env, data);
      return json(data.background);
    }

    if (seg[0] === "site" && method === "PUT") {
      const allowed = ["domain", "title", "description", "keywords", "author", "icp", "start", "descHello", "descText"];
      data.site = { ...data.site };
      for (const k of allowed) if (k in body) data.site[k] = String(body[k] ?? "");
      await putData(env, data);
      return json(data.site);
    }

    if (seg[0] === "social" && method === "PUT") {
      data.social = (Array.isArray(body.list) ? body.list : []).map((s) => ({
        name: String(s.name || ""), icon: String(s.icon || ""), tip: String(s.tip || ""),
        url: String(s.url || ""), type: s.type === "contact" ? "contact" : "link",
        info: String(s.info || ""), qr: String(s.qr || ""),
      }));
      await putData(env, data);
      return json(data.social);
    }

    if (seg[0] === "ui" && method === "PUT") {
      data.ui = {
        showClockIcon: !!body.showClockIcon,
        playerMode: body.playerMode === "hitokoto" ? "hitokoto" : "external",
      };
      await putData(env, data);
      return json(data.ui);
    }

    if (seg[0] === "weather" && method === "PUT") {
      data.weather = {
        provider: ["openmeteo", "wttr", "amap"].includes(body.provider) ? body.provider : "openmeteo",
        city: String(body.city || ""),
        amapKey: String(body.amapKey || ""),
      };
      await putData(env, data);
      return json(data.weather);
    }
  }

  return json({ error: "Not Found" }, 404);
}
