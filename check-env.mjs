// Vercel 部署环境检查：强制要求 Upstash 数据库环境变量（后台数据持久化依赖它）
// 本地 / VPS 构建不受影响（VERCEL 未设置时直接跳过）
if (process.env.VERCEL) {
  const hasUpstash =
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
  const hasVercelKV =
    process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN;
  if (!hasUpstash && !hasVercelKV) {
    console.error("\n========================================");
    console.error("【部署被阻止】缺少数据库环境变量");
    console.error("Vercel 上后台保存数据必须依赖 Upstash Redis。");
    console.error("");
    console.error("解决方法（任选其一）：");
    console.error("1. Vercel 项目 → Storage → Create → Upstash for Redis（免费）");
    console.error("   → 创建后 Connect to Project（环境变量会自动注入）");
    console.error("2. 手动在 Environment Variables 添加：");
    console.error("   KV_REST_API_URL + KV_REST_API_TOKEN");
    console.error("   （或 UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN）");
    console.error("");
    console.error("配置完成后重新 Deploy。详见 README「Vercel 部署」。");
    console.error("========================================\n");
    process.exit(1);
  }
}
