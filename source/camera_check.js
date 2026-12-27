"use strict";
const R=require("./reader.js"),S=require("./imprint.json"),fs=require("node:fs"),assert=require("node:assert/strict");
function test(row) {
  const a=fs.readFileSync(row.path);
  const h=/^P5\s+(\d+)\s+(\d+)\s+255\n/.exec(a.subarray(0,90).toString("latin1"));
  assert(h);
  const w=Number(h[1]),height=Number(h[2]),pixels=a.subarray(h[0].length);
  assert.equal(pixels.length,w*height);
  const img={w,h:height,data:pixels};
  const corners=S.outer.map(([,x,y],i)=>[(19+x)*row.scale-row.left+[-2,2,1,-1][i],
    (297-row.y-y)*row.scale-row.top+[2,1,-2,-1][i]]);
  const t=R.read(S,img,corners,S.layout,S.probe_dia,S.allowance);
  const expected={P03:"overhang",P05:"unread",P06:"unread",P07:"border"};
  const errors=[];
  let statusMatches=0,unsafeAccepts=0;
  for(const p of t.pads){
    const want=row.slip?"blocked":(expected[p.id]||"inside");
    const ok=p.status===want;
    if(ok)statusMatches++;
    if(p.status==="inside"&&!ok)unsafeAccepts++;
    if(!row.slip&&!p.error&&p.got){
      const [dx,dy]=({P03:[1.37,.18],P07:[.95,.10]})[p.id]||[.08,-.07];
      errors.push(Math.hypot(p.dx-dx,p.dy-dy));
    }
  }
  return {dpi:row.dpi,part:row.slip?"B":"A",group:row.group,
    check:t.check,paper:t.shift,registration:t.fault,counts:t.counts,statusMatches,unsafeAccepts,
    good:row.slip?(t.counts.blocked===12&&t.fault.startsWith("Paper mark offset")):
    (!t.fault&&t.pads[4].error==="Multiple marks"&&t.pads[5].error==="No mark"&&errors.length===10),errors};
}
if(process.argv[2]==="preflight"){
  assert.equal(S.layout.length,12);
  assert.deepEqual([S.probe_dia,S.allowance],[.4,.2]);
  assert.deepEqual(S.outer,[["A",5,49],["B",77,49],["C",77,5],["D",5,5]]);
  assert.equal(typeof R.read,"function");
} else {
  const v=JSON.parse(fs.readFileSync(process.argv[2])).map(test);
  fs.writeFileSync(process.argv[3],JSON.stringify(v,null,2),{flag:"wx"});
}