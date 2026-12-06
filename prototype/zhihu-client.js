'use strict';

class ResearchError extends Error {
  constructor(status, message, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// 缓存和并发合并只在同一个服务端凭证实例内共享。
function createZhihuClient(secret, { fetchImpl = (...args) => fetch(...args), now = Date.now } = {}) {
  const cache = new Map(), pending = new Map(), queue = [];
  let active = 0;

  async function acquire() {
    if (active < 8) { active++; return; }
    if (queue.length >= 32) throw new ResearchError(429, '当前查询较多，请稍后重试');
    await new Promise((resolve, reject) => {
      const resume = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        queue.splice(queue.indexOf(resume), 1);
        reject(new ResearchError(429, '查询排队超时，请稍后重试'));
      }, 4000);
      queue.push(resume);
    });
  }

  async function request(path, args, post) {
    await acquire();
    try {
      const url = new URL('https://developer.zhihu.com');
      url.pathname = path;
      if (!post) url.search = new URLSearchParams(args).toString();
      const response = await fetchImpl(url, {
        method: post ? 'POST' : 'GET', redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + secret,
          'X-Request-Timestamp': String(Math.floor(now() / 1000)),
          'Content-Type': 'application/json',
        },
        body: post ? JSON.stringify(args) : undefined,
        signal: AbortSignal.timeout(post ? 65000 : 10000),
      });
      if (response.status === 429) throw new ResearchError(429, '知乎查询已限流，请稍后重试');
      if (response.status === 401 || response.status === 403) throw new ResearchError(503, '知乎拒绝了服务端凭证或当前接口权限');
      if (!response.ok) throw new ResearchError(502, '知乎暂时无法完成查询');
      const body = await response.json();
      if (!body || ![undefined, 0, '0'].includes(body.Code) || body.error) throw new ResearchError(502, '知乎未返回可用数据，请检查接口权限或稍后重试');
      return body.Data ?? body;
    } catch (error) {
      if (error instanceof ResearchError) throw error;
      if (['TimeoutError', 'AbortError'].includes(error.name)) throw new ResearchError(504, '知乎响应超时，请稍后重试');
      throw new ResearchError(502, '暂时无法读取知乎响应，请稍后重试');
    } finally {
      if (queue.length) queue.shift()();
      else active--;
    }
  }

  function call(path, args = {}, { post = false, ttl = 600000 } = {}) {
    if (!secret) return Promise.reject(new ResearchError(503, '本服务尚未配置知乎实时检索，可先体验内置示例和考研公开快照。', 'ZHIHU_NOT_CONFIGURED'));
    const key = JSON.stringify([path, post, Object.entries(args).sort(([a], [b]) => a.localeCompare(b))]);
    const hit = cache.get(key);
    if (hit && hit.until > now()) {
      cache.delete(key); cache.set(key, hit);
      return Promise.resolve(hit.data);
    }
    cache.delete(key);
    if (pending.has(key)) return pending.get(key);
    const work = request(path, args, post).then(data => {
      if (cache.size >= 400) cache.delete(cache.keys().next().value);
      cache.set(key, { until: now() + ttl, data });
      return data;
    }).finally(() => pending.delete(key));
    pending.set(key, work);
    return work;
  }
  return { call, configured: Boolean(secret) };
}

module.exports = { createZhihuClient, ResearchError };
