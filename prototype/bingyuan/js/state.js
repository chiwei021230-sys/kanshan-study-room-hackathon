/* ===================== 状态 ===================== */
let MAIN_Q=window.KB_Q||'2027年还值得考研吗？';
const state={
  field:'main',            // 当前冰原：main 或 ISLANDS 的 key
  rot:0,                   // 冰台转角（单位：格），整数时正对 C 位
  rotating:false,
  dive:false,
  f:{hot:false,verified:false,lived:false},
  route:[{field:'main',label:MAIN_Q}],   // 航线：走过的冰原
  trail:[{label:'🔍 '+MAIN_Q}],          // 探索记录（我的冰原用）
  opened:false, vbY:0, foxHop:false, landPop:false,
  visited:new Set(['main'])           // 走过的冰原（航线小地图点亮用）
};
const fPosts=()=>POSTS.filter(p=>(!state.f.hot||p.votes>=3000)&&(!state.f.verified||p.verified)&&(!state.f.lived||p.lived));

function stats(list){
  if(!list.length) return {mean:0,cons:1};
  const mean=list.reduce((a,b)=>a+b,0)/list.length;
  const sd=Math.sqrt(list.reduce((a,b)=>a+(b-mean)**2,0)/list.length);
  return {mean,cons:Math.max(.2,Math.min(.95,1-sd*1.1))};
}

/* 水下三层的条目：{t 文字, src 来源, post 帖子 id, gem 是否被低估} */
const fromComment=({p,c})=>({t:c.t,src:`${c.f} 楼评论 · 《${p.title.slice(0,12)}…》`,post:p.id});
const fromPost=p=>({t:p.title,src:`${p.author} · ${p.role} · 👍 ${fmt(p.votes)}`,post:p.id,gem:!!p.gem});

/* 主冰原：由帖子数据计算 */
function buildMainField(){
  const fp=fPosts();
  const bergs=ORDER.map(id=>{
    const C=CLUSTERS[id];
    if(id==='core'){
      const prim=fp.filter(p=>p.primary==='core');
      const shallow=prim.flatMap(p=>p.comments.map(c=>({p,c}))).slice(0,4).map(fromComment);
      const mid=fp.filter(p=>p.gem).concat(fp.filter(p=>!p.gem&&p.lived&&p.votes<1000)).slice(0,4).map(fromPost);
      const deep=fp.filter(p=>p.stance<=-0.55).slice(0,4).map(fromPost);
      const st=stats(fp.map(p=>p.stance));
      return {id,kind:'core',name:C.name,emoji:C.emoji,conclusion:C.conclusion,count:fp.length,mean:st.mean,cons:Math.max(st.cons,.6),
              above:prim.length?prim:fp.slice().sort((a,b)=>b.votes-a.votes).slice(0,3),under:{shallow,mid,deep}};
    }
    const prim=fp.filter(p=>p.primary===id);
    const mounted=fp.flatMap(p=>p.primary===id?[]:p.comments.filter(c=>c.mount===id).map(c=>({p,c})));
    const st=stats(prim.map(p=>p.stance).concat(mounted.map(m=>m.p.stance)));
    const sg=Math.sign(st.mean);
    // 深水：与本冰山主流立场相反的帖子 + 评论区反驳
    const deepPosts=Math.abs(st.mean)>0.12?prim.filter(p=>Math.sign(p.stance)!==sg&&Math.abs(p.stance)>=0.3):prim.filter(p=>Math.abs(p.stance)>=0.6);
    // 中层：低赞但具体的亲历 / 被低估的回答
    const midPosts=prim.filter(p=>!deepPosts.includes(p)&&(p.gem||(p.lived&&p.votes<3000)));
    // 浅水：别的帖子评论区挂载过来的 + 本类帖子评论区的补充
    const own=prim.flatMap(p=>p.comments.filter(c=>c.kind==='补充').map(c=>({p,c})));
    const rebut=prim.flatMap(p=>p.comments.filter(c=>c.kind==='反驳').map(c=>({p,c})));
    const above=prim.filter(p=>!deepPosts.includes(p)&&!midPosts.includes(p)).sort((a,b)=>b.votes-a.votes);
    return {id,kind:'berg',name:C.name,emoji:C.emoji,conclusion:C.conclusion,count:prim.length+mounted.length,mean:st.mean,cons:st.cons,
      above:above.length?above:prim.slice(0,2),
      under:{shallow:mounted.concat(own).slice(0,4).map(fromComment),
             mid:midPosts.slice(0,4).map(fromPost),
             deep:deepPosts.map(fromPost).concat(rebut.map(fromComment)).slice(0,4)}};
  });
  return {key:'main',q:MAIN_Q,bergs};
}

/* 关联冰原：来自 ISLANDS 示例数据 */
function buildIslandField(key){
  const I=ISLANDS[key];
  const toItems=a=>(a||[]).map(([t,src,gem])=>({t,src,gem:!!gem}));
  const bergs=I.bergs.map((b,i)=>({id:key+'_'+i,kind:'berg',name:b.name,emoji:b.emoji,conclusion:b.conclusion,count:b.count,mean:b.mean,cons:b.cons,
    above:b.above,under:{shallow:toItems(b.under.shallow),mid:toItems(b.under.mid),deep:toItems(b.under.deep)}}));
  const all=I.bergs.reduce((a,b)=>a+b.count,0);
  const core={id:key+'_core',kind:'core',name:'综合解法',emoji:'🧊',conclusion:I.core,count:all,mean:I.bergs.reduce((a,b)=>a+b.mean,0)/I.bergs.length,cons:.65,
    above:I.bergs.map(b=>b.above[0]),
    under:{shallow:bergs.flatMap(b=>b.under.shallow).slice(0,2),mid:bergs.flatMap(b=>b.under.mid).filter(x=>x.gem).slice(0,2),deep:bergs.flatMap(b=>b.under.deep).slice(0,2)}};
  return {key,q:I.q,bergs:[core,...bergs]};
}

let FIELD=null;
function getField(){if(window.KB_LIVE_MODEL){FIELD=window.KB_LIVE_MODEL.field;return FIELD}FIELD=state.field==='main'?buildMainField():buildIslandField(state.field);return FIELD}
const curIdx=()=>{const n=FIELD&&FIELD.bergs?FIELD.bergs.length:0;if(!n)return 0;return ((Math.round(state.rot)%n)+n)%n};
const curBerg=()=>FIELD.bergs[curIdx()];
