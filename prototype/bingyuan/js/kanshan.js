/* 刘看山：直接使用看山自习室里已经画好的看山素材，不再用代码绘制（代码画的长得不像）
   wave = 背包挥手（探险时的默认形象）；think / read / sit 用在讲解、阅读等场景 */
const KS_IMG={wave:'img/ks-wave.png',sit:'img/ks-sit.png',think:'img/ks-think.png',read:'img/ks-read.png'};
const fox=(size,pose)=>`<img class="ks-img" src="${KS_IMG[typeof pose==='string'?pose:'wave']}" style="height:${size}px" alt="" draggable="false">`;
/* 地图上的小看山（SVG 内）：100×100 的盒子，底部对齐脚 */
function foxInner(){return `<image href="${KS_IMG.wave}" x="4" y="-8" width="92" height="108" preserveAspectRatio="xMidYMax meet"/>`}
