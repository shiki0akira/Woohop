// 不帶 www 的網址一律 308 到 www，路徑與參數照帶
export default {
  fetch(request) {
    const u = new URL(request.url);
    return new Response(null, { status: 308, headers: { location: `https://www.vibeweb100.com${u.pathname}${u.search}` } });
  },
};
