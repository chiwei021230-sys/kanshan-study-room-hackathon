"use strict";
/* 主线程和识别线程共用模型。资源随自习室提供，按需在本机解包。 */
async function createVision(config) {
  const lib = await import(config.library);
  const files = { wasmLoaderPath: config.loader, wasmBinaryPath: config.binary };
  const read = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
  const canvas = () => typeof OffscreenCanvas === "function"
    ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  const pose = await lib.PoseLandmarker.createFromOptions(files, {
    canvas: canvas(), baseOptions: {modelAssetBuffer: await read(config.pose), delegate: "CPU"},
    runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: .48,
    minPosePresenceConfidence: .48, minTrackingConfidence: .52
  });
  // 将手和嘴附近的画面单独放大送进同一个模型，避免小杯子在整幅图缩放时丢失。
  const cropCanvas=canvas();cropCanvas.width=cropCanvas.height=320;
  let cropContext,objects,cupFailure="",lastObjects=-Infinity,missedCrops=0,cups=[],lastStamp=-1,objectStamp=-1,anchor=null;
  function handCrop(points,width,height,mediaMs){
    const seen=p=>p&&(p.visibility??1)>.36&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
    if(![points[0],points[11],points[12]].every(seen))return null;
    const pixel=p=>({x:p.x*width,y:p.y*height});
    const l=pixel(points[11]),r=pixel(points[12]),m=pixel(points[0]);
    const shoulders=Math.hypot(l.x-r.x,l.y-r.y);
    if(shoulders<18)return null;
    if(seen(points[9])&&seen(points[10])){
      m.x=(points[9].x+points[10].x)*width/2;m.y=(points[9].y+points[10].y)*height/2;
    }
    const hands=[];
    for(const side of [0,1]){
      if(!seen(points[15+side]))continue;
      const h=pixel(seen(points[19+side])?points[19+side]:points[15+side]);
      const faceDistance=Math.hypot(h.x-m.x,h.y-m.y);
      const rank=anchor && mediaMs-anchor.t<850?faceDistance*.4+.6*Math.hypot(h.x-anchor.x*width,h.y-anchor.y*height):faceDistance;
      hands.push({...h,rank});
    }
    if(!hands.length)return null;
    const hand=hands.sort((a,b)=>a.rank-b.rank)[0];
    const side=Math.min(width,height,Math.max(Math.min(width,height)*.20,shoulders*1.24,
      1.50*Math.max(Math.abs(hand.x-m.x),Math.abs(hand.y-m.y))+shoulders*.35));
    const cx=hand.x*.60+m.x*.40,cy=hand.y*.60+m.y*.40;
    const angle=Math.max(-1.05,Math.min(1.05,-Math.PI/2-Math.atan2(m.y-hand.y,m.x-hand.x)));
    const nearFace=Math.hypot(hand.x-m.x,hand.y-m.y)<shoulders*1.05 && hand.y>=m.y && hand.y-m.y<shoulders*.52;
    return {x:Math.max(0,Math.min(width-side,cx-side/2)),y:Math.max(0,Math.min(height-side,cy-side/2)),side,
      angle:nearFace && missedCrops>=1 && Math.abs(angle)>.26?angle:0};
  }
  function detect(input,rect){
    objectStamp=Math.max(performance.now(),objectStamp+1);
    let source=input;
    if(rect){
      cropContext ||= cropCanvas.getContext("2d",{alpha:false});
      if(rect.angle){
        // 将倾斜到嘴边的瓶身转正再检测，结果的四个角会映射回原始摄像头坐标。
        cropContext.save();cropContext.fillStyle="#777";cropContext.fillRect(0,0,320,320);
        cropContext.translate(160,160);cropContext.rotate(rect.angle);
        cropContext.scale(320/rect.side,320/rect.side);
        cropContext.translate(-rect.x-rect.side/2,-rect.y-rect.side/2);cropContext.drawImage(input,0,0);cropContext.restore();
      }else cropContext.drawImage(input,rect.x,rect.y,rect.side,rect.side,0,0,320,320);
      source=cropCanvas;
    }
    return objects.detectForVideo(source,objectStamp).detections.map(d=>{
      const b=d.boundingBox,c=d.categories[0];
      const sx=rect?rect.side/320:1,sy=sx;
      if(rect?.angle){
        const cosine=Math.cos(rect.angle),sine=Math.sin(rect.angle);
        const corners=[];
        for(const x of [b.originX,b.originX+b.width])for(const y of [b.originY,b.originY+b.height]){
          const dx=(x-160)*sx,dy=(y-160)*sx;
          corners.push([rect.x+rect.side/2+cosine*dx+sine*dy,rect.y+rect.side/2-sine*dx+cosine*dy]);
        }
        const left=Math.max(0,Math.min(...corners.map(p=>p[0]))),right=Math.min(input.width,Math.max(...corners.map(p=>p[0])));
        const top=Math.max(0,Math.min(...corners.map(p=>p[1]))),bottom=Math.min(input.height,Math.max(...corners.map(p=>p[1])));
        return {x:left/input.width,y:top/input.height,w:(right-left)/input.width,h:(bottom-top)/input.height,
          score:c.score,name:c.categoryName==="bottle"?"瓶":"杯"};
      }
      return {x:((rect?.x??0)+b.originX*sx)/input.width, y:((rect?.y??0)+b.originY*sy)/input.height,
        w:b.width*sx/input.width,h:b.height*sy/input.height,score:c.score,name:c.categoryName==="bottle"?"瓶":"杯"};
    });
  }
  function overlap(a,b){
    const area=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
      Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
    return area/(a.w*a.h+b.w*b.h-area || 1);
  }
  return {
    async frame(input, mediaMs, objectURL) {
      // 模型的时间戳必须递增，动作计时独立使用视频原始时间。
      const stamp = Math.max(performance.now(), lastStamp + 1);
      lastStamp = stamp;
      const prediction = pose.detectForVideo(input, stamp);
      const points = (prediction.landmarks[0] || []).map(p => ({x:p.x, y:p.y, visibility:p.visibility}));
      let objectsFresh = false;
      if (objectURL && !objects && !cupFailure) {
        try {
          objects = await lib.ObjectDetector.createFromOptions(files, {
            canvas: canvas(), baseOptions: {modelAssetBuffer: await read(objectURL), delegate:"CPU"},
            runningMode:"VIDEO", categoryAllowlist:["cup","bottle","wine glass"],
            scoreThreshold:.28, maxResults:6
          });
        } catch (error) { cupFailure = String(error.message || error); }
      }
      if (objects && objectURL && (mediaMs < lastObjects || mediaMs-lastObjects >= 190)) {
        try {
          if(mediaMs<lastObjects){anchor=null;missedCrops=0;}
          const crop=handCrop(points,input.width,input.height,mediaMs);
          // 一轮只做一次物体推理；局部连续没有目标时才改看全图，避免低帧率设备错过拿起或放下。
          const focus=crop && missedCrops<3?crop:null,found=detect(input,focus);
          missedCrops=focus && !found.some(box=>box.score>=.38)?missedCrops+1:0;
          cups=[];
          for(const box of found.sort((a,b)=>b.score-a.score)){
            if(box.w<=0||box.h<=0)continue;
            if(cups.every(previous=>overlap(box,previous)<.44))cups.push(box);
          }
          if(cups[0]?.score>=.38){const b=cups[0];anchor={x:b.x+b.w/2,y:b.y+b.h/2,t:mediaMs};}
          objectsFresh = true;
          lastObjects = mediaMs;
        } catch (error) { cupFailure = String(error.message || error); objects.close(); objects=null; cups=[]; }
      } else if (!objectURL) { cups=[];anchor=null;lastObjects=-Infinity;missedCrops=0; }
      return {points,cups,objectsFresh,cupFailure};
    },
    close() { try { pose.close(); } finally { objects?.close(); } }
  };
}

function workerEntry() {
  let vision, cupURL;
  self.onmessage = async ({data}) => {
    const {id,type} = data;
    try {
      if (type === "init") {
        // 本地文件在不同线程有独立的来源标识，各线程从同一份内存资源生成自己的地址。
        const config=Object.fromEntries(Object.entries(data.blobs).map(([key,blob])=>[key,URL.createObjectURL(blob)]));
        vision=await createVision(config);postMessage({id});return;
      }
      if (type === "frame") {
        if(data.cupBlob && !cupURL)cupURL=URL.createObjectURL(data.cupBlob);
        try { const result = await vision.frame(data.image,data.t,data.cupOn?cupURL:null); postMessage({id,result}); }
        finally { data.image.close(); }
      }
    } catch (error) { postMessage({id,error:String(error.message || error)}); }
  };
}

const assetURLs = new Map();
const localBlobs = new Map();
const assetTypes = {
  library: "text/javascript", loader: "text/javascript", slowloader: "text/javascript",
  wasm: "application/wasm", slowwasm: "application/wasm",
  pose: "application/octet-stream", objects: "application/octet-stream",
  wave: "video/webm", turn: "video/webm", drink: "video/mp4"
};

// 本地文件也能通过普通脚本读取资源。只加载本次所选的样片、模型和指令集。
function readAssetPack(id) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const base = typeof window !== "undefined" && typeof window.KANSHAN_MOTION_ASSETS === "string"
      ? window.KANSHAN_MOTION_ASSETS
      : "assets/";
    script.src = base + id + ".js";
    script.onload = () => {
      const packed = script.dataset.packed;
      script.remove();
      if (packed) resolve(packed);
      else reject(Error("资源包内容为空"));
    };
    script.onerror = () => {
      script.remove();
      reject(Error("未能读取自习室的本地资源"));
    };
    document.head.append(script);
  });
}

function assetURL(id) {
  if (!Object.hasOwn(assetTypes, id)) return Promise.reject(Error("未知的识别资源"));
  if (!assetURLs.has(id)) {
    const promise = (async () => {
      const raw = atob(await readAssetPack(id)), bytes = new Uint8Array(raw.length);
      for (let i=0; i<raw.length; i++) bytes[i]=raw.charCodeAt(i);
      if (typeof DecompressionStream !== "function") throw Error("请用近期版本的 Chrome 或 Edge 打开这个文件");
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      const blob=new Blob([await new Response(stream).arrayBuffer()],{type:assetTypes[id]});
      const url=URL.createObjectURL(blob);localBlobs.set(url,blob);return url;
    })().catch(e=>{assetURLs.delete(id);throw e;});
    assetURLs.set(id,promise);
  }
  return assetURLs.get(id);
}

let configPromise;
function getConfig() {
  return configPromise ||= (async () => {
    const library = await assetURL("library"), lib = await import(library);
    const fast = await lib.FilesetResolver.isSimdSupported();
    const [loader,binary,pose] = await Promise.all([assetURL(fast?"loader":"slowloader"),
      assetURL(fast?"wasm":"slowwasm"),assetURL("pose")]);
    return {library,loader,binary,pose};
  })().catch(e=>{configPromise=null;throw e;});
}
async function launchVision() {
  const config = await getConfig();
  if (typeof Worker === "function" && typeof OffscreenCanvas === "function" && typeof createImageBitmap === "function") {
    const script = URL.createObjectURL(new Blob([createVision.toString(),"\n(",workerEntry.toString(),")();"],{type:"text/javascript"}));
    let w;
    try {
      w = new Worker(script);
      let next = 0, firstTimer, cupSent=false, stopped=null;
      const messages = new Map();
      function fail(error) {
        stopped = error;
        for (const job of messages.values()) job.reject(error);
        messages.clear();
      }
      w.onmessage = ({data}) => {
        const job=messages.get(data.id);
        if(!job)return;
        messages.delete(data.id);
        if(data.error) job.reject(Error(data.error)); else job.resolve(data.result);
      };
      w.onerror = err => {err.preventDefault();fail(Error(err.message || "识别线程意外中止"));};
      function send(type, fields, transfer=[]) {
        return new Promise((resolve,reject)=>{
          if (stopped) { reject(stopped); return; }
          const id=++next;messages.set(id,{resolve,reject});
          try { w.postMessage({id,type,...fields},transfer); } catch(e) {messages.delete(id);reject(e);}
        });
      }
      try {
        const blobs=Object.fromEntries(Object.entries(config).map(([key,url])=>[key,localBlobs.get(url)]));
        await Promise.race([send("init",{blobs}),new Promise((_,reject)=>{
          firstTimer=setTimeout(()=>reject(Error("识别线程启动超时")),16000);
        })]);
      } finally { clearTimeout(firstTimer); }
      return {
        async frame(canvas,t,cup) {
          const bitmap=await createImageBitmap(canvas);
          if (stopped) { bitmap.close(); throw stopped; }
          const cupBlob=cup && !cupSent?localBlobs.get(cup):null;
          if(cupBlob)cupSent=true;
          return send("frame",{image:bitmap,t,cupOn:!!cup,cupBlob},[bitmap]);
        },
        close(){fail(Error("已停止"));w.terminate();}
      };
    } catch(e) { w?.terminate(); }
    finally { URL.revokeObjectURL(script); }
  }
  return createVision(config);
}
