"use strict";
function release(){
  const r=cur;cur=null;clearTimeout(timer);
  if(r){r.abort.abort();r.stream?.getTracks().forEach(track=>track.stop());r.engine?.close();}
  video.pause();video.srcObject=null;video.removeAttribute("src");video.load();
  if(r?.fileURL)URL.revokeObjectURL(r.fileURL);
  framePainted=false;reading=null;overlay=[];feed.width=ink.width=capture.width=1;
  session.clearCalibration();busy("");value("rate","—");progress(0,0);controls();
}
function stopRecognition(){release();tell("");sampleCover();}
function until(r,event,action,timeout=12000){
  return new Promise((resolve,reject)=>{
    if(r.abort.signal.aborted){reject(Error("已停止"));return;}
    const clean=()=>{clearTimeout(limit);video.removeEventListener(event,done);video.removeEventListener("error",bad);r.abort.signal.removeEventListener("abort",cancel);};
    const done=()=>{clean();resolve();},bad=()=>{clean();reject(Error("浏览器无法读取这个视频文件"));},cancel=()=>{clean();reject(Error("已停止"));};
    const limit=setTimeout(()=>{clean();reject(Error("读取视频超时，请换一个本地视频再试"));},timeout);
    video.addEventListener(event,done,{once:true});video.addEventListener("error",bad,{once:true});r.abort.signal.addEventListener("abort",cancel,{once:true});
    try {action?.();} catch(e){clean();reject(e);}
  });
}
async function start(type,arg){
  release();tell("");
  if(type==="sample"&&arg==="drink")$("cup").checked=true;
  session=new MotionSession();session.setCup($("cup").checked);historyKey="";
  const r={type,name:type==="file"?arg.name:type==="sample"?labels[arg]:"摄像头",arg,abort:new AbortController(),
    loading:true,playing:false,ended:false,nextTime:0,duration:0,revision:0,cupRevision:0,frameBusy:false,needsFrame:true,
    fpsTimes:[],clockStart:0,position:0,lastCameraTime:-1,engine:null,stream:null};
  cur=r;busy(type==="camera"?"等待摄像头权限…":"读取视频…");controls();
  let problem="source";
  try{
    if(type==="camera"){
      if(!window.isSecureContext)throw Error("开启摄像头需要使用 HTTPS 或 localhost。你也可以直接播放样片。");
      if(!navigator.mediaDevices?.getUserMedia)throw Error("当前浏览器无法使用摄像头，请用近期版本的 Chrome 或 Edge 打开");
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:960},height:{ideal:540}}});
      if(cur!==r){stream.getTracks().forEach(track=>track.stop());return;}
      r.stream=stream;video.srcObject=stream;
      for(const track of stream.getVideoTracks())track.addEventListener("ended",()=>{if(cur===r){stopRecognition();tell("摄像头已断开，重新连接后可以再次开启。");}},{once:true,signal:r.abort.signal});
      await video.play();
      if(video.readyState<2)await until(r,"loadeddata");
    }else{
      const url=type==="file"?(r.fileURL=URL.createObjectURL(arg)):await assetURL(arg);
      if(cur!==r)return;
      await until(r,"loadeddata",()=>{video.src=url;video.load();});
      if(cur!==r)return;
      // 部分手机录屏没有标记时长，让浏览器从末尾读出时长后返回开头。
      if(!Number.isFinite(video.duration)){
        await until(r,"seeked",()=>{video.currentTime=1e7;});
        if(cur!==r)return;
        r.duration=(Number.isFinite(video.duration)?video.duration:video.currentTime)*1000;
        await until(r,"seeked",()=>{video.currentTime=0;});
      }else r.duration=video.duration*1000;
      if(r.duration<=0||!Number.isFinite(r.duration))throw Error("这段视频没有可读取的时长");
    }
    if(cur!==r)return;
    problem="model";busy("正在载入本地识别模型…");
    const engine=await launchVision();
    if(cur!==r){engine.close();return;}
    r.engine=engine;r.loading=false;r.playing=true;r.clockStart=performance.now();
    busy("");controls();schedule(r,0);
  }catch(e){
    if(cur!==r)return;
    const message=errorHint(e,problem);console.warn("识别启动提示",e);release();tell(message);
  }
}
function schedule(r,delay){if(cur===r&&!r.loading&&!r.frameBusy){clearTimeout(timer);timer=setTimeout(()=>tick(r),Math.max(0,delay));}}
async function tick(r){
  if(cur!==r||r.frameBusy||(!r.playing&&!r.needsFrame))return;
  r.frameBusy=true;r.needsFrame=false;
  const revision=r.revision,begin=performance.now(),isCamera=r.type==="camera";
  let nextDelay=110;
  try{
    const t=isCamera?begin-r.clockStart:Math.min(r.nextTime,Math.max(0,r.duration-35));
    if(!isCamera&&Math.abs(video.currentTime-t/1000)>.002)await until(r,"seeked",()=>{video.currentTime=t/1000;});
    if(cur!==r||revision!==r.revision)return;
    if(isCamera && (video.readyState<2||video.currentTime===r.lastCameraTime))return;
    r.lastCameraTime=video.currentTime;
    const ratio=video.videoWidth/video.videoHeight;if(!Number.isFinite(ratio)||ratio<=0)return;
    const factor=Math.min(1,800/Math.max(video.videoWidth,video.videoHeight));
    const w=Math.max(2,Math.round(video.videoWidth*factor)),h=Math.max(2,Math.round(video.videoHeight*factor));
    if(capture.width!==w||capture.height!==h){capture.width=w;capture.height=h;}
    captureCtx.drawImage(video,0,0,w,h);const lighting=light();
    const wantCup=$("cup").checked, cupRevision=r.cupRevision,objectURL=wantCup?await assetURL("objects"):null;
    if(cur!==r||revision!==r.revision)return;
    const output=await r.engine.frame(capture,t,objectURL);
    if(cur!==r||revision!==r.revision)return;
    const currentCup=wantCup && $("cup").checked && cupRevision===r.cupRevision;
    if(output.cupFailure && currentCup){$("cup").checked=false;session.setCup(false);tell("杯瓶模型暂时不可用，人体识别会继续运行。");}
    if(feed.width!==w||feed.height!==h){feed.width=ink.width=w;feed.height=ink.height=h;}
    ctx.drawImage(capture,0,0);overlay=currentCup?output.cups:[];
    reading=session.step({t,points:output.points,aspect:ratio,...lighting,cups:overlay,objectsFresh:currentCup&&output.objectsFresh});
    draw();r.position=t;
    const now=performance.now();r.fpsTimes=r.fpsTimes.filter(x=>now-x<2500);r.fpsTimes.push(now);
    if(r.fpsTimes.length>1){r.fps=(r.fpsTimes.length-1)*1000/(now-r.fpsTimes[0]);value("rate",r.fps.toFixed(1));}
    if(!framePainted){framePainted=true;controls();}
    if(!isCamera){
      if(t>=r.duration-36){r.ended=true;r.playing=false;session.cancelCalibration();controls();}
      else r.nextTime=Math.min(t+145,Math.max(0,r.duration-35));
    }
    progress(t,r.duration,r.ended);result();
    nextDelay=Math.max(0,(isCamera?125:145)-(performance.now()-begin));
  }catch(e){
    if(cur===r&&revision===r.revision){console.warn("画面识别提示",e);const message=errorHint(e,"model");release();tell(message);}
  }finally{
    r.frameBusy=false;
    if(cur===r && (r.playing||r.needsFrame))schedule(r,revision===r.revision?nextDelay:0);
  }
}
function togglePlay(){
  const r=cur;
  if(!r){start("sample",$("sample").value);return;}
  if(r.type==="camera"||r.loading)return;
  if(r.ended){start(r.type,r.arg);return;}
  r.playing=!r.playing;
  if(r.playing)schedule(r,0);
  else{r.revision++;r.needsFrame=!framePainted;r.fpsTimes=[];value("rate","—");session.cancelCalibration();}
  controls();
}
$("camera").onclick=()=>cur?.type==="camera"?stopRecognition():start("camera");
$("import").onclick=()=>$("file").click();
$("file").onchange=e=>{const f=e.target.files[0];e.target.value="";if(f)start("file",f);};
$("sample").onchange=()=>{sampleCover();start("sample",$("sample").value);};
$("heroPlay").onclick=()=>start("sample",$("sample").value);
$("play").onclick=togglePlay;$("stop").onclick=stopRecognition;
$("seek").oninput=()=>{if(cur){cur.scrubbing=true;$("seek").style.setProperty("--used",$("seek").value/10+"%");value("time",clock(cur.duration*Number($("seek").value)/1000));}};
$("seek").onchange=()=>{
  const r=cur;if(!r||!r.duration)return;
  r.scrubbing=false;r.revision++;r.nextTime=r.duration*Number($("seek").value)/1000;r.needsFrame=true;r.ended=false;
  session.resetTiming();session.clearHistory();r.fpsTimes=[];reading=null;overlay=[];listHistory();schedule(r,0);controls();
};
function refreshOverlay(){ink.hidden=!framePainted||!$("skeleton").checked&&!$("cup").checked;draw();}
$("skeleton").onchange=refreshOverlay;
$("cup").onchange=()=>{
  if(cur)cur.cupRevision++;
  session.setCup($("cup").checked);overlay=[];
  if(reading){reading.cup=$("cup").checked?"寻找杯瓶":"未开启";reading.drink=null;}
  refreshOverlay();result();
};
$("clear").onclick=()=>{session.clearHistory();result();};
for(const [id,kind] of [["calScreen","screen"],["calPaper","paper"]]){
  $(id).onclick=()=>{if(session.pending?.kind===kind)session.cancelCalibration();else session.calibrate(kind);if(reading)reading.calibration=0;calibrations();};
}
$("resetCal").onclick=()=>{session.clearCalibration();if(reading){reading.area="待校准";reading.posture="等待新画面";reading.action="等待新画面";reading.notice="可重新记录两种学习姿势";}result();};
function dialog(credits){
  value("dialogTitle",credits?"模型与样片来源":"使用说明");$("guide").hidden=credits;$("creditBody").hidden=!credits;$("dialog").showModal();
}
$("help").onclick=()=>dialog(false);$("credits").onclick=()=>dialog(true);$("closeDialog").onclick=()=>$("dialog").close();
$("dialog").onclick=e=>{if(e.target===$("dialog")){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$("dialog").close();}};
document.addEventListener("kanshan-motion-stop", release);
window.addEventListener("pagehide", release);
if(location.hash==="#drink"){$("sample").value="drink";sampleCover();}
controls();
