/* 录制「体验引导」全程演示视频（不需要额外安装任何东西）
 * 做法：用本机 Chrome 打开一个全新的独立资料夹（不碰你平时的浏览器数据），全屏打开演示页，
 *      在页面里用「录制当前标签页」把画面录下来，引导自动播完后保存到 recordings/。
 * 用法：先启动演示服务（npm start，默认 http://localhost:5179/），再运行
 *      node tools/record-tour.cjs [演示地址]
 * 摄像头 / 麦克风会自动允许（用的是你电脑上真实的设备），M8 时可以对着摄像头挥手、举杯、驼背。
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const URL_ = process.argv[2] || 'http://localhost:5179/';
const PORT = 9333;
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'recordings');
const PROFILE = path.join(os.tmpdir(), 'kanshan-tour-recorder-profile');
const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));
const MAX_MS = 6 * 60 * 1000; // 最长录 6 分钟，防止卡住

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = (u) => new Promise((res, rej) => {
  http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej);
});

/* 浏览器录出来的 mp4 是分段格式，文件头里的总时长是 0，有的播放器不显示时长、不能拖进度。
 * 这里把各段的帧时长加起来，写回文件头（mvhd / tkhd / mdhd）。 */
function fixMp4Duration(file) {
  const b = fs.readFileSync(file);
  let mdTs = 0, mvTs = 0, defDur = 0, curDef = 0, total = 0;
  const heads = [];
  const walk = (o, e) => {
    while (o < e) {
      let s = b.readUInt32BE(o); const t = b.toString('latin1', o + 4, o + 8); let h = 8;
      if (s === 1) { s = Number(b.readBigUInt64BE(o + 8)); h = 16; }
      if (s === 0) s = e - o;
      const v = b[o + h];
      if (t === 'mvhd') { mvTs = v ? b.readUInt32BE(o + h + 20) : b.readUInt32BE(o + h + 12); heads.push([t, o + h, v]); }
      if (t === 'mdhd') { mdTs = v ? b.readUInt32BE(o + h + 20) : b.readUInt32BE(o + h + 12); heads.push([t, o + h, v]); }
      if (t === 'tkhd') heads.push([t, o + h, v]);
      if (t === 'trex') defDur = b.readUInt32BE(o + h + 12);
      if (t === 'tfhd') {
        const fl = b.readUInt32BE(o + h) & 0xffffff; let p = o + h + 8;
        if (fl & 1) p += 8; if (fl & 2) p += 4;
        curDef = fl & 8 ? b.readUInt32BE(p) : defDur;
      }
      if (t === 'trun') {
        const fl = b.readUInt32BE(o + h) & 0xffffff; const n = b.readUInt32BE(o + h + 4); let p = o + h + 8;
        if (fl & 1) p += 4; if (fl & 4) p += 4;
        for (let i = 0; i < n; i++) {
          let d = curDef;
          if (fl & 0x100) { d = b.readUInt32BE(p); p += 4; }
          if (fl & 0x200) p += 4; if (fl & 0x400) p += 4; if (fl & 0x800) p += 4;
          total += d;
        }
      }
      if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'mvex', 'moof', 'traf'].includes(t)) walk(o + h, o + s);
      o += s;
    }
  };
  walk(0, b.length);
  if (!total || !mdTs || !mvTs) return;
  const mv = Math.round((total / mdTs) * mvTs);
  for (const [t, p, v] of heads) {
    const val = t === 'mdhd' ? total : mv;
    const off = t === 'tkhd' ? (v ? 28 : 20) : (v ? 24 : 16);
    if (v) b.writeBigUInt64BE(BigInt(val), p + off); else b.writeUInt32BE(val >>> 0, p + off);
  }
  fs.writeFileSync(file, b);
  console.log(`时长：${(total / mdTs).toFixed(1)} 秒`);
}

async function main() {
  if (!CHROME) throw new Error('没有找到 Chrome / Edge');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(PROFILE, { recursive: true, force: true }); // 每次都是全新的访客：示例数据、欢迎卡都从头开始

  const chrome = spawn(CHROME, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--disable-default-apps',
    '--kiosk', // 全屏，没有地址栏
    '--auto-accept-this-tab-capture', // 录制当前标签页时不弹选择框
    '--use-fake-ui-for-media-stream', // 摄像头 / 麦克风自动允许（设备是真实的）
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    'about:blank',
  ], { stdio: 'ignore' });

  // 等 Chrome 调试口就绪
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await sleep(500);
    try { page = (await getJson(`http://127.0.0.1:${PORT}/json`)).find((t) => t.type === 'page'); } catch (e) {}
  }
  if (!page) throw new Error('Chrome 调试口没有就绪');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
    else if (msg.method) listeners.forEach((fn) => fn(msg));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  const evalJs = async (expression, userGesture = false) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  // 视频通过页面「下载」保存到 recordings/
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT_DIR, eventsEnabled: true });
  let downloaded = null;
  listeners.push((m) => {
    if (m.method === 'Browser.downloadProgress' && m.params.state === 'completed') downloaded = true;
    if (m.method === 'Browser.downloadWillBegin') downloaded = downloaded || false;
  });

  console.log('打开演示页：', URL_);
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    if (await evalJs('document.readyState === "complete" && !!window.Tour').catch(() => false)) break;
  }

  // 开始录制当前标签页（欢迎卡约 0.7 秒后放大弹出，正好录进去）
  // 录制时隐藏鼠标指针，画面里不会有一个停着不动的箭头
  await evalJs(`(() => { const s = document.createElement('style'); s.id = 'recNoCursor'; s.textContent = '*, *::before, *::after { cursor: none !important; }'; document.head.appendChild(s); return true; })()`);
  const mime = await evalJs(`(async () => {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30, width: { ideal: 2560 }, height: { ideal: 1600 }, cursor: 'never' },
      audio: false, preferCurrentTab: true, selfBrowserSurface: 'include',
    });
    const types = ['video/mp4;codecs=avc1.640033', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10_000_000 });
    window.__recChunks = [];
    rec.ondataavailable = (e) => e.data.size && window.__recChunks.push(e.data);
    rec.start(1000);
    window.__rec = rec;
    window.__recStream = stream;
    return mimeType;
  })()`, true);
  console.log('开始录制，格式：', mime);

  // 欢迎卡出现后停 2 秒，点「开始引导」
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    if (await evalJs('!!document.querySelector("#tourWelcomeGo")')) break;
  }
  await sleep(2200);
  await evalJs('document.querySelector("#tourWelcomeGo")?.click(); true');
  console.log('引导开始，自动播放中…（全程约 2 分钟，请不要动鼠标键盘）');

  // 等到「转完啦」卡片出现，再停留 4 秒
  const t0 = Date.now();
  let last = '';
  while (Date.now() - t0 < MAX_MS) {
    await sleep(1000);
    const tag = await evalJs('(document.querySelector(".tour-card:not([hidden]) .tour-tag")?.textContent || "").split(" ")[0]').catch(() => '');
    if (tag && tag !== last) { last = tag; console.log(`  ${Math.round((Date.now() - t0) / 1000)}s  ${tag}`); }
    const done = await evalJs('(document.querySelector(".tour-card.is-final h4")?.textContent || "").includes("转完啦")').catch(() => false);
    if (done) { console.log(`  ${Math.round((Date.now() - t0) / 1000)}s  转完啦`); break; }
  }
  await sleep(4000);

  // 停止录制并保存
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  const name = `看山自习室-体验引导-${stamp}.${ext}`;
  const size = await evalJs(`new Promise((res) => {
    window.__rec.onstop = () => {
      const blob = new Blob(window.__recChunks, { type: window.__rec.mimeType });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = ${JSON.stringify(name)};
      document.body.appendChild(a);
      a.click();
      window.__recStream.getTracks().forEach((t) => t.stop());
      res(blob.size);
    };
    window.__rec.stop();
  })`);
  for (let i = 0; i < 120 && downloaded !== true; i++) await sleep(500);
  const outFile = path.join(OUT_DIR, name);
  if (ext === 'mp4') { try { fixMp4Duration(outFile); } catch (e) { console.warn('写入时长失败（视频仍可播放）：', e.message); } }
  console.log(`已保存：${outFile}（${(size / 1048576).toFixed(1)} MB）`);

  try { await send('Browser.close'); } catch (e) {}
  ws.close();
  setTimeout(() => { try { chrome.kill(); } catch (e) {} process.exit(0); }, 1500);
}

main().catch((e) => { console.error('录制失败：', e.message); process.exit(1); });
