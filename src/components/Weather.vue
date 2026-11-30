<template>
  <div class="weather" v-if="weatherData.adCode.city && weatherData.weather.weather">
    <span>{{ weatherData.adCode.city }}&nbsp;</span>
    <span>{{ weatherData.weather.weather }}&nbsp;</span>
    <span>{{ weatherData.weather.temperature }}℃</span>
    <span class="sm-hidden">
      &nbsp;{{
        weatherData.weather.winddirection?.endsWith("风")
          ? weatherData.weather.winddirection
          : weatherData.weather.winddirection + "风"
      }}&nbsp;
    </span>
    <span class="sm-hidden">{{ weatherData.weather.windpower }}&nbsp;级</span>
  </div>
  <div class="weather" v-else>
    <span>天气数据获取失败</span>
  </div>
</template>

<script setup>
import { getAdcode, getWeather } from "@/api";
import { Error } from "@icon-park/vue-next";

// 高德开发者 Key（后备：后台配置优先）
const envKey = import.meta.env.VITE_WEATHER_KEY;

// 天气数据
const weatherData = reactive({
  adCode: {
    city: null, // 城市
    adcode: null, // 城市编码
  },
  weather: {
    weather: null, // 天气现象
    temperature: null, // 实时气温
    winddirection: null, // 风向描述
    windpower: null, // 风力级别
  },
});

// WMO 天气代码 → 中文（Open-Meteo）
const wmoText = (code) => {
  const map = {
    0: "晴", 1: "晴", 2: "多云", 3: "阴",
    45: "雾", 48: "雾",
    51: "毛毛雨", 53: "毛毛雨", 55: "毛毛雨",
    56: "冻雨", 57: "冻雨",
    61: "小雨", 63: "中雨", 65: "大雨",
    66: "冻雨", 67: "冻雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
    80: "阵雨", 81: "阵雨", 82: "暴雨",
    85: "阵雪", 86: "阵雪",
    95: "雷阵雨", 96: "雷阵雨", 99: "雷暴",
  };
  return map[code] || "未知";
};

// 风向角度/缩写 → 中文
const DIRS = ["北风", "东北偏北风", "东北风", "东北偏东风", "东风", "东南偏东风", "东南风", "东南偏南风",
  "南风", "西南偏南风", "西南风", "西南偏西风", "西风", "西北偏西风", "西北风", "西北偏北风"];
const degToDir = (deg) => DIRS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
const shortToDir = (s) => {
  const i = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"].indexOf(String(s).toUpperCase());
  return i >= 0 ? DIRS[i] : s;
};

// 风速 km/h → 蒲福风力等级
const kmhToLevel = (kmh) => {
  const t = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  for (let i = 0; i < t.length; i++) if (kmh < t[i]) return String(i);
  return "12";
};

// ---------- 数据源 ----------

// Open-Meteo（免密钥）：先按城市名地理编码，再取实时天气
const fromOpenMeteo = async (city) => {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`,
  );
  const geo = await geoRes.json();
  const loc = geo.results?.[0];
  if (!loc) throw new Error("未找到城市：" + city);
  const wRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code`,
  );
  const w = (await wRes.json()).current;
  return {
    city: loc.name,
    weather: wmoText(w.weather_code),
    temperature: String(Math.round(w.temperature_2m)),
    winddirection: degToDir(w.wind_direction_10m),
    windpower: kmhToLevel(w.wind_speed_10m),
  };
};

// wttr.in（免密钥）
const fromWttr = async (city) => {
  const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=zh`);
  const data = await res.json();
  const c = data.current_condition?.[0];
  if (!c) throw new Error("wttr.in 返回为空");
  return {
    city,
    weather: c.lang_zh?.[0]?.value || c.weatherDesc?.[0]?.value || "未知",
    temperature: c.temp_C,
    winddirection: shortToDir(c.winddir16Point),
    windpower: kmhToLevel(Number(c.windspeedKmph)),
  };
};

// 高德（需 Key）
const fromAmap = async (city, key) => {
  if (city) {
    const res = await getWeather(key, city);
    const live = res.lives?.[0];
    if (!live) throw new Error("高德返回为空");
    return {
      city: live.city || city,
      weather: live.weather,
      temperature: live.temperature,
      winddirection: live.winddirection?.endsWith("风") ? live.winddirection : live.winddirection + "风",
      windpower: live.windpower,
    };
  }
  const geo = await getAdcode(key);
  const res = await getWeather(key, geo.adcode);
  const live = res.lives?.[0];
  return {
    city: geo.city,
    weather: live.weather,
    temperature: live.temperature,
    winddirection: live.winddirection?.endsWith("风") ? live.winddirection : live.winddirection + "风",
    windpower: live.windpower,
  };
};

// 获取天气数据：优先服务端代理（多源兜底），失败退回浏览器直连
const getWeatherData = async () => {
  try {
    // ① 服务端代理（同源，不受访客网络限制）
    try {
      const res = await fetch("/api/weather-now");
      if (res.ok) {
        const data = await res.json();
        weatherData.adCode = { city: data.city, adcode: null };
        weatherData.weather = {
          weather: data.weather,
          temperature: data.temperature,
          winddirection: data.winddirection,
          windpower: data.windpower,
        };
        return;
      }
    } catch {
      // 服务端不可用时走浏览器直连
    }

    // ② 浏览器直连兜底
    let cfg = { provider: "openmeteo", city: "北京", amapKey: "" };
    try {
      const res = await fetch("/api/weather");
      if (res.ok) cfg = { ...cfg, ...(await res.json()) };
    } catch {
      // 后台未启动：按默认配置走
    }
    const city = cfg.city || "北京";
    const key = cfg.amapKey || envKey;

    let data;
    if (cfg.provider === "wttr") {
      data = await fromWttr(city);
    } else if (cfg.provider === "amap") {
      if (!key) throw new Error("未配置高德 Key");
      data = await fromAmap(city, key);
    } else {
      data = await fromOpenMeteo(city);
    }
    weatherData.adCode = { city: data.city, adcode: null };
    weatherData.weather = {
      weather: data.weather,
      temperature: data.temperature,
      winddirection: data.winddirection,
      windpower: data.windpower,
    };
  } catch (err) {
    console.error("天气信息获取失败:" + err);
    onError("天气信息获取失败");
  }
};

// 报错信息
const onError = (message) => {
  ElMessage({
    message,
    icon: h(Error, {
      theme: "filled",
      fill: "#efefef",
    }),
  });
  console.error(message);
};

onMounted(() => {
  // 调用获取天气
  getWeatherData();
});
</script>
