// 自习室默认使用内置冰原，显式配置外部服务时沿用原来的三个接口。
const { localIcefield } = require('./icefield-core');
const { ResearchError } = require('./zhihu-client');
const { formatSearchResult } = require('./js/research-format');
const routes = { search: '/api/search', answer: '/api/guide', exploration: '/api/exploration' };
const validContext = value => typeof value === 'string' && /^[0-9a-f]{20}$/.test(value);
const validId = value => typeof value === 'string' && /^s[0-9a-f]{14}$/.test(value);

function origin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
  return url.origin;
}
function argsFor(action, body, raw) {
  if (action === 'search') {
    const query = typeof body?.query === 'string' ? body.query.trim() : '';
    if (!query || query.length > 150) throw new ResearchError(400, '问题需要 1 至 150 个字符。');
    if (raw) return { query, questionUrl: body.questionUrl, conditions: body.conditions, pages: body.pages };
    return { query };
  }
  if (!body || !validContext(body.context)) throw new ResearchError(400, '请提供有效的检索上下文。');
  if (action === 'exploration' || action === 'distill') return { context: body.context };
  if (action !== 'answer' || !Array.isArray(body.ids) || !body.ids.length || body.ids.length > 4 || !body.ids.every(validId)) {
    throw new ResearchError(400, '请先选择当前问题的检索材料。');
  }
  const question = raw && typeof body.question === 'string' ? body.question.trim().slice(0, 420) : '';
  return { context: body.context, ids: body.ids, question: question || '请直接回答当前问题，说明判断依据、不同观点及适用条件。' };
}
function failure(error) {
  if (error instanceof ResearchError) {
    const data = { error: error.message };
    if (error.code) data.code = error.code;
    return { status: error.status, data };
  }
  const message = error.name === 'TimeoutError' ? '冰原响应超时，请稍后重试。' : '暂时无法读取冰原服务，请稍后重试。';
  return { status: 503, data: { error: message } };
}
async function research(action, body, env = process.env, { raw = false, personalSecret = '', site = 'http://127.0.0.1:5179' } = {}) {
  try {
    const args = argsFor(action, body, raw);
    // 对共享客户端提供冰原兼容接口，它只使用本机引擎，避免转发循环。
    const remote = !raw && !personalSecret && env.ICEFIELD_API_URL?.trim();
    let result, publicBase;
    if (remote) {
      let base;
      try { base = origin(remote); publicBase = origin(env.ICEFIELD_PUBLIC_URL || base); }
      catch { throw new ResearchError(503, '请检查自习室的冰原服务地址配置。'); }
      const upstream = await fetch(new URL(routes[action], base), {
        method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(args), signal: AbortSignal.timeout({ search: 190000, exploration: 45000, answer: 75000 }[action]),
      });
      result = await upstream.json();
      if (!upstream.ok) {
        return { status: upstream.status, data: { error: typeof result.error === 'string' ? result.error : '冰原暂时无法完成这次请求。',
          ...(result.code === 'ZHIHU_NOT_CONFIGURED' ? { code: result.code } : {}) } };
      }
    } else {
      publicBase = origin(site);
      result = await localIcefield(env, personalSecret)[action](args);
    }
    if (action === 'answer') {
      if (!Array.isArray(result?.steps)) throw new Error();
      return { status: 200, data: result };
    }
    if (action === 'distill') {
      return { status: 200, data: { bergs: Array.isArray(result?.bergs) ? result.bergs : [] } };
    }
    if (!validContext(result?.context) || !Array.isArray(result.sources) ||
        !result.sources.every(row => validId(row?.id) && typeof row.title === 'string') ||
        (action === 'exploration' && result.context !== args.context)) throw new Error();
    if (raw || action === 'exploration') return { status: 200, data: result };
    const map = new URL('/', publicBase);
    map.searchParams.set('explore', result.context);
    map.searchParams.set('q', result.query);
    return { status: 200, data: formatSearchResult(result, map.href) };
  } catch (error) { return failure(error); }
}

module.exports = { research };
