/**
 * Cloudflare Workers 入口（wrangler deploy 用）
 * /api/* → api-handler.js；其余 → 静态资源（dist/）
 */
import { handleApi } from "./api-handler.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api")) {
      return handleApi(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
