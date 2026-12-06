const fs = require('node:fs');
const path = require('node:path');
const source = path.resolve(__dirname, '../prototype/site');
const out = path.resolve(__dirname, '../dist/home');
const appUrl = new URL(process.env.PUBLIC_APP_URL || 'https://kanshan-study-room-361134-14-1552681161.sh.run.tcloudbase.com/');
if (!['http:', 'https:'].includes(appUrl.protocol)) throw new Error('PUBLIC_APP_URL must be an HTTP(S) URL');
const files = [
  'index.html', 'v8.html', 'assets', 'css/tokens.css', 'css/site.css', 'css/product-v8.css',
  'js/runtime-config.js', 'js/copy.zh-CN.js', 'js/copy.v8.zh-CN.js', 'js/assets-manifest.js',
  'js/store.js', 'js/ui.js', 'js/intro.js', 'js/pages/product-v8.js', 'js/boot.js'
];
fs.rmSync(out, { recursive: true, force: true });
for (const file of files) {
  fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  fs.cpSync(path.join(source, file), path.join(out, file), { recursive: true });
}
const configPath = path.join(out, 'js/runtime-config.js');
fs.writeFileSync(configPath, fs.readFileSync(configPath, 'utf8').replace("appUrl: '../index.html'", 'appUrl: ' + JSON.stringify(appUrl.href)));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('首页已生成：' + out);
console.log('自习室入口：' + appUrl.href);
