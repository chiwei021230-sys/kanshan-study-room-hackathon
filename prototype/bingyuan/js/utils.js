/* ===================== 工具函数 ===================== */
const $=s=>document.querySelector(s);
const W=1200, WATER=470;   // 水面高度
const COLORS={support:'#4a7fe0',mixed:'#8f78e6',oppose:'#f0a066'};
const SLABEL={support:'倾向值得考',mixed:'看情况',oppose:'倾向不值得'};
const sKey=m=>m>0.25?'support':m<-0.25?'oppose':'mixed';
const fmt=n=>n>=10000?(n/10000).toFixed(1)+'万':n>=1000?(n/1000).toFixed(1)+'k':String(n);
const P=id=>POSTS.find(p=>p.id===id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),2400)}
function rnd(seed){let t=seed;return()=>{t=(t*9301+49297)%233280;return t/233280}}
const pts=a=>a.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');

/* 事件总线：地图动作 → 引导 / 刘看山提示 / 深度计 */
const bus={h:{},on(e,f){(this.h[e]=this.h[e]||[]).push(f)},emit(e,d){(this.h[e]||[]).forEach(f=>{try{f(d)}catch(err){console.error(err)}})}};
