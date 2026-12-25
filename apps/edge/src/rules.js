/*
 * 讀懂 vercel.json 的 redirects／rewrites 寫法（:name、:name(白名單)、:path*、:path+、(.*)）。
 * 建置（產生 _redirects）和 Worker 執行時共用，規則的唯一來源仍是 apps/homepage/vercel.json。
 */
export function compile(source) {
  const keys = [];
  let re = '', i = 0, anon = 0;
  const group = () => { // 從 source[i]='(' 讀到對應的右括號
    let depth = 0, start = i;
    for (; i < source.length; i++) {
      if (source[i] === '\\') { i++; continue; }
      if (source[i] === '(') depth++;
      if (source[i] === ')' && --depth === 0) { i++; break; }
    }
    return source.slice(start + 1, i - 1);
  };
  while (i < source.length) {
    const m = /^:(\w+)/.exec(source.slice(i));
    if (m) {
      i += m[0].length;
      keys.push(m[1]);
      const pat = source[i] === '(' ? group() : null;
      const mod = source[i] === '*' || source[i] === '+' ? source[i++] : '';
      if (mod) {
        const seg = pat || '[^/]+';
        const many = `((?:${seg})(?:/(?:${seg}))*)`;
        if (mod === '*' && re.endsWith('/')) re = re.slice(0, -1) + `(?:/${many})?`;
        else re += many + (mod === '*' ? '?' : '');
      } else re += `(${pat || '[^/]+'})`;
    } else if (source[i] === '(') {
      keys.push(String(++anon));
      re += `(${group()})`;
    } else {
      re += source[i].replace(/[.+*?^${}()|[\]\\]/g, '\\$&');
      i++;
    }
  }
  return { re: new RegExp(`^${re}$`), keys };
}

export function matcher(rules) {
  const list = rules.map((r) => ({ ...r, ...compile(r.source) }));
  return (pathname) => {
    for (const r of list) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      const v = {};
      r.keys.forEach((k, n) => { v[k] = m[n + 1] || ''; });
      const to = r.destination.replace(/(https?:\/\/[^/]+)|:(\w+)[*+]?|\$(\d+)/g, (all, origin, name, num) =>
        origin || (v[name || num] ?? all));
      return { rule: r, to };
    }
    return null;
  };
}
