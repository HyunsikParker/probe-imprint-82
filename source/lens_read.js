"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const lib=require("./reader.js");
const fixture=require("./bench.js");
const cfg=require("./imprint.json");
function smoke(){
  assert.deepEqual(lib.verifyLayout(cfg,cfg.layout),cfg.layout);
  const rect=[[0,0],[3,0],[3,2],[0,2]];
  const p=lib.project(lib.matrix(rect,rect),[2,1]);
  assert(Math.hypot(p[0]-2,p[1]-1)<1e-8);
  for(const s of ["bad","id,x_mm,y_mm,pad_diameter_mm\n=boom,32,23,1","id,x_mm,y_mm,pad_diameter_mm\nP01,32,-1,1.3","id,x_mm,y_mm,pad_diameter_mm\nP01,32,23,1.5\nP02,33,23,1.2"])assert.throws(()=>lib.parse(cfg,s));
  const columns="id,x_mm,y_mm,pad_diameter_mm\n";
  const demo=lib.parse(cfg,columns+cfg.layout.map(q=>q.join(",")).join("\n"));
  assert.deepEqual(demo,cfg.layout);
  assert.throws(()=>lib.read(cfg,{},[[10,10],[10,700],[1000,700],[1000,10]],demo));
}
function evaluate(cases) {
  const runs=[];
  let distances=[],dxErr=[],valid=0,invalid=0,blocked=0,falseInside=0,noRead=0,issues=0,inside=0,marks=0,confirmed=0;
  const faults=["reverse","rotated","lost","bow","slip"];
  for (const {seed,kind,rows,regime} of cases){
    const trial=fixture.make(cfg,seed,kind,rows,regime);
    const fault=faults.includes(kind);
    let res=null,why="";
    try {res=lib.read(cfg,trial.photo,trial.clicks,rows,.4,.2);why=res.fault;}
    catch(e){why=e.message;if(!["reverse","rotated"].includes(kind))throw e;}
    if(fault){
      invalid++;
      if(why&&(!res||res.pads.every(p=>p.status==="blocked")))blocked++;
      runs.push({seed,kind,why});continue;
    }
    let worst=0;
    if(why){runs.push({seed,kind,why});continue;}
    valid++;
    for(let i=0;i<rows.length;i++) {
      const truth=trial.truth[i],item=res.pads[i];
      if(truth.absent||truth.twin) {
        issues++;
        if(item.status==="unread")noRead++;
        continue;
      }
      const trueDelta=Math.hypot(truth.dx,truth.dy);
      const fit=trueDelta+.2<truth.d/2;
      marks++;
      if(item.error||item.status==="blocked")continue;
      if(item.status==="inside"){
        inside++;
        if(!fit)falseInside++;
      }
      if(!fit && item.status==="overhang")confirmed++;
      const delta=Math.hypot(item.dx-truth.dx-trial.paper[0],item.dy-truth.dy-trial.paper[1]);
      distances.push(delta);
      dxErr.push(Math.hypot(item.dx-truth.dx,item.dy-truth.dy));
      worst=Math.max(worst,delta);
    }
    runs.push({seed,kind,worst,check:res.check,shift:res.shift,budget:res.budget,counts:res.counts});
  }
  const percentile=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(p*xs.length)-1]??999;
  const metrics={cases:runs.length,valid,invalid,blocked,falseInside,noRead,issues,inside,marks,confirmed,
    missed:marks-distances.length,p95:percentile(distances,.95),maxErr:percentile(distances,1),raw95:percentile(dxErr,.95)};
  return {terminal:true,metrics,runs};
}
smoke();
if(process.argv[2]!=="preflight") {
  const plan=require("./lens_plan.json"), cases=[];
  const seed=fixture.random32(plan.seed);
  for (let shape=0;shape<2;shape++) {
    const rows=Array.from({length:12},(_,index)=>{
      const row=Math.floor(index/4),col=index%4;
      return ["T"+(index+1),21+11*col+(row%2?3:0)*shape,36-8.5*row,
              index===2?2:[1.8,2,2.6,2.2][(index+shape)%4]];
    });
    for(let i=0;i<plan.rounds;i++) for(const kind of plan.variants)
      cases.push({seed:1+Math.floor(seed()*2147483640),kind,rows,regime:plan.regime});
  }
  const out=evaluate(cases);
  fs.writeFileSync(process.argv[2],JSON.stringify(out,null,2),{flag:"wx"});
  console.log(out.metrics);
}
