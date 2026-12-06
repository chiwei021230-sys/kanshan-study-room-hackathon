"use strict";
/* 用同一只手和同一个杯子的连续运动判断一次喝水，全程使用视频时间（毫秒）。 */
const RECENT_BOX_MS = 750;
const PERSON_GAP_MS = 850;
const RELEASE_MS = 120;
const CONTACT_MS = 250;
const cupCenter = box => ({x:box.x + box.w/2, y:box.y + box.h/2});
const visible = p => p && (p.visibility ?? 1) >= .40 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
const scoreBox = box => box.score >= .28 && box.w > 0 && box.w < .65 && box.h > 0 && box.h < .8;
function distanceTo(a,b,body) {
  return Math.hypot((a.x-b.x)*body.aspect,a.y-b.y)/body.span;
}
function gapToBox(point,box,body) {
  const x=Math.max(box.x-point.x,point.x-box.x-box.w,0);
  const y=Math.max(box.y-point.y,point.y-box.y-box.h,0);
  return Math.hypot(x*body.aspect,y)/body.span;
}
function gripFor(points,side,body) {
  const wrist=points[15+side];
  const fingers=[17,19,21].map(i=>points[i+side]).filter(visible)
    .filter(p=>!visible(wrist)||distanceTo(wrist,p,body)<.70);
  if(!visible(wrist)&&fingers.length<2)return null;
  const grip=visible(wrist)?[wrist,...fingers]:fingers;
  return {x:grip.reduce((s,p)=>s+p.x,0)/grip.length,
    y:grip.reduce((s,p)=>s+p.y,0)/grip.length, wrist:visible(wrist)?wrist:null};
}
function gripGap(hand,box,body) {
  return Math.min(gapToBox(hand,box,body),hand.wrist?gapToBox(hand.wrist,box,body):Infinity);
}
function view(stage,label,hint,recorded=false) {return {stage,label,hint,recorded};}
const waiting = () => view(0,"寻找杯瓶","让嘴、拿杯的手和杯身同时入镜。橙框表示已经看到了杯瓶。");
const held = () => view(1,"已拿杯","按平常速度把杯口送到嘴边。");
const approaching = () => view(2,"杯口到嘴边","正在确认杯口停留。可以自然喝一口。");
const atMouth = () => view(2,"已确认到嘴边","自然放下杯子。画面能看到杯子或拿杯的手向下移动，就能完成记录。");
const obscured = () => view(2,"正跟随拿杯的手","杯框暂时消失。自然放下，让杯身在拿杯的手旁重新入镜。");
const done = recorded => view(3,"已记录疑似喝水","这一次已记入动作记录。再次举杯后可记录下一次。",recorded);

class DrinkTracker {
  constructor(){
    this.track=null;this.lastEvent=-Infinity;this.lastPerson=-Infinity;this.lastObject=-Infinity;this.missingBody=false;
  }
  acquire(t,boxes,hands,b){
    let choice=null,nearOnly=false;
    for(const box of boxes){
      if(box.score<.38)continue;
      const gap=gapToBox(b.mouth,box,b);
      for(const [side,hand] of hands.entries()){
        if(!hand)continue;
        const grip=gripGap(hand,box,b);
        if(grip>.31)continue;
        if(gap<.13){nearOnly=true;continue;}
        const rank=grip+.22*distanceTo(hand,cupCenter(box),b)-box.score*.08;
        if(!choice||rank<choice.rank)choice={box,hand,side,gap,rank};
      }
    }
    if(!choice)return nearOnly?view(0,"杯子已在嘴边","先把杯子自然放低，再试一次完整的举杯动作。"):null;
    const {box,hand,side,gap}=choice;
    const corners=[{x:box.x,y:box.y},{x:box.x+box.w,y:box.y},{x:box.x,y:box.y+box.h},{x:box.x+box.w,y:box.y+box.h}];
    const reach=Math.min(.78,Math.max(.42,...corners.map(p=>distanceTo(hand,p,b)+.11)));
    this.track={side,box,gripAtBox:hand,lastBox:t,origin:cupCenter(box),originHand:hand,startGap:gap,
      startHandRange:distanceTo(hand,b.mouth,b),reach,carried:false,lowHits:1,strongStart:box.score>=.50&&gripGap(hand,box,b)<.13,
      handAt:t,previousHand:hand,
      touch:null,leaveAt:null,leaveLast:null};
    return held();
  }
  match(t,boxes,hand,b){
    const tr=this.track,age=t-tr.lastBox;
    const reacquiring=age>1750;
    if(reacquiring && !((tr.carried||tr.strongStart)&&tr.touch&&tr.gripAtBox&&hand&&age<26000))return null;
    const previous=cupCenter(tr.box);
    const expected=hand&&tr.gripAtBox?{x:previous.x+hand.x-tr.gripAtBox.x,y:previous.y+hand.y-tr.gripAtBox.y}:null;
    const limit=.23+Math.min(.55,age*.00085);
    let best=null,bestCost=Infinity;
    for(const box of boxes){
      const size=Math.sqrt(box.w*box.h/(tr.box.w*tr.box.h));
      if(size<.40 || size>2.45)continue;
      const pos=cupCenter(box),toOld=distanceTo(previous,pos,b);
      const toHand=expected?distanceTo(expected,pos,b):Infinity;
      const grip=hand?gripGap(hand,box,b):.20;
      // 杯子转过角度后中心可能偏移。已见下降动作时，还可凭手、框边缘和大小重新关联；
      // 遮挡候选仍须有两次独立的返回检测，较弱的单帧不能独自记录。
      const supportedReturn=tr.touch?.confirmed && tr.leaveAt!==null && expected && hand && grip<.16 &&
        size>.50 && size<1.95 && toHand<.54 && gapToBox(expected,box,b)<.24;
      if(reacquiring && !supportedReturn && (box.score<.38||grip>.19||toHand>.33))continue;
      if(box.score<.38 && (!hand||grip>.22))continue;
      if(grip>.44 && toOld>.16)continue;
      const displacement=Math.min(toOld,toHand);
      if(displacement>limit)continue;
      const cost=displacement+Math.min(grip,.6)*.40+Math.abs(Math.log(size))*.13;
      if(cost<bestCost){best=box;bestCost=cost;}
    }
    return best;
  }
  update({t,points,body,aspect,cups=[],fresh=false,badLight=false}){
    // 缓存的旧框可以继续画在屏幕上，只有新一轮物体检测能提供新的杯子证据。
    const boxes=fresh?cups.filter(scoreBox):[];
    if(boxes.length)this.lastObject=t;
    if(badLight){this.track=null;this.lastObject=-Infinity;return view(0,"看不清画面","调整光线，让头肩和拿杯的手入镜。");}
    if((!body||this.missingBody) && t-this.lastPerson>PERSON_GAP_MS)this.track=null;
    if(!body){
      this.missingBody=true;
      if(this.track?.touch)this.track.touch.lastEvidence=null;
      if(this.track){this.track.leaveAt=null;this.track.leaveLast=null;}
      if(t-this.lastEvent<1700)return done(false);
      return view(this.track?.touch?2:this.track?1:0,t-this.lastObject<700?"看到杯瓶":"等待头肩",
        "让头肩回到画面。短暂遮挡会保留当前步骤。");
    }
    const cadence=Math.max(0,Math.min(1500,t-this.lastPerson));
    const continuity=Math.min(1800,Math.max(650,cadence*1.45));
    this.missingBody=false;this.lastPerson=t;
    const b={span:body.span,aspect,mouth:body.mouth};
    const hands=[gripFor(points,0,b),gripFor(points,1,b)];
    if(t-this.lastEvent<950)return done(false);
    let tr=this.track;
    if(tr && (tr.touch?t-tr.touch.last>4700:t-tr.lastBox>(tr.carried||tr.strongStart?2200:1450))){
      this.track=null;tr=null;
    }
    if(!tr){
      const pick=this.acquire(t,boxes,hands,b);
      if(pick)return pick;
      if(t-this.lastEvent<1700)return done(false);
      return t-this.lastObject<700?view(0,"看到杯瓶","已经看到杯子。握住杯身或杯把，让拿杯的手也入镜。"):waiting();
    }
    const hand=hands[tr.side];
    if(hand){
      const handElapsed=t-tr.handAt, travelLimit=Math.min(2.25,Math.max(.95,.20+handElapsed*.00165));
      if(handElapsed>continuity || distanceTo(tr.previousHand,hand,b)>travelLimit){
        tr.carried=false;tr.strongStart=false;tr.lowHits=0;
        if(tr.touch?.real===0)tr.touch=null;
      }
      tr.handAt=t;tr.previousHand=hand;
    }
    const box=this.match(t,boxes,hand,b);
    if(box){
      const pos=cupCenter(box),gap=gapToBox(b.mouth,box,b);
      if(hand && gripGap(hand,box,b)>.44 && !tr.touch?.real){
        this.track=null;return view(0,"看到杯瓶","杯子和手已经分开。下次拿起后会重新跟随。");
      }
      // 初次加载模型会拉长帧间隔。后续重新看清同一只手握杯时，应重新建立持杯证据。
      if(!tr.touch && hand && gap>.15 && box.score>=.38 && gripGap(hand,box,b)<.16){
        tr.lowHits++;
        if(box.score>=.50||tr.lowHits>=2)tr.strongStart=true;
      }
      if(hand && box.score>=.38 && tr.startGap-gap>.065 && distanceTo(tr.origin,pos,b)>.095){
        const predicted={x:tr.origin.x+hand.x-tr.originHand.x,y:tr.origin.y+hand.y-tr.originHand.y};
        if(distanceTo(pos,predicted,b)<.22 && distanceTo(hand,tr.originHand,b)>.08)tr.carried=true;
      }
      tr.box=box;tr.lastBox=t;tr.gripAtBox=hand && gripGap(hand,box,b)<.38?hand:null;
    }
    let estimate=box;
    if(!estimate && hand && tr.gripAtBox && t-tr.lastBox<=RECENT_BOX_MS){
      estimate={...tr.box,x:tr.box.x+hand.x-tr.gripAtBox.x,y:tr.box.y+hand.y-tr.gripAtBox.y};
    }
    const mouthGap=estimate?gapToBox(b.mouth,estimate,b):Infinity;
    const center=estimate?cupCenter(estimate):null;
    const depth=center?(center.y-b.mouth.y)/b.span:null;
    const handDepth=hand?(hand.y-b.mouth.y)/b.span:null;
    const handRange=hand?distanceTo(hand,b.mouth,b):Infinity;
    const raised=center && distanceTo(center,tr.origin,b)>.13 && tr.startGap-mouthGap>.105;
    const isNear=mouthGap<.142 && raised;
    let touch=tr.touch;
    if(touch && !touch.confirmed && t-touch.last>Math.max(850,continuity)){tr.touch=null;touch=null;}
    // 杯子随手上升后被遮住，可以保留一个候选，必须在下降途中重新检出杯子才可补记。
    const handNear=!box && (tr.carried||tr.strongStart) && hand && handRange<tr.reach && handDepth<.60 &&
      tr.startHandRange-handRange>(tr.carried ? .30 : .55) && (t-tr.lastBox<2200||touch&&t-touch.last<=continuity) && t-tr.lastBox<26000;
    const direct=!!box && isNear && (hand?gripGap(hand,box,b)<.37:tr.carried && t-tr.handAt<600);
    if(direct || !box && isNear && touch && handRange<.80 || handNear){
      if(!touch)touch=tr.touch={last:t,lastEvidence:null,visibleMs:0,real:0,confirmed:false,
        priorCarry:tr.carried,firstReturn:null,returnTravel:false,returnHits:0,topDepth:Infinity,topHand:Infinity,nearHandRange:Infinity};
      if(touch.lastEvidence!==null && t-touch.lastEvidence<=Math.max(560,cadence*1.4)){
        touch.visibleMs+=Math.min(350,t-touch.lastEvidence);
      }
      touch.lastEvidence=t;touch.last=t;
      if(direct)touch.real++;
      if(depth!==null)touch.topDepth=Math.min(touch.topDepth,depth);
      if(hand){touch.topHand=Math.min(touch.topHand,handDepth);touch.nearHandRange=Math.min(touch.nearHandRange,handRange);}
      if(touch.visibleMs>=(touch.real>=2?CONTACT_MS:touch.real===1?370:460))touch.confirmed=true;
      tr.leaveAt=null;tr.leaveLast=null;
      return touch.real===0?obscured():touch.confirmed?atMouth():approaching();
    }
    if(touch && !touch.confirmed)touch.lastEvidence=null;
    if(touch?.confirmed){
      const cupLower=box && mouthGap>.15 && depth-touch.topDepth>.16;
      const handLower=hand && handDepth-touch.topHand>.23 && handRange-touch.nearHandRange>.10;
      if(touch.real===0 && box && hand && (tr.carried||tr.strongStart) && gripGap(hand,box,b)<.25 &&
         handDepth-touch.topHand>.13 && distanceTo(cupCenter(box),tr.origin,b)>.16 && tr.startGap-mouthGap>.10){
        touch.returnHits++;
        const pos=cupCenter(box);
        if(!touch.firstReturn)touch.firstReturn={pos,hand};
        else if(pos.y-touch.firstReturn.pos.y>.055*b.span && hand.y-touch.firstReturn.hand.y>.045*b.span){
          const aligned={x:touch.firstReturn.pos.x+hand.x-touch.firstReturn.hand.x,y:touch.firstReturn.pos.y+hand.y-touch.firstReturn.hand.y};
          if(distanceTo(pos,aligned,b)<.19)touch.returnTravel=true;
        }
      }
      if(cupLower||handLower){
        if(tr.leaveAt===null)tr.leaveAt=t;
        tr.leaveLast=t;
      }else if(tr.leaveLast!==null && (t-tr.leaveLast>475 || box || hand)){
        tr.leaveAt=null;tr.leaveLast=null;
      }
      // 已经看见向下离开嘴边后，杯与手越过画面下沿也可以收尾。单纯消失不记。
      const exited=tr.leaveLast!==null && !box && !hand && fresh && t-tr.leaveLast<=475;
      const corroborated=touch.real>0||touch.returnHits>=2&&(touch.priorCarry||touch.returnTravel);
      if(corroborated && tr.leaveAt!==null && t-tr.leaveAt>=RELEASE_MS && (cupLower||handLower||exited)){
        this.lastEvent=t;this.track=null;return done(true);
      }
      if(!touch.real && tr.leaveAt!==null)return view(2,"已看到放杯动作","已看到手往下放，正在核对杯子。让杯身在镜头内露出一下。");
      return touch.real>0?atMouth():obscured();
    }
    if(box && mouthGap>.17){
      if(hand && mouthGap>tr.startGap && !touch){
        tr.startGap=mouthGap;tr.origin=center;tr.originHand=hand;tr.startHandRange=handRange;
      }
    }
    if(touch)return touch.real>0?approaching():obscured();
    if(t-tr.lastBox>700)return view(1,"暂时没跟到杯框","让杯身稍微露出来，便于继续跟上这只杯子。");
    return held();
  }
}
