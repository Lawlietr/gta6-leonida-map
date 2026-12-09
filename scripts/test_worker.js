// 測試站 worker（2026-12-09 裁示：R2 接入先在測試站檢視）：
// yanis,18 社群底圖改由 R2 桶 gtavi-maps-assets 供給（含 z4＝圖層補齊）；
// 其餘路徑回落 Workers assets（dist）。正式站等使用者允許後才改。
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/tiles/yanis18/")) {
      const key = decodeURIComponent(url.pathname.slice(1));
      try {
        const obj = await env.YANIS_BUCKET.get(key);
        if (obj) {
          return new Response(obj.body, {
            headers: {
              "content-type": "image/jpeg",
              "cache-control": "public, max-age=31536000, immutable",
              "x-served-by": "r2",
            },
          });
        }
      } catch (e) {
        // 桶未就緒或讀取失敗：回落 assets（不讓 yanis 路徑 500）
      }
    }
    return env.ASSETS.fetch(request);
  },
};