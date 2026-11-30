/**
 * Cloudflare Pages Functions 入口（/api/*）
 * 逻辑见 api-handler.js（与 worker.js 共享）
 */
import { handleApi } from "../../api-handler.js";

export function onRequest(context) {
  return handleApi(context.request, context.env);
}
