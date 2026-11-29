/* 与三维设备共用工序进度；投影上的颜色始终同时配有形状和文字。 */
(() => {
  "use strict";

  const phases = [
    [
      ["显示模型", "候选蛋白的折叠构型", s => "设计台转出" + modelName(s) + "的示意构型。两种预设候选对应不同的信号和背景表现。"],
      ["比较信号", "对照目标信号与背景", s => s.model === "clean" ? "低背景型的背景较弱，目标信号较温和。订单颜色指定观察通道，纯度另行记录。" : "高亮型在模型中产生较强荧光，也有较高背景。订单颜色指定观察通道，纯度另行记录。"],
      ["签发工单", "设计选择随工单传递", s => "将" + colorName(s) + "通道和" + modelName(s) + "写入工单，沿线移动的蓝白亮点表示工单发往反应器。"]
    ],
    [
      ["进料", "在观察窗里找到细胞", "液体进入反应罐，乳白色椭圆代表悬浮在液体中的生产细胞。"],
      ["搅拌", "跟随叶轮观察循环", "叶轮带动液体循环，乳白色细胞沿流线移动，分散到罐体各处。"],
      ["积累", "细胞内合成目标蛋白", s => "细胞中逐渐出现" + colorName(s) + "圆点，表示本批目标蛋白正在积累。点的数量仅用于展示变化。"],
      ["转出", "混合物进入下游", "沿线移动的亮点追踪本批物料。目标蛋白和其他组分一起进入分离工位，下一站会标出两者的去向。"]
    ],
    [
      ["进样", "追踪两类组分进入柱体", s => colorName(s) + "圆点代表目标蛋白，灰紫色方粒代表杂质。两类组分随同一份样品进入分离装置。"],
      ["分带", "观察色带之间的距离", "两类组分在柱内迁移速度不同。起初混在一起的圆点和方粒逐渐形成分开的带。"],
      ["分流", "沿两条支路看收集结果", s => (s.separator === "fine" ? "精细分离后，进入目标杯的灰紫方粒更少。" : "快速分离后，部分灰紫方粒仍随目标组分进入目标杯。") + "另一只杯子收集分出的杂质。"],
      ["送检", "将目标杯中的样品送检", "只有目标收集杯里的样品进入质检。灰紫方粒提示仍有杂质，实际判读请看下一站提供的模拟检验记录。"]
    ],
    [
      ["参比", "先记录空白参比", "样品入位前，白色光路显示参比读数，用于观察仪器与背景的贡献。"],
      ["入位", "让样品对准检测光路", s => "带" + colorName(s) + "标记的样品移入测量位置。检测器在激发光路的侧方接收荧光。"],
      ["检测", "区分照入和发出的光", s => "紫色光束照向样品，样品发出的" + colorName(s) + "荧光沿另一方向进入检测器。仪表对照样品信号与背景。"],
      ["记录", "将通道与纯度分别记录", s => s.phase === "measured" && Number.isFinite(s.purity)
        ? "本批已记录" + colorName(s) + "通道。独立的模拟纯度为 " + s.purity + "%，订单要求至少 90%，请据此决定放行或退回。"
        : "荧光用于确认样品的观察通道。纯度采用另附的模拟检验数据，与订单标准一同用于人工判读。"]
    ],
    [
      ["空瓶就位", "让空瓶停在灌装头下方", "输送带将空瓶送到灌装位置。前一道质检决定本批能否进入包装。"],
      ["分装", "观察样品进入瓶内", s => "灌装头落下，瓶内出现" + colorName(s) + "样品。颜色沿用本批订单的追踪标记。"],
      ["封盖贴签", "交付样品与批次记录", "封盖和瓶签把样品与订单关联起来，交付记录保留候选模型、分离过程和历次检验结果。"]
    ]
  ];

  const colorName = s => s.variant === "amber" ? "琥珀色" : "青色";
  const modelName = s => s.model === "clean" ? "低背景型" : "高亮型";
  const graphics = {
    target: ["目标蛋白", "本批颜色"],
    cell: ["生产细胞", "乳白椭圆"],
    impurity: ["杂质", "灰紫方粒"],
    excite: ["激发光", "紫色入射线"],
    emission: ["样品荧光", "订单色出射线"],
    ref: ["参比光路", "白线"],
    pointer: ["当前观察部件", "白色引线与圆环"],
    order: ["设计工单", "沿线蓝白亮点"],
    transfer: ["批次转运", "沿线订单色亮点"]
  };
  const keysByStation = [["target","order"],["cell","target","transfer"],["target","impurity","transfer"],["ref","excite","emission"],["target","transfer"]];
  const detailNames = ["", "反应罐剖面", "分离柱与收集杯", "检测光路与信号"];

  function legendItems(station, variant, withPointer) {
    const keys = withPointer ? [...keysByStation[station], "pointer"] : keysByStation[station];
    return keys.map(key => {
      const [name, style] = graphics[key];
      const li = document.createElement("li"), symbol = document.createElement("i");
      symbol.className = "pg-mark pg-mark-" + key; symbol.setAttribute("aria-hidden", "true");
      const mark = key === "target" ? colorName({variant})+"圆点" : key === "emission" ? colorName({variant})+"出射线" : style;
      li.append(symbol, document.createTextNode(mark + " · " + name));
      return li;
    });
  }

  // 放大视图只画动作原理。粒子位置由进度决定，暂停、倒拖都能准确还原。
  function diagram(canvas, station, p, variant, model, separator) {
    const c = canvas.getContext("2d");
    if (!c) return;
    const width = 208, height = 76;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pixels = Math.max(1, Math.round(canvas.clientWidth * dpr));
    if (canvas.width !== pixels) {
      canvas.width = pixels;
      canvas.height = Math.max(1,Math.round(height * pixels / width));
    }
    c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    c.clearRect(0,0,width,height);
    const target = variant === "amber" ? "#ffbe70" : "#5bd9cf";
    const grey = "#b3a2bc", cell = "#e5eeeb", frame = "#728e99", line = "#9fbbc3";
    const q = (start,end) => Math.max(0,Math.min(1,(p-start)/(end-start)));
    function poly(points,color,weight=1.5) {
      c.beginPath(); points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
      c.lineWidth = weight; c.lineCap = "round"; c.lineJoin="round"; c.strokeStyle = color; c.stroke();
    }
    function rect(x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
    function dot(x,y,r,color) { c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); }
    function label(x,y,content,color=line) {
      const fontSize = Math.max(7,Math.min(12,16*width/Math.max(width,canvas.clientWidth)));
      c.font=fontSize+'px "Microsoft YaHei",system-ui,sans-serif'; c.fillStyle=color; c.fillText(content,x,y);
    }

    if (station === 1) {
      // 同一批细胞在搅拌阶段改变位置。蛋白积累发生在细胞示意区域内。
      c.save(); c.beginPath(); c.roundRect(14,8,127,62,10); c.clip();
      rect(14,8,127,62,"#142e39");
      const fillTop = 55-35*q(0,.24)+18*q(.80,1);
      rect(14,fillTop,127,71-fillTop,"#224958");
      poly([[14,fillTop],[141,fillTop]], "#7498a0");
      const angle = q(.25,.78)*Math.PI*3;
      for (let i=0;i<8;i++) {
        const rad = 16+(i%4)*8, a=i*2.39 + angle;
        const x=77 + Math.cos(a)*rad, y=fillTop+7 + (Math.sin(a)*.42+.46)*(55-fillTop);
        c.save(); c.translate(x,y); c.rotate(a*.6); c.beginPath(); c.ellipse(0,0,6,3.6,0,0,Math.PI*2);
        c.fillStyle=cell; c.fill();
        if ((i+.5)/8 <= q(.50,.73)) dot(0,0,2.2,target);
        c.restore();
      }
      const sweep=Math.cos(q(.25,.75)*Math.PI*8);
      poly([[77,7],[77,32]],frame,2);
      poly([[77-12*sweep,29],[77,32],[77+12*sweep,35]],line,2.5);
      c.restore();
      c.strokeStyle=frame; c.lineWidth=1.5; c.beginPath(); c.roundRect(14,8,127,62,10);c.stroke();
      poly([[141,49],[163,49],[175,38],[199,38]],frame,2);
      if (p>=.75) {
        const travel=q(.76,.98); dot(145 + travel*49,49-Math.min(11,Math.max(0,(travel-.38)*38)),3,target);
      }
      label(151,64,"出料");
    } else if (station === 2) {
      const sep=q(.25,.50), split=q(.50,.75), slide=q(0,.25);
      c.fillStyle="#1d3441"; c.fillRect(15,19,107,35);
      c.strokeStyle=frame;c.lineWidth=1.5;c.strokeRect(15,19,107,35);
      poly([[122,33],[132,33],[148,15],[171,15]],frame,1.5);
      poly([[122,43],[133,43],[148,60],[171,60]],frame,1.5);
      for(const [y,col] of [[15,target],[59,grey]]) {
        poly([[171,y-9],[171,y+9],[197,y+9],[197,y-9]],col);
      }
      const pathY = (x, upper) => {
        const from = upper ? 33 : 43, to = upper ? 15 : 60;
        return from + (to-from)*Math.max(0,Math.min(1,(x-132)/16));
      };
      for (let i=0;i<8;i++) {
        const offset=(i%4)*4.4, row=(i%2)*2.8;
        const startX=22+slide*50+sep*32-offset;
        const x=startX+(180+(i%4)*3.8-startX)*split;
        const orderY=split>0 ? pathY(x,true) : 37-4*sep;
        dot(x,orderY+row-1.5,2.3,target);
        const residual=i<(separator==="fine"?1:3);
        const lagX=startX-13*sep+(186+(i%4)*1.8-(startX-13*sep))*split;
        const wasteY = split>0 ? pathY(lagX,residual) : 37+(residual?-4:6)*sep;
        rect(lagX-1.6,wasteY+row,3.3,3.3,grey);
      }
      label(17,72,"分离柱");label(174,39,"A 杯",target);label(146,72,"B 杯",grey);
    } else if (station === 3) {
      // 参比、激发和接收光以位置和颜色共同编码。
      const centerX=73, centerY=45;
      poly([[14,45],[68,45]],p<.25?"#edf4f3":p>=.50?"#c398ff":frame,p<.25||p>=.50?3:1);
      rect(8,39,12,12,"#728797");
      const vialX=94-21*q(.25,.48);
      c.strokeStyle=cell;c.lineWidth=1.5;c.strokeRect(vialX-6,centerY-6,12,12);
      if(p>=.25)dot(vialX,centerY,3.2,target);
      poly([[centerX,39],[centerX,15],[94,15]],p>=.50?target:frame,p>=.50?3:1);
      rect(94,10,10,10,"#99abb1");
      if (p>=.50 && p<.75) {
        const streak=(p-.5)*20%1;
        dot(21+44*streak,45,1.9,"#eadbff");
        dot(centerX,37-20*streak,1.65,target);
      }
      label(8,70,p<.25?"空白参比":"光源");label(108,18,"检测器");
      const baseline=59, gain=model==="clean"?16:29, bg=model==="clean"?2:6, scan=q(.50,.77);
      poly([[135,28],[135,baseline],[199,baseline]],frame,1);
      if(p>=.50){
        const curve=[], base=[];
        for(let i=0;i<=Math.floor(scan*60);i++) {
          const x=137+i, signal=gain*Math.exp(-Math.pow((i-32)/10,2));
          base.push([x,baseline-bg]);
          curve.push([x,baseline-bg-signal]);
        }
        poly(base,grey,1.5); poly(curve,target,2);
      }
      label(140,73,"相对信号");
    }
  }

  window.createProcessGuide = function createProcessGuide(host, onSeek) {
    const root = document.createElement("section");
    root.className="pg-guide";root.setAttribute("aria-label","设备工序解说");
    root.innerHTML = '<div class="pg-trail"><ol aria-label="本工位动作顺序"></ol></div>' +
      '<div class="pg-reading"><div class="pg-caption" aria-live="polite" aria-atomic="true"><div class="pg-capline"><span class="pg-mode"></span><h3></h3></div><p></p></div>' +
      '<button class="pg-detail" type="button" aria-haspopup="dialog"><canvas aria-hidden="true"></canvas><span class="pg-detail-foot"><b></b><span>放大观察 ↗</span></span></button></div>' +
      '<ul class="pg-keys" aria-label="当前画面图例"></ul>';
    host.replaceChildren(root);
    const trail=root.querySelector("ol"), heading=root.querySelector("h3"), summary=root.querySelector("p");
    const mode=root.querySelector(".pg-mode"), figure=root.querySelector(".pg-detail"), canvas=root.querySelector("canvas");
    const caption=root.querySelector(".pg-detail-foot b"), keyList=root.querySelector(".pg-keys");
    let lastStation=-1, lastCaption="", lastLegend="", lastDrawing="";
    let latest = null;
    const fillText = (el, value) => { if(el.textContent !== value) el.textContent = value; };
    const lens = document.createElement("dialog");
    lens.className = "pg-lens";
    lens.setAttribute("aria-labelledby", "pg-lens-title");
    lens.innerHTML = '<div class="pg-lens-top"><div><span>工序独立回看</span><h2 id="pg-lens-title"></h2></div><button class="pg-close" type="button" autofocus aria-label="关闭放大观察">关闭 ×</button></div>' +
      '<div class="pg-lens-plot"><canvas aria-hidden="true"></canvas></div><ol class="pg-lens-trail" aria-label="选择查看的阶段"></ol>' +
      '<div class="pg-lens-reading" aria-live="polite"><h3></h3><p></p></div><ul class="pg-keys" aria-label="放大图例"></ul>' +
      '<div class="pg-lens-controls"><button type="button" class="pg-lens-play">播放</button>' +
      '<label>回看进度<input type="range" min="0" max="100" value="0"></label></div>';
    root.append(lens);
    const plot = lens.querySelector("canvas"), slider = lens.querySelector("input");
    const lensTrail = lens.querySelector("ol"), playback = lens.querySelector(".pg-lens-play");
    let snapshot = null, cursor = 0, playing = false, animation = 0;
    function stopLens() {
      cancelAnimationFrame(animation); playing=false; playback.textContent="播放";
    }
    function drawLens() {
      if (!lens.open || !snapshot) return;
      const s=snapshot, steps=phases[s.station], idx=Math.min(steps.length-1,Math.floor(cursor*steps.length));
      const [,title,explain]=steps[idx];
      for (let i=0; i<lensTrail.children.length; i++) {
        const button=lensTrail.children[i].firstChild;
        if(i===idx)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");
      }
      fillText(lens.querySelector("h3"), title);
      fillText(lens.querySelector(".pg-lens-reading p"), typeof explain==="function"?explain(s):explain);
      slider.value=String(Math.round(cursor*100));
      slider.setAttribute("aria-valuetext",steps[idx][0]+"，"+slider.value+"%");
      diagram(plot,s.station,cursor,s.variant,s.model,s.separator);
    }
    figure.addEventListener("click", () => {
      if (!latest || !detailNames[latest.station]) return;
      snapshot={...latest, phase:"preview"};
      cursor=Math.min(1,Math.max(0,Number(latest.progress)||0));
      const steps=phases[snapshot.station];
      lens.dataset.variant=snapshot.variant;
      lens.querySelector("h2").textContent=detailNames[snapshot.station];
      lens.querySelector(".pg-keys").replaceChildren(...legendItems(snapshot.station,snapshot.variant,false));
      lensTrail.replaceChildren(...steps.map(([stage],i)=>{
        const li=document.createElement("li"), button=document.createElement("button");
        button.type="button";button.textContent=stage;
        button.addEventListener("click",()=>{stopLens();cursor=(i+.5)/steps.length;drawLens();});
        li.append(button);return li;
      }));
      lens.showModal();
      drawLens();
    });
    playback.addEventListener("click",()=>{
      if(playing){stopLens();return;}
      if(cursor>=1)cursor=0;
      playing=true;playback.textContent="暂停";
      const length=12000, start=performance.now()-cursor*length;
      function advance(now){
        cursor=Math.max(0,Math.min(1,(now-start)/length));
        drawLens();
        if(cursor<1 && playing)animation=requestAnimationFrame(advance);else stopLens();
      }
      animation=requestAnimationFrame(advance);
    });
    slider.addEventListener("input",()=>{stopLens();cursor=Number(slider.value)/100;drawLens();});
    lens.querySelector(".pg-close").addEventListener("click",()=>lens.close());
    lens.addEventListener("close",()=>{
      stopLens();snapshot=null;
      const restore=figure.hidden?document.getElementById("stationTitle"):figure;
      restore?.focus({preventScroll:true});
    });
    const resizeDiagram = new ResizeObserver(entries=>{
      if(lens.open && entries.some(e=>e.target===plot && e.contentRect.width>0))drawLens();
      if(entries.some(e=>e.target===canvas && e.contentRect.width>0) && latest && !figure.hidden){
        diagram(canvas,latest.station,latest.progress,latest.variant,latest.model,latest.separator);
      }
    });
    resizeDiagram.observe(canvas);
    resizeDiagram.observe(plot);
    function update(s) {
      if (!Number.isInteger(s.station) || !phases[s.station]) return;
      latest=s;
      const station=s.station, steps=phases[station];
      const p=Math.min(1, Math.max(0, Number(s.progress) || 0));
      const idx=Math.min(steps.length-1,Math.floor(p*steps.length));
      const meta = [idx,station,s.phase,s.paused,s.running,s.variant,s.model,s.separator,s.purity,s.seekable].join("/");
      if (meta !== lastCaption) {
        if(lastStation !== station) {
          trail.replaceChildren(...steps.map(([name], i) => {
            const li=document.createElement("li");
            const element=document.createElement(onSeek?"button":"span");
            element.textContent=name;
            if(onSeek) {
              element.type="button"; element.setAttribute("aria-label","查看"+name+"阶段");
              element.addEventListener("click",()=>onSeek((i+.5)/steps.length));
            }
            li.append(element);
            return li;
          }));
          figure.hidden=!(station>=1 && station<=3);
          if(!figure.hidden){
            caption.textContent=detailNames[station];
            figure.setAttribute("aria-label","放大观察"+detailNames[station]);
          }
          lastStation=station;
        }
        [...trail.children].forEach((li,i)=>{
          li.dataset.state=i===idx?"now":i<idx?"past":"next";
          const el=li.firstElementChild;
          if(i===idx)el.setAttribute("aria-current","step");else el.removeAttribute("aria-current");
          if(onSeek)el.disabled=!s.seekable;
        });
        fillText(mode,s.paused?"已暂停":s.phase==="measured"?"检测完成":s.phase==="done"?"已完成":s.running?"设备运行":s.phase==="preview"?"工序预览":"观察要点");
        const [,title,explain]=steps[idx];
        fillText(heading,title);fillText(summary,typeof explain === "function" ? explain(s) : explain);
        lastCaption=meta;
      }
      const legendKey=station+"/"+s.variant;
      if(legendKey!==lastLegend) {
        root.dataset.variant=s.variant==="amber"?"amber":"cyan";
        keyList.replaceChildren(...legendItems(station,s.variant,true));
        lastLegend=legendKey;
      }
      if(!figure.hidden) {
        // 限制到约每段 50 次变化，避免重复绘制静止或暂停的放大窗。
        const frameKey=[station,Math.round(p*200),s.variant,s.model,s.separator].join("/");
        if(frameKey!==lastDrawing) {
          diagram(canvas,station,p,s.variant,s.model,s.separator);
          lastDrawing=frameKey;
        }
      }
    }
    return {update};
  };
})();
