/* ===================== 首页像素点阵动效 =====================
   一座由像素点组成的冰山 + 水面波纹点阵 + 点阵光环；
   鼠标靠近时像素被推开，离开后慢慢回位。                       */
const HERO_PAL={
  day:{ice:'#3f72b4',under:'#ffffff',wave:'#ffffff',ring:'#6fc2b8',star:'#a58fe0'},
  night:{ice:'#effcf8',under:'#1f4a5c',wave:'#d4f5ec',ring:'#7fe8cc',star:'#c4b2ff'}
};
function initHeroFx(canvas){
  const ctx=canvas.getContext('2d');
  let W=0,H=0,DPR=1,pts=[],mouse={x:-9999,y:-9999},t0=performance.now(),raf=0,morphing=false,mt0=0;
  function build(){
    if(morphing)return;
    DPR=Math.min(2,window.devicePixelRatio||1);
    W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=W*DPR;canvas.height=H*DPR;
    ctx.setTransform(DPR,0,0,DPR,0,0);
    pts=[];
    const gap=Math.max(7,Math.round(Math.min(W,1400)/150));
    const cx=W/2, wl=H*.84;                 // 水面线
    const bw=Math.min(W*.36,500), bh=Math.min(H*.27,240);  // 冰山水上部分
    // 冰山轮廓：多个尖峰叠出不规则山脊
    const ridge=x=>{const u=(x-cx)/bw;if(Math.abs(u)>1)return null;
      const peaks=[[-.62,.42,.3],[-.32,.74,.32],[-.06,1,.34],[.16,.68,.22],[.38,.84,.3],[.7,.46,.3]];
      let h=0;peaks.forEach(([p,a,w])=>{h=Math.max(h,a*(1-Math.abs(u-p)/w))});
      return Math.max(0,h)*bh*(1-Math.pow(Math.abs(u),3)*.6)};
    for(let x=cx-bw;x<=cx+bw;x+=gap){
      const hh=ridge(x);if(hh==null)continue;
      for(let y=wl-gap;y>wl-hh;y-=gap){
        const edge=(wl-hh)>y-gap*1.5;
        pts.push({hx:x,hy:y,x,y,vx:0,vy:0,s:edge?2.6:2,a:edge?1:.55+.35*((wl-y)/hh),kind:'ice'});
      }
      // 水下部分：更宽更深，更暗
      const depth=hh*1.6+bh*.2;
      for(let y=wl+gap;y<wl+depth&&y<H+40;y+=gap){
        const u=(y-wl)/depth; if(Math.random()>1-u*.55)continue;
        pts.push({hx:x+(x-cx)*u*.25,hy:y,x,y,vx:0,vy:0,s:2.4,a:.55*(1-u)+.12,kind:'under'});
      }
    }
    // 水面波纹点阵
    for(let row=0;row<9;row++){
      const y=wl+row*gap*1.6+4, step=gap*(1.3+row*.25);
      for(let x=-step;x<W+step;x+=step) pts.push({hx:x,hy:y,x,y,vx:0,vy:0,s:row?1.6:2.2,a:.5-row*.045,kind:'wave',row});
    }
    // 点阵光环
    [[.42,.62],[.5,.74]].forEach(([rr,o],ri)=>{
      const R=Math.min(W,H*1.5)*rr;
      for(let a=0;a<Math.PI*2;a+=gap/R*1.6){
        const x=cx+Math.cos(a)*R*1.25,y=wl-H*.08+Math.sin(a)*R*.85;
        if(y>wl)continue;
        pts.push({hx:x,hy:y,x,y,vx:0,vy:0,s:2,a:o*(.4+Math.random()*.6)*(ri?.7:1),kind:'ring',ph:Math.random()*6});
      }
    });
    // 星点
    for(let i=0;i<90;i++){const x=Math.random()*W,y=Math.random()*wl*.6;pts.push({hx:x,hy:y,x,y,vx:0,vy:0,s:Math.random()<.2?2.4:1.6,a:.25+Math.random()*.5,kind:'star',ph:Math.random()*6})}
  }
  function frame(now){
    const t=(now-t0)/1000;ctx.clearRect(0,0,W,H);
    const night=document.documentElement.dataset.theme==='night';
    for(const p of pts){
      let tx=p.hx,ty=p.hy;
      if(morphing){
        const k=(now-mt0-p.delay)/1;if(k<0){tx=p.x;ty=p.y}
        p.vx+=(tx-p.x)*.035;p.vy+=(ty-p.y)*.035;p.vx*=.86;p.vy*=.86;p.x+=p.vx;p.y+=p.vy;
        ctx.globalAlpha=Math.max(0,Math.min(1,p.ma));ctx.fillStyle=(night?HERO_PAL.night:HERO_PAL.day)[p.mk];ctx.fillRect(p.x,p.y,p.s,p.s);continue;
      }
      if(p.kind==='wave')ty+=Math.sin(t*1.4+p.hx*.012+p.row*.7)*(2+p.row*.6);
      if(p.kind==='under')tx+=Math.sin(t*.8+p.hy*.03)*1.5;
      if(p.kind==='ice')ty+=Math.sin(t*.9)*1.2;
      const dx=p.x-mouse.x,dy=p.y-mouse.y,d2=dx*dx+dy*dy,R=110;
      if(d2<R*R){const d=Math.sqrt(d2)||1,f=(1-d/R)*3.2;p.vx+=dx/d*f;p.vy+=dy/d*f}
      p.vx+=(tx-p.x)*.06;p.vy+=(ty-p.y)*.06;p.vx*=.82;p.vy*=.82;p.x+=p.vx;p.y+=p.vy;
      let a=p.a;if(p.kind==='star'||p.kind==='ring')a*=.6+.4*Math.sin(t*1.6+p.ph);
      ctx.globalAlpha=Math.max(0,Math.min(1,a));
      ctx.fillStyle=(night?HERO_PAL.night:HERO_PAL.day)[p.kind];
      ctx.fillRect(p.x,p.y,p.s,p.s);
    }
    ctx.globalAlpha=1;raf=requestAnimationFrame(frame);
  }
  const onMove=e=>{const r=canvas.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top};
  window.addEventListener('pointermove',onMove);
  window.addEventListener('pointerleave',()=>{mouse.x=mouse.y=-9999});
  window.addEventListener('resize',build);
  build();raf=requestAnimationFrame(frame);
  const stop=()=>{cancelAnimationFrame(raf);window.removeEventListener('pointermove',onMove)};
  /* 搜索转场：所有像素飞向一座冰台 + 三座冰山的形状（对应进入后的冰原地图） */
  stop.morph=()=>{
    const tg=[],gap=Math.max(6,Math.round(Math.min(W,1400)/170));
    const cx=W/2,cy=H*.66,rx=Math.min(W*.4,620),ry=Math.min(H*.075,64);
    for(let y=-ry;y<=ry;y+=gap)for(let x=-rx;x<=rx;x+=gap){if((x*x)/(rx*rx)+(y*y)/(ry*ry)<=1)tg.push([cx+x,cy+y,'plate'])}
    for(let x=-rx;x<=rx;x+=gap*1.4){const y=Math.sqrt(Math.max(0,1-(x*x)/(rx*rx)))*ry;tg.push([cx+x,cy+y+gap,'rim'])}
    [[0,1,1],[-.48,.62,.7],[.48,.66,.7],[-.82,.4,.42],[.82,.42,.42]].forEach(([u,hk,wk])=>{
      const bx=cx+u*rx*.92,by=cy-ry*.25*(1-Math.abs(u)),bh=Math.min(H*.3,250)*hk,bw=Math.min(W*.09,130)*wk;
      for(let y=0;y<bh;y+=gap){const half=bw*(1-y/bh)*(.9+.1*Math.sin(y*.3));for(let x=-half;x<=half;x+=gap)tg.push([bx+x,by-y,'berg'])}
    });
    for(let i=tg.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[tg[i],tg[j]]=[tg[j],tg[i]]}
    pts.forEach((p,i)=>{
      const t=tg[i%tg.length],dup=i>=tg.length;
      p.hx=t[0];p.hy=t[1];p.delay=Math.random()*380;
      p.mk=t[2]==='berg'?'ice':t[2]==='rim'?'ring':'star';p.ma=dup?0:t[2]==='berg'?.95:t[2]==='rim'?.9:.55;
      p.s=t[2]==='berg'?2.6:2.2;
    });
    morphing=true;mt0=performance.now();mouse.x=mouse.y=-9999;
  };
  return stop;
}
