"use strict";
const $ = id => document.getElementById(id);
const stage=$("stage"), video=$("inputVideo"), feed=$("feed"), ink=$("ink");
const ctx=feed.getContext("2d",{alpha:false}), pen=ink.getContext("2d");
const capture=document.createElement("canvas"), captureCtx=capture.getContext("2d",{alpha:false});
const small=document.createElement("canvas");small.width=32;small.height=24;
const meter=small.getContext("2d",{willReadFrequently:true});
const labels={wave:"举手挥动",turn:"左右转头",drink:"桌前举杯"};
const posters={wave:$("poster").src,turn:"assets/turn-poster.webp",drink:"assets/drink-poster.webp"};
const links=[[0,2],[0,5],[2,7],[5,8],[9,10],[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]];
let cur=null,session=new MotionSession(),reading=null,overlay=[],historyKey="",timer,framePainted=false;
function value(id,content){const el=$(id);if(el.textContent!==content)el.textContent=content;}
function clock(ms){const s=Math.max(0,Math.floor(ms/1000));return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}
function tell(msg){value("feedback",msg);$("feedback").hidden=!msg;}
function busy(msg){$("busyBox").hidden=!msg;value("busyText",msg||"");}
function signal(label,type=""){const el=$("signal");el.className="signal "+type;el.lastElementChild.textContent=label;}
function listHistory(){
  const events=session.history, key=(events[0]?.id??0)+"-"+events.length;
  if(historyKey===key)return;historyKey=key;
  value("count",String(events.length));$("clear").disabled=!events.length;$("emptyLog").hidden=!!events.length;
  const fragment=document.createDocumentFragment();
  for(const item of events){
    const li=document.createElement("li"),at=document.createElement("time"),dot=document.createElement("i"),
      name=document.createElement("span"),group=document.createElement("small");
    at.textContent=clock(item.t);name.textContent=item.label;group.textContent=item.group;
    li.append(at,dot,name,group);fragment.append(li);
  }
  $("events").replaceChildren(fragment);
}
function calibrations(){
  const moving=!!cur?.playing && !cur.loading, pending=session.pending?.kind;
  for(const [kind,id,mark] of [["screen","calScreen","screenMark"],["paper","calPaper","paperMark"]]){
    $(id).disabled=!moving || !reading?.valid || !!pending && pending!==kind;
    value(mark,pending===kind?"取消":session.refs[kind]?"已记录":"记录");
  }
  $("resetCal").disabled=!(session.refs.screen||session.refs.paper||pending);
  const names=[session.refs.screen?"屏幕":"",session.refs.paper?"纸笔":""].filter(Boolean);
  value("calInfo",pending?"请保持姿势，直到进度完成":names.length?"已记录"+names.join("、")+"姿势，可重新采样":!cur?"开始识别后可校准":!moving?"播放或开启摄像头后可校准":reading?.valid?"头肩已入镜，可选择一种姿势":"等头肩清晰入镜后可校准");
  $("calProgress").hidden=!pending;$("calProgress").value=reading?.calibration||0;
}
function result(){
  const active=!!cur;
  value("action",reading?.action||(cur?.loading?"正在准备":active?"寻找头肩":"等待开始"));
  value("tip",reading?.notice||(active?"让头肩进入画面，双手尝试举过肩。":"播放样片或开启摄像头，动作会显示在这里。"));
  for(const k of ["posture","hand","seat","area"])value(k,reading?.[k]||(k==="area"?"待校准":"—"));
  value("cupState",!$("cup").checked?"未开启":reading?.cup&&reading.cup!=="未开启"?reading.cup:"等待识别");
  $("drinkGuide").hidden=!$("cup").checked;
  if($("cup").checked){
    const observation=reading?.drink;
    value("drinkCount","本段已记 "+session.drinkCount+" 次");
    const hint=observation?.hint??"让嘴、拿杯的手和杯身同时入镜。";
    const slow=cur?.type==="camera" && cur.playing && cur.fpsTimes.length>=3 && cur.fps<2.5;
    value("drinkHint",slow && observation?.stage!==3?hint+" 当前取样较慢，放下时可在镜头内多停半秒。":hint);
    for(const [index,step] of Array.from($("drinkSteps").children).entries()){
      step.classList.toggle("seen",index<(observation?.stage??0));
    }
  }
  if(!cur)signal("待机");else if(cur.loading)signal("准备中");else if(cur.ended)signal("播放结束");
  else if(!cur.playing)signal("已暂停");else if(reading?.valid)signal("头肩清晰","good");else signal(reading?session.qualityLabel:"寻找头肩","warn");
  listHistory();calibrations();
}
function controls(){
  const r=cur,cam=r?.type==="camera",playing=r?.playing;
  $("camera").classList.toggle("active",cam);$("camera").querySelector("span").textContent=cam?(r.loading?"取消开启":"关闭摄像头"):"开启摄像头";
  $("stop").disabled=!r;$("play").disabled=!!cam || !!r?.loading;
  $("play").innerHTML=icon(playing?"pause":"play");
  const playLabel=cam?"摄像头识别中":playing?"暂停视频":r?.ended?"重播视频":r?"继续视频":"播放样片";
  $("play").title=playLabel;$("play").setAttribute("aria-label",playLabel);
  $("seek").disabled=!r || !!cam || !r.duration || !!r.loading;
  value("sourceLabel",cam?(r.loading?"连接摄像头":"摄像头已开启"):r?.type==="file"?r.name:r?.type==="sample"?"内置样片 · "+r.name:"摄像头已关闭");
  stage.classList.toggle("mirror",!!cam);
  $("cover").hidden=!!r&&framePainted;feed.hidden=!r||!framePainted;ink.hidden=feed.hidden||!$("skeleton").checked&&!$("cup").checked;
  $("frameTag").hidden=feed.hidden;
  $("frameTag").lastElementChild.textContent=cam?"摄像头 · 镜像":r?.type==="file"?"本地视频":r?"真人样片":"";
  result();
}
function progress(ms,duration,ended=false){
  value("time",clock(ended&&duration?duration:ms));
  const used=duration?Math.max(0,Math.min(1000,ended?1000:ms/duration*1000)):0;
  if(document.activeElement!==$("seek")||!cur?.scrubbing)$("seek").value=String(used);
  $("seek").style.setProperty("--used",used/10+"%");
}
function draw(){
  pen.clearRect(0,0,ink.width,ink.height);
  if(!reading)return;
  const p=$("skeleton").checked&&reading.valid?reading.points:[],w=ink.width,h=ink.height,scale=Math.max(.8,w/680);
  const seen=q=>q && (q.visibility??1)>.54 && q.x>=0 && q.x<=1 && q.y>=0 && q.y<=1;
  pen.save();pen.lineWidth=2.5*scale;pen.lineCap="round";pen.lineJoin="round";
  pen.shadowColor="#10231ba3";pen.shadowBlur=3*scale;pen.strokeStyle="#d0ef95";
  for(const [a,b] of links){if(!seen(p[a])||!seen(p[b]))continue;pen.beginPath();pen.moveTo(p[a].x*w,p[a].y*h);pen.lineTo(p[b].x*w,p[b].y*h);pen.stroke();}
  for(const i of [0,2,5,7,8,9,10,11,12,13,14,15,16,23,24,25,26,27,28]){
    const q=p[i];if(!seen(q))continue;pen.beginPath();pen.arc(q.x*w,q.y*h,(i<=10?2.6:4.2)*scale,0,2*Math.PI);
    pen.fillStyle=i===15||i===16?"#ffad82":"#ecf8b6";pen.fill();pen.strokeStyle="#364d37";pen.lineWidth=1.15*scale;pen.stroke();
  }
  if($("cup").checked){pen.strokeStyle="#ffa877";pen.lineWidth=2.3*scale;pen.setLineDash([6*scale,3*scale]);
    for(const b of overlay)pen.strokeRect(b.x*w,b.y*h,b.w*w,b.h*h);}
  pen.restore();
}
function light(){
  meter.drawImage(capture,0,0,32,24);const data=meter.getImageData(0,0,32,24).data;
  let sum=0,squares=0;for(let i=0;i<data.length;i+=4){const y=data[i]*.213+data[i+1]*.715+data[i+2]*.072;sum+=y;squares+=y*y;}
  const mean=sum/(32*24);return {bright:mean,contrast:Math.sqrt(Math.max(0,squares/(32*24)-mean*mean))};
}
function sampleCover(){const k=$("sample").value;$("poster").src=posters[k];value("coverName",labels[k]);}
function errorHint(e,type){
  if(e.name==="NotAllowedError"||e.name==="SecurityError")return "浏览器没有摄像头权限。可在地址栏允许摄像头，也可以直接播放样片。";
  if(e.name==="NotFoundError")return "没有找到摄像头。连接设备后可再试，也可以播放样片或导入视频。";
  if(e.name==="NotReadableError")return "暂时读不到摄像头，请关闭占用它的应用后重试。";
  if(e.name==="NotSupportedError"||video.error)return "浏览器无法解码这段视频，请换一个 MP4 或 WebM 文件。";
  if(type==="model")return "本地识别模型启动失败。请用近期版本的 Chrome 或 Edge 打开，并启用浏览器的图形加速。";
  return (e.message && /[\u3400-\u9fff]/.test(e.message))?e.message:"无法读取画面，请换一段视频或重新开启摄像头。";
}
