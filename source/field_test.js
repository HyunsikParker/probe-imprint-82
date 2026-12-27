"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const {survey}=require("./field.js"),reader=require("./reader.js"),optics=require("./bench.js"),cfg=require("./imprint.json");
function preflight(){
  assert.deepEqual(survey(null,{fault:"Paper slip"}),{state:"blocked",spots:[]});
  const fake={w:2,h:2,data:new Uint8Array(4)};
  assert.equal(survey(fake,{fwd:[1,0,0,0,1,0,0,0]}).state,"manual");
  assert.equal(survey(fake,{fwd:[0,0,1,0,0,1,0,0]}).state,"manual");
}
function runCase(seed,kind,stage,index){
  const random=optics.random32(seed+71621);
  const uni=(a,b)=>a+random()*(b-a);
  const rows=stage==="first"?cfg.layout:Array.from({length:12},(_,i)=>{
    const r=Math.floor(i/4),c=i%4;
    return ["S"+(i+1),21+(index%2?2:0)+12*c+uni(-.75,.75),36-9*r+uni(-.75,.75),2];
  });
  const scene=optics.make(cfg,seed,kind==="slip"?"slip":(index%2?"shift":"flat"),rows,"shifted");
  const {photo,map}=scene,{data,w,h}=photo, truth=[];
  const locate=()=>{
    for(let trial=0;trial<120;trial++) {
      const x=uni(14.5,67.5),y=uni(12.5,41.5);
      if(rows.concat(cfg.paper_marks).some(([,u,v])=>Math.hypot(x-u,y-v)<4.15))continue;
      if(truth.some(([u,v])=>Math.hypot(x-u,y-v)<3.5))continue;
      return [x,y];
    }
    throw Error("Cannot place test spot");
  };
  function stain(x,y,smear=false){
    const [x0,y0]=map(x,y),[x1,y1]=map(x+1,y),[x2,y2]=map(x,y+1);
    const dx=x1-x0,dy=y1-y0,ux=x2-x0,uy=y2-y0,det=dx*uy-dy*ux;
    const major=smear?1.94:uni(.205,.50),minor=smear?.27:major*uni(.77,1.14);
    const opacity=uni(.76,.96), angle=uni(-1.25,1.25),a=Math.cos(angle),b=Math.sin(angle);
    for(let v=Math.floor(y0)-38;v<y0+38;v++)for(let u=Math.floor(x0)-38;u<x0+38;u++) {
      const px=u+.5-x0,py=v+.5-y0;
      const xx=(px*uy-py*ux)/det, yy=(py*dx-px*dy)/det;
      const rad=Math.hypot((xx*a+yy*b)/major,(yy*a-xx*b)/minor);
      const alpha=opacity*Math.max(0,Math.min(1,.5+minor*12*(1-rad)));
      if(v>=0&&v<h&&u>=0&&u<w&&alpha>0)data[v*w+u]=Math.round((1-alpha)*data[v*w+u]+alpha*27);
    }
  }
  if(kind==="smear")stain(...locate(),true);
  const dots={clean:0,one:1,two:2,smear:0,slip:1,shadow:0}[kind];
  for(let q=0;q<dots;q++){
    const xy=locate();truth.push(xy);stain(...xy);
  }
  // A gradual cast shadow, plus mild sensor noise across the image.
  const strength=kind==="shadow"?.29:uni(.06,.15);
  for(let v=0;v<h;v++) {
    const f=1-strength*Math.sin(v*.012)**2;
    for(let u=0;u<w;u++) {
      const k=v*w+u;
      data[k]=Math.max(0,Math.min(255,Math.round(data[k]*f+uni(-6,6))));
    }
  }
  const group=reader.read(cfg,photo,scene.clicks,rows,.4,.2);
  const initial=JSON.stringify(group);
  const out=survey(photo,group);
  const original=initial===JSON.stringify(group);
  const wanted={clean:"none",one:"inspect",two:"inspect",smear:"manual",slip:"blocked",shadow:"none"}[kind];
  const check=kind==="one"||kind==="two";
  const distances=check?truth.map(([x,y])=>Math.min(999,...out.spots.map(p=>Math.hypot(p.x-x,p.y-y)))):[];
  const match=out.state===wanted&&out.spots.length===(check?truth.length:0);
  return {seed,kind,stage,wanted,actual:out.state,original,match,spots:out.spots.length,distances};
}
function trial(stage,seed,n){
  const random=optics.random32(seed),runs=[];
  for(let i=0;i<n;i++)for(const kind of ["clean","shadow","one","two","slip","smear"])
    runs.push(runCase(1+Math.floor(random()*2147483600),kind,stage,i));
  return runs;
}
function measure(runs){
  const errors=runs.flatMap(x=>x.distances).sort((a,b)=>a-b);
  const count=(state)=>runs.filter(x=>x.match&&x.wanted===state).length;
  return {cases:runs.length,unchanged:runs.filter(q=>q.original).length,
          matched:runs.filter(q=>q.match).length,clear:count("none"),blocked:count("blocked"),
          flagged:count("inspect"),manual:count("manual"),spots:errors.length,
          p95:errors[Math.ceil(.95*errors.length)-1],worst:errors[errors.length-1]};
}
preflight();
if(process.argv[2]!=="preflight"){
  const first=trial("first",163187029,4), a=measure(first);
  const proceed=a.unchanged===24&&a.matched===24&&a.worst<=.16;
  const last=proceed?trial("second",901780123,28):[];
  const runs=first.concat(last);
  const metrics=measure(runs);
  console.log("prefix",a,"combined",metrics);
  fs.writeFileSync(process.argv[2],JSON.stringify({terminal:true,metrics,proceed,runs},null,2),{flag:"wx"});
}
