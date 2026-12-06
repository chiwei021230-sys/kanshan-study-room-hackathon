/* 嵌入模式参数：看山自习室在「问题检索 → 冰原地图」里用 iframe 打开本页
   ?embed=1  跳过落地页，直接进入冰原地图
   &q=train  使用自习室示例题「训练震荡」的数据（来源编号与右侧答案〔1〕〔2〕〔3〕〔4〕一致）
   &theme=day|night  跟随自习室的昼夜
   &table=桌名  已加入讨论桌时显示「发到讨论桌」
   &cited=1,2  本桌已引用过的来源编号                                       */
(function(){
  const p=new URLSearchParams(location.search);
  const ctx=p.get('context')||'';
  const live=/^[0-9a-f]{20}$/.test(ctx);
  const K=window.KB={embed:p.get('embed')==='1',q:live?'':(p.get('q')||''),context:live?ctx:'',live,
    theme:p.get('theme'),table:p.get('table')||'',
    cited:(p.get('cited')||'').split(',').filter(Boolean).map(Number)};
  if(!live&&K.q==='train'){window.KB_Q='怎么判断训练震荡是学习率还是特征尺度引起的？';window.KB_ENDS=['特征尺度','学习率']}
  if(K.embed){document.documentElement.classList.add('embed');if(K.theme==='day'||K.theme==='night')document.documentElement.dataset.theme=K.theme}
})();
