// 看山自习室本地服务，提供静态资源和讨论文本的模型代理。
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { settings, run } = require('./discussion-api');
const { research } = require('./research-api');
const localSpeech = require('../local-speech.cjs');
let qwenAvailable = false;
try {
  require.resolve('ws', { paths: [path.join(__dirname, '..')] });
  qwenAvailable = true;
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  console.warn('实时云语音暂不可用，可在仓库根目录运行 npm ci 后重启。');
}
const root = __dirname;
const envFile = path.join(root, '..', '.env.local');
if (fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') process.loadEnvFile(envFile);
const port = Number(process.env.PORT || 5179);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8',
  '.gz': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw Error('请求内容过长');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
const routes = { '/api/summarize': 'summarize', '/api/transcript/refine': 'refine', '/api/model-test': 'test' };
const researchRoutes = new Map([
  ['/api/research/search', 'search'], ['/api/research/answer', 'answer'], ['/api/research/distill', 'distill'], ['/api/research/exploration', 'exploration'],
  ['/api/search', 'search'], ['/api/guide', 'answer'], ['/api/exploration', 'exploration'],
]);
// 共享部署时限制每个连接来源的昂贵请求，读图沿用已生成的缓存。
const researchWindows = new Map();
function researchLimited(ip) {
  const now = Date.now();
  let slot = researchWindows.get(ip);
  if (!slot || slot.until <= now) {
    for (const [key, entry] of researchWindows) if (entry.until <= now) researchWindows.delete(key);
    if (researchWindows.size >= 2048) return true;
    slot = { until: now + 60000, count: 0 };
    researchWindows.set(ip, slot);
  }
  return ++slot.count > 60;
}
const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { return json(res, 400, { ok: false, error: '请求路径无效' }); }
  if (req.method === 'POST' && p === '/api/speech/local') return localSpeech.handle(req, res, json).catch(() => json(res, 400, { ok: false }));
  if (req.method === 'GET' && p === '/api/health') {
    const localSpeechModels = localSpeech.availableModels();
    const health = { ok: true, version: require('../package.json').version, localSpeechModels, localSpeech: localSpeechModels.includes('sensevoice'), qwenSpeech: qwenAvailable && Boolean(process.env.DASHSCOPE_API_KEY) };
    try { const { provider, model, key } = settings(); return json(res, 200, { ...health, provider, model, hasEnvKey: Boolean(key) }); }
    catch { return json(res, 200, { ...health, hasEnvKey: false, reason: '请检查服务端模型配置' }); }
  }
  const researchAction = researchRoutes.get(p);
  if (req.method === 'POST' && (researchAction || Object.hasOwn(routes, p))) {
    if (req.headers.origin && !['http://' + req.headers.host, 'https://' + req.headers.host].includes(req.headers.origin)) return json(res, 403, { ok: false, reason: '请从当前自习室调用接口' });
    if (!(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { ok: false, reason: '请提交 JSON 内容' });
    let body;
    try { body = await readBody(req); if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error(); }
    catch { return json(res, 400, { ok: false, reason: '请求内容无效或过长' }); }
    if (researchAction) {
      if (researchAction !== 'exploration' && researchLimited(req.socket.remoteAddress)) return json(res, 429, { error: '查询较多，请稍后重试。' });
      const raw = !p.startsWith('/api/research/');
      const site = req.headers.origin || (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host;
      const personalSecret = raw ? '' : req.headers['x-zhihu-access-secret'] || '';
      if (personalSecret && !/^[!-~]{1,2048}$/.test(personalSecret)) return json(res, 400, { error: '知乎密钥格式有误。' });
      const result = await research(researchAction, body, process.env, { raw, site, personalSecret });
      return json(res, result.status, result.data);
    }
    try { return json(res, 200, await run(routes[p], body)); }
    catch (error) { return json(res, 200, { ok: false, fallback: true, reason: error.message }); }
  }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
  if (p === '/site' || p === '/bingyuan') {
    res.writeHead(302, { Location: p + '/' });
    return res.end();
  }
  const f = path.resolve(root, '.' + (p.endsWith('/') ? p + 'index.html' : p));
  const relative = path.relative(root, f);
  if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(part => part.startsWith('.'))) { res.writeHead(403); return res.end(); }
  fs.stat(f, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('not found'); }
    const cached = /^\/public\/speech\/(?:vosk-[\d.]+\.js|model-cn-[\d.]+\.tar\.gz)$/.test(p);
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': cached ? 'public, max-age=31536000, immutable' : 'no-store' });
    if (req.method === 'HEAD') return res.end();
    const file = fs.createReadStream(f);
    file.on('error', () => res.destroy());
    res.on('close', () => file.destroy());
    file.pipe(res);
  });
});
if (qwenAvailable) require('../qwen-speech.cjs').attachQwen(server);
server.listen(port, process.env.HOST || '127.0.0.1', () => console.log('看山自习室原型 → http://localhost:' + server.address().port));
