"use strict";
/* 所有几何量来自当前画面，未通过可见性检查的关键点不参与判断。 */
const RULES = { gestureMs: 300, postureMs: 520, leaveMs: 1600, returnMs: 650, calibrationMs: 2100 };
const CHIN_HOLD_MS = 900;
const CHIN_GAP_MS = 350;
const available = (p, min = .54) => p && (p.visibility ?? 1) >= min && p.x >= -.025 && p.x <= 1.025 && p.y >= -.025 && p.y <= 1.025;
const median = a => { const sorted = [...a].sort((l,r)=>l-r); return sorted[Math.floor(sorted.length/2)]; };
const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
const maxAbs = (a,b) => Math.max(Math.abs(a),Math.abs(b));
const createDrinkTracker = () => (typeof DrinkTracker === "function"
  ? new DrinkTracker()
  : { track: null, lastEvent: -Infinity, update: () => null });
function geometry(points,aspect) {
  const nose=points[0],left=points[11],right=points[12];
  if (![nose,left,right].every(p=>available(p))) return null;
  const span=Math.abs(left.x-right.x)*aspect;
  if(span<.085 || span>1.5) return null;
  const cx=(left.x+right.x)/2, sy=(left.y+right.y)/2;
  const eyes=[points[2],points[5]], mouth=[points[9],points[10]];
  const dx=eyes.every(p=>available(p,.42))?Math.abs(eyes[0].x-eyes[1].x):0;
  const eyeTurn=dx>.007?(nose.x-(eyes[0].x+eyes[1].x)/2)/dx:0;
  const ears=[points[7],points[8]], earWidth=ears.every(p=>available(p,.44))?Math.abs(ears[0].x-ears[1].x):0;
  const earTurn=earWidth>.025?(nose.x-(ears[0].x+ears[1].x)/2)/earWidth:eyeTurn;
  const yaw=clamp(eyeTurn*.35+earTurn*.65,-1.8,1.8);
  const mouthPoint=mouth.every(p=>available(p,.44))?{x:(mouth[0].x+mouth[1].x)/2,y:(mouth[0].y+mouth[1].y)/2}:{x:nose.x,y:nose.y+span*.15};
  return {cx,sy,ny:nose.y,span,neck:(sy-nose.y)/span,tilt:(left.y-right.y)/span,yaw,faceKnown:dx>.007,mouth:mouthPoint,
    quality:Math.min(nose.visibility??1,left.visibility??1,right.visibility??1)};
}
const distance=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
// 托腮时手腕常在下巴下方。用相对肩宽的下颌区域，同时检查同一只手的指尖。
function touchesJaw(points, body, aspect, side) {
  const wrist = points[15 + side];
  const elbow = points[13 + side];
  const jaw = { x: body.mouth.x, y: body.mouth.y + body.span * .08 };
  const nearJaw = point => available(point, .55)
    && point.y >= body.mouth.y - body.span * .08
    && distance(point, jaw, aspect) <= body.span * .35;
  if (nearJaw(wrist)) return true;
  if (available(elbow) && elbow.y < jaw.y - body.span * .10) return false;
  if (available(wrist, .50)) {
    if (distance(wrist, jaw, aspect) > body.span * .78) return false;
  } else if (!available(elbow)) {
    return false;
  }
  return [17, 19, 21].filter(index => nearJaw(points[index + side])).length >= 2;
}
function armGesture(p,g,aspect,jawSide) {
  const l=p[15],r=p[16], ls=p[11],rs=p[12], le=p[13],re=p[14];
  const upL=available(l,.58)&&l.y<ls.y-Math.max(.03,g.span*.16);
  const upR=available(r,.58)&&r.y<rs.y-Math.max(.03,g.span*.16);
  if(upL&&upR){
    const stretch=available(le)&&available(re)&&le.y<ls.y-.025&&re.y<rs.y-.025&&
      l.y<p[0].y-g.span*.26&&r.y<p[0].y-g.span*.26;
    return stretch?"双臂上伸":"双手举起";
  }
  if(jawSide !== null || [l,r].some(q=>available(q,.60)&&Math.min(distance(q,g.mouth,aspect),distance(q,p[0],aspect))<g.span*.33))
    return "手靠近脸";
  if(!available(l,.58)&&!available(r,.58))return "手腕未入镜";
  if(upL)return "左手举起";
  if(upR)return "右手举起";
  return "手部放松";
}
const outside=(v,b)=> (v.faceKnown&&b.faceKnown&&Math.abs(v.yaw-b.yaw)>.21) || Math.abs(v.cx-b.cx)>.19 ||
  Math.abs(v.ny-b.ny)>.17 || Math.abs(v.neck-b.neck)>.34;
function matchScore(v,b){
  return Math.abs(v.cx-b.cx)/.17 + Math.abs(v.ny-b.ny)/.17 + Math.abs(v.neck-b.neck)/.33 +
    (v.faceKnown&&b.faceKnown?Math.abs(v.yaw-b.yaw)/.21:0);
}
class MotionSession {
  constructor(){
    this.refs={screen:null,paper:null};this.pending=null;this.history=[];this.sequence=0;this.drinkCount=0;
    this.resetWindow();this.lastT=null;this.cupOn=false;
  }
  resetWindow(){
    this.chinHold = null;
    this.wasNodding = false;
    this.stableValues=new Map();this.swings=new Map();this.centerAnchor=null;this.lastExitHint=-Infinity;
    this.lostAt=null;this.possibleAway=false;this.returnFrom=null;this.stood=false;
    this.drinks=createDrinkTracker();this.held={posture:null,area:null};this.lastWarning={posture:-Infinity,area:-Infinity};
    this.rolling=[];this.qualityLabel="等待画面";this.latest=null;
    if(this.pending)this.pending.samples=[];
  }
  resetTiming(){this.resetWindow();this.lastT=null;this.pending=null;}
  setCup(enabled){this.cupOn=enabled;this.drinks=createDrinkTracker();}
  calibrate(kind){if(!["screen","paper"].includes(kind))return;this.pending={kind,samples:[]};}
  cancelCalibration(){this.pending=null;}
  clearCalibration(){this.refs={screen:null,paper:null};this.pending=null;this.resetTiming();}
  clearHistory(){this.history=[];this.drinkCount=0;}
  event(t,group,label){
    const e={id:++this.sequence,t,group,label};
    this.history.unshift(e);if(this.history.length>60)this.history.pop();return e;
  }
  smooth(key,value,t,ms){
    let s=this.stableValues.get(key);
    if(!s){s={candidate:value,since:t,value:null,at:t};this.stableValues.set(key,s);}
    if(s.candidate!==value){s.candidate=value;s.since=t;}
    const previous=s.value;const changed=value!==previous&&t-s.since>=ms;
    if(changed){s.value=value;s.at=t;}
    return {label:s.value,changed,previous,at:s.at};
  }
  // 只有往返摆动越过最小幅度并出现两次换向，才算挥手或左右转头。
  oscillates(key,value,t,travel,startFromRange=false){
    if(value===null){this.swings.delete(key);return false;}
    let s=this.swings.get(key);
    if(!s || t-s.last>1300){
      s={low:value,high:value,peak:value,direction:0,last:t,turns:[],until:-Infinity};this.swings.set(key,s);
    }
    const delta=value-s.peak;
    if(!s.direction){
      // 挥手的第一帧可能在摆动中点，用已经观察到的两个端点计算首次位移。
      if(startFromRange){s.low=Math.min(s.low,value);s.high=Math.max(s.high,value);}
      if(value-s.low>=travel || s.high-value>=travel){
        s.direction=value-s.low>=travel?1:-1;s.peak=value;s.last=t;
      }
    }else if(s.direction && delta*s.direction>0){
      s.peak=value;s.last=t;
    }else if(s.direction && delta*s.direction<=-travel){
      s.direction*=-1;s.peak=value;s.last=t;s.turns=s.turns.filter(at=>t-at<1650);s.turns.push(t);
      if(s.turns.length>=2 && t-s.turns[0]>=180)s.until=t+740;
    }
    return t<s.until;
  }
  waving(p,g,aspect,t,cupSide){
    let action = "";
    for (const [side, name] of [[0, "左手"], [1, "右手"]]) {
      const shoulder = p[11 + side], elbow = p[13 + side];
      const wrist = p[15 + side], tip = p[19 + side];
      const elbowVisible = available(elbow, .52);
      const raised = side !== cupSide && available(wrist, .54) && (
        wrist.y < shoulder.y - g.span * .12 ||
        (elbowVisible && wrist.y < elbow.y - g.span * .10 && wrist.y < shoulder.y + g.span * .30)
      );
      // 整条前臂挥动时看手腕相对肩的位移，转腕时看指尖相对肘的位移。各自累计换向，避免遮挡后切换参照点产生假挥手。
      const wristX = raised ? (wrist.x - shoulder.x) * aspect / g.span : null;
      const tipX = raised && elbowVisible && available(tip, .58) && distance(tip, wrist, aspect) < g.span * .65
        ? (tip.x - elbow.x) * aspect / g.span : null;
      const armWave = this.oscillates(name + "腕", wristX, t, .18, true);
      const wristWave = this.oscillates(name + "指", tipX, t, .17, true);
      if (armWave || wristWave) action = name + "挥动";
    }
    return action;
  }
  trackThinking(side, t) {
    const hold = this.chinHold;
    if (side === null) {
      if (hold && t - hold.lastSeen > CHIN_GAP_MS) this.chinHold = null;
      else if (hold) hold.interrupted = true;
      return false;
    }
    if (!hold || hold.side !== side || t - hold.lastSeen > (hold.interrupted ? CHIN_GAP_MS : 1000)) {
      this.chinHold = { side, lastSeen: t, heldMs: 0, interrupted: false, confirmed: false };
      return false;
    }
    // 偶尔漏一帧可续接，但漏掉的时间不算入托腮时长；一直托着只记一次。
    if (!hold.interrupted) hold.heldMs += Math.min(t - hold.lastSeen, CHIN_GAP_MS);
    hold.lastSeen = t;
    hold.interrupted = false;
    if (!hold.confirmed && hold.heldMs >= CHIN_HOLD_MS) {
      hold.confirmed = true;
      this.event(t, "手部", "托腮思考");
    }
    return hold.confirmed;
  }
  sample(v,t){
    const c=this.pending;if(!c)return 0;
    const first=c.samples[0];
    if(first && (maxAbs(v.cx-first.cx,v.ny-first.ny)>.042 || Math.abs(v.span/first.span-1)>.16))c.samples=[];
    c.samples.push({...v,t});
    const part=clamp(Math.min((t-c.samples[0].t)/RULES.calibrationMs,c.samples.length/8),0,1);
    if(part>=1){
      const b={};for(const key of ["cx","sy","ny","span","neck","tilt","yaw"])b[key]=median(c.samples.map(f=>f[key]));
      b.faceKnown=c.samples.filter(f=>f.faceKnown).length>=c.samples.length*.65;
      this.refs[c.kind]=b;this.event(t,"校准",c.kind==="screen"?"已记录屏幕姿势":"已记录纸笔姿势");
      this.pending=null;this.stableValues.delete("posture");this.stableValues.delete("head");
      this.held={posture:null,area:null};
    }
    return part;
  }
  heldEvent(t,key,flag,ms,label){
    if(!flag){this.held[key]=null;return;}
    if(this.held[key]===null)this.held[key]=t;
    if(t-this.held[key]>=ms && t-this.lastWarning[key]>300000){this.event(t,"持续状态",label);this.lastWarning[key]=t;}
  }
  step({t,points=[],aspect=4/3,bright=90,contrast=35,cups=[],objectsFresh=false,detectThinking=true}){
    if(this.lastT!==null && (t<this.lastT||t-this.lastT>1800))this.resetWindow();
    this.lastT=t;
    const dim=bright<20,flat=contrast<4.2;
    const g=dim||flat?null:geometry(points,aspect);
    const drink=this.cupOn?this.drinks.update({t,points,body:g,aspect,cups,fresh:objectsFresh,badLight:dim||flat}):null;
    const result={valid:!!g,points,confidence:g?.quality??0,bright,qualityLabel:this.qualityLabel,postureDeviated:false,areaDeviated:false,postureHeldMs:0,areaHeldMs:0,nodding:false,action:"等待画面",posture:"等待头肩",hand:"等待头肩",seat:"无法判断",area:"等待头肩",cup:drink?.label??"未开启",drink,calibration:0,notice:"",pointsVisible:points.filter(p=>available(p)).length};
    if(!g){
      this.trackThinking(null, t);
      if(this.lostAt===null)this.lostAt=t;
      const hint=this.lastExitHint;
      if(dim||flat){this.lastExitHint=-Infinity;this.qualityLabel=dim?"画面过暗":"画面缺乏细节";}
      else this.qualityLabel="暂时看不清头肩";
      result.qualityLabel=this.qualityLabel;
      if(!dim&&!flat && !this.possibleAway && hint>=this.lostAt-1100 && t-this.lostAt>=RULES.leaveMs){
        this.possibleAway=true;this.event(t,"座位","可能离座");this.lastExitHint=-Infinity;
      }
      result.seat=this.possibleAway&&!dim&&!flat?"可能离座":"无法判断";
      result.action=result.seat==="可能离座"?"可能离座":this.qualityLabel;
      result.notice=this.possibleAway&&!dim&&!flat?"已观察到向边缘移动后离开画面":"光线和头肩清晰后会继续判断";
      if(this.pending)this.pending.samples=[];
      this.held={posture:null,area:null};this.returnFrom=null;
      this.stableValues.clear();this.swings.clear();this.latest=result;return result;
    }
    this.qualityLabel="头肩清晰";this.lostAt=null;result.calibration=this.sample(g,t);
    const refs=Object.entries(this.refs).filter(([,v])=>v);
    const sorted=refs.map(([key,b])=>({key,b,score:matchScore(g,b)})).sort((a,b)=>a.score-b.score);
    const ref=sorted[0]?.b;const normal=refs.some(([,b])=>!outside(g,b));
    const standing=refs.length>0&&refs.every(([,b])=>g.sy<b.sy-.115 && g.ny<b.ny-.12 && g.span<b.span*1.24);
    const turned=g.faceKnown && (refs.length?refs.every(([,b])=>b.faceKnown&&Math.abs(g.yaw-b.yaw)>.16):Math.abs(g.yaw)>.19);
    const turning=this.oscillates("头",g.faceKnown?g.yaw:null,t,.087);
    const nodding=!standing && !turning && this.oscillates("点头",g.neck,t,.078);
    if(nodding && !this.wasNodding) this.event(t,"姿态","点头");
    this.wasNodding=nodding;
    const close=refs.length>0&&refs.every(([,b])=>g.span>b.span*1.24);
    const tilted=ref&&Math.abs(g.tilt-ref.tilt)>.21;
    const lowered=ref&&ref.neck-g.neck>.21&&!normal;
    const rawPosture=standing?"起身":close?"身体前倾":tilted?"身体侧倾":turning?"左右转头":turned?"头转向侧面":lowered?"头部低垂":ref?"坐姿平稳":"头肩已入镜";
    const posture=this.smooth("posture",rawPosture,t,RULES.postureMs);
    const cupSide = this.drinks.track?.side;
    const jawSide = [0, 1].find(side => side !== cupSide && touchesJaw(points, g, aspect, side)) ?? null;
    const wave = this.waving(points, g, aspect, t, cupSide);
    const handLabel = wave || armGesture(points, g, aspect, jawSide);
    // 挥手已经经过两次换向确认，其余静态手势仍需稳定数帧。
    const arm = this.smooth("hand", handLabel, t, wave ? 0 : RULES.gestureMs);
    const cupAtMouth = drink?.stage >= 2 || drink?.label === "杯子已在嘴边";
    const canThink = detectThinking && !cupAtMouth;
    if (!canThink) this.chinHold = null;
    const thinking = this.trackThinking(canThink && handLabel === "手靠近脸" ? jawSide : null, t);
    if(posture.changed&&!["起身","头肩已入镜","坐姿平稳"].includes(posture.label))this.event(t,"姿态",posture.label);
    if(arm.changed && arm.label!=="手腕未入镜" && (arm.label!=="手部放松"||arm.previous!==null&&arm.previous!=="手腕未入镜"))
      this.event(t,"手部",arm.label==="手部放松"?"手已放下":arm.label);
    result.hand=arm.label??"观察中";result.posture=posture.label??"观察中";
    result.area=refs.length?(standing?"起身中":!normal?"偏离学习区":sorted[1]&&sorted[1].score-sorted[0].score<.28?"常用学习区":sorted[0].key==="screen"?"屏幕参考区":"纸笔参考区"):"待校准";
    const postureDeviated = !!ref && !standing && (close || tilted || lowered);
    const areaDeviated = !!ref && !standing && !normal;
    this.heldEvent(t,"posture",postureDeviated,20000,"坐姿持续偏离 20 秒");
    this.heldEvent(t,"area",areaDeviated,30000,"持续偏出学习区 30 秒");
    result.qualityLabel=this.qualityLabel;
    result.postureDeviated=postureDeviated;
    result.areaDeviated=areaDeviated;
    result.nodding=nodding;
    result.postureHeldMs=this.held.posture!==null?Math.max(0,t-this.held.posture):0;
    result.areaHeldMs=this.held.area!==null?Math.max(0,t-this.held.area):0;
    // 只有向边缘连续移动的证据才能开启离座候选，单纯站起或突然遮挡都不算离座。
    this.rolling=this.rolling.filter(v=>t-v.t<2300);this.rolling.push({t,x:g.cx});
    if(this.centerAnchor===null || (!standing && g.cx>.40&&g.cx<.60 && (!ref||normal)))this.centerAnchor=g.cx;
    const start=this.rolling[0]?.x??g.cx,anchor=ref?.cx??this.centerAnchor??start;
    const edgeDir=g.cx<.27?-1:g.cx>.73?1:0;
    if(edgeDir && edgeDir*(g.cx-start)>.07 && edgeDir*(g.cx-anchor)>.13)this.lastExitHint=t;
    else if(!edgeDir)this.lastExitHint=-Infinity;
    const seat=this.smooth("seat",standing?"站立":ref?"在座":"在画面",t,RULES.returnMs);
    if(seat.changed&&seat.label==="站立"&&!this.stood){this.event(t,"座位","起身");this.stood=true;}
    if(this.possibleAway){
      if(ref && (standing||!normal))this.returnFrom=null;
      else if(this.returnFrom===null)this.returnFrom=t;
      if(this.returnFrom!==null && t-this.returnFrom>=RULES.returnMs){
        this.event(t,"座位",ref?"回到座位":"回到画面");this.possibleAway=false;this.stood=false;this.returnFrom=null;
        this.lastExitHint=-Infinity;
      }
    }else if(seat.changed&&seat.label==="在座"&&this.stood){this.event(t,"座位","坐回座位");this.stood=false;}
    result.seat=this.possibleAway?"已重新入镜":seat.label??"观察中";
    if(this.drinks.track && (drink?.label==="已拿杯"||drink?.stage===2) && result.hand!=="手腕未入镜"){
      result.hand=(this.drinks.track.side===0?"左手":"右手")+"持杯";
    }
    if(drink?.recorded){this.event(t,"杯瓶","疑似喝水");this.drinkCount++;}
    const lastDrink=this.cupOn && t-this.drinks.lastEvent<1700;
    const handActive=!["手部放松","手腕未入镜","观察中"].includes(result.hand);
    result.action=handActive?result.hand:result.posture;
    if(thinking)result.action="托腮思考";
    if(drink?.stage===2)result.action=drink.label;
    if(lastDrink)result.action="疑似喝水";
    result.notice=this.pending?"请保持当前姿势约两秒":lastDrink?"本次动作已写入下方记录":drink?.stage>=1?"喝水进度和本段次数显示在下方":ref?"按你的学习姿势作比较":"记录一种常用坐姿后，可比较前倾和起身";
    this.latest=result;return result;
  }
}
