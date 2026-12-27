
const $=id=>document.getElementById(id);
const label=(id,s)=>{$(id).textContent=s};
const on=(id,handle)=>$(id).addEventListener("click",handle);
const visible=(id,shouldShow)=>{$(id).hidden=!shouldShow};
const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):"—";
const signed=v=>Number.isFinite(v)?(v>=.005?"+":"")+fmt(Math.abs(v)<.005?0:v):"—";
const statusNames={inside:"Inside",overhang:"Overhang",unread:"Unread",border:"Border",blocked:"Blocked"};
const header="id,x_mm,y_mm,pad_diameter_mm";
const initial=[header,...Spec.layout.map(q=>q.join(","))].join("\n");
let cfg={tip:Spec.probe_dia,allow:Spec.allowance,rows:Spec.layout,csv:initial};
let source="shift",filePhoto=null,pending=null,manual=null,result,selected=2,filter="all";
const svg=(view,title,body,role="img")=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" role="'+role+'" aria-label="'+title+'">'+body+'</svg>';
const circ=(x,y,r,fill,stroke,width,extra="")=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" '+extra+'/>';
const path=(d,ink,width,attrs="")=>'<path d="'+d+'" fill="none" stroke="'+ink+'" stroke-width="'+width+'" '+attrs+'/>';
const titleAt=(x,y,s,clas="",align="middle")=>'<text class="'+clas+'" x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+s+'</text>';
const color=status=>({overhang:"var(--bad)",border:"var(--warn)",inside:"var(--blue)"})[status]||"var(--dim)";
const dash='stroke-dasharray=".54 .38"';
let survey;
let showPaper=false, guides=true, rectified=null;
function paperImage(){
  if(rectified)return rectified;
  const {data,w,h}=currentImage.photo;
  const canvas=document.createElement("canvas");
  // This layer is a visual check. All measured positions use the original image.
  const scale=20;
  canvas.width=60*scale;canvas.height=36*scale;
  const ctx=canvas.getContext("2d"),pixels=ctx.createImageData(canvas.width,canvas.height);
  for(let j=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++){
    const [u,v]=Imprint.project(result.fwd,[11+(i+.5)/scale,45-(j+.5)/scale]);
    const p=4*(j*canvas.width+i);
    const l=u>=0&&u<w&&v>=0&&v<h?data[Math.floor(v)*w+Math.floor(u)]:225;
    pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=l;pixels.data[p+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  rectified=canvas.toDataURL("image/png");
  canvas.width=canvas.height=1;
  return rectified;
}
function setPaper(state){
  showPaper=state;
  $("mapView").setAttribute("aria-pressed",String(!showPaper));
  $("sheetView").setAttribute("aria-pressed",String(showPaper));
  $("diagram").classList.toggle("paper-view",showPaper);
  visible("guideLabel",showPaper);
  visible("paperHint",showPaper);
  visible("mapKey",!showPaper);
  if(showPaper){
    const hint=survey.spots.length&&guides?"Diamonds mark spots between targets. Turn off Outlines to inspect the paper.":"Inspect the whole slip. When Outlines is on, squares mark J and K.";
    label("paperHint",hint);
  }
}
on("mapView",()=>{setPaper(false);draw()});
on("sheetView",()=>{setPaper(true);draw()});
$("guides").addEventListener("change",()=>{guides=$("guides").checked;setPaper(showPaper);draw()});

function closestPin(event,point){
  // A finger can touch two enlarged hit areas. Use the nearer centre.
  if(!event.detail)return point;
  const svg=$("diagram").querySelector("svg");
  const m=svg.getScreenCTM();
  if(!m)return point;
  const pos=new DOMPoint(event.clientX,event.clientY).matrixTransform(m.inverse());
  let nearest=point,best=Infinity;
  result.pads.forEach((p,i)=>{
    const d=Math.hypot(p.ref[0]-pos.x,54-p.ref[1]-pos.y);
    if(d<best){best=d;nearest=i;}
  });
  return nearest;
}

function draw(){
  let body='<defs><pattern id="grid" patternUnits="userSpaceOnUse" width="5" height="5" x="0" y="4"><path d="M0 0H5V5" fill="none" stroke="var(--line)" stroke-width=".135"/></pattern></defs>';
  body+='<path d="M4 0H82V54H0V4Z" fill="var(--muted)" stroke="var(--ink)" stroke-width=".21"/>';
  body+='<rect x="11" y="9" width="60" height="36" fill="var(--panel)" stroke="var(--frame)" stroke-width=".15"/>';
  body+='<rect x="11" y="9" width="60" height="36" fill="url(#grid)"/>';
  body+='<rect x="18" y="15" width="46" height="24" fill="none" stroke="var(--frame)" stroke-width=".15" stroke-dasharray=".5 .5"/>';
  for(let x=0;x<=80;x+=5) {
    body+=path("M"+x+" 54.65v"+(x%10===0?".85":".4"),"var(--dim)",.12);
    if(x%10===0)body+=titleAt(x,57.2,x,"ruler");
  }
  for(let y=0;y<=50;y+=5) {
    body+=path("M-.65 "+(54-y)+"h"+(y%10===0?"-.85":"-.4"),"var(--dim)",.12);
    if(y%10===0)body+=titleAt(-2.1,54.48-y,y,"ruler","end");
  }
  body+=titleAt(-2.6,.26,"Y","heavy")+titleAt(84.1,57.2,"X","heavy");
  body+=path("M-2.6 2.85v-1.8m-.5.6.5-.6.5.6M81.3 56.75h1.6m-.6-.5.6.5-.6.5","var(--blue)",.16);
  body+=circ(5.5,27,1.55,"var(--panel)","var(--dim)",.16);
  body+='<rect x="74.45" y="25.45" width="4.1" height="3.1" rx="1.55" fill="var(--panel)" stroke="var(--dim)" stroke-width=".16"/>';
  for(const [name,x,y] of Spec.outer){
    body+=circ(x,54-y,1.2,"var(--ink)","none",0);
    body+=titleAt(x<41?x+2.6:x-2.6,54-y+.53,name,"heavy");
  }
  for(const [name,x,y] of Spec.checks.concat(Spec.paper_marks)){
    const k=x<50?1:-1;
    body+=circ(x,54-y,name==="J"||name==="K"?.9:.8,"var(--panel)","var(--dim)",.21,dash);
    body+=path("M"+(x-.48)+" "+(54-y)+"h.96m-.48-.48v.96","var(--dim)",.15);
    body+=titleAt(x+2.1*k,54-y+.45,name,"ruler");
  }
  if(showPaper){
    body+='<image x="11" y="9" width="60" height="36" href="'+paperImage()+'" preserveAspectRatio="none"/>';
    if(guides)for(const [id,x,y] of Spec.paper_marks){
      body+='<rect x="'+(x-1.35)+'" y="'+(54-y-1.35)+'" width="2.7" height="2.7" fill="none" stroke="#193f9e" stroke-width=".16"/>';
      body+=titleAt(x+(x<41?2.4:-2.4),54.5-y,id,"paper-label");
    }
  }
  const order=result.pads.map((_,i)=>i).sort((a,b)=>(a===selected)-(b===selected));
  for(const i of order){
    const pin=result.pads[i],x=pin.ref[0],y=54-pin.ref[1],mark=pin.got,active=i===selected;
    const ink=color(pin.status),short=pin.id.length<=6?pin.id:String(i+1);
    body+='<g role="button" tabindex="0" aria-pressed="'+active+'" data-pin="'+i+'" aria-label="'+pin.id+', '+statusNames[pin.status]+'" class="tap">';
    if(showPaper){
      if(guides){
        body+=circ(x,y,pin.d/2,"none","#fff",.32);
        body+=circ(x,y,pin.d/2,"none","#193f9e",.16,dash);
        body+=titleAt(x,y+3.85,short,"paper-label");
      }
      body+=circ(x,y,2.46,"none",active&&guides?"#193f9e":"none",.23,'class="halo"');
    } else {
    body+=circ(x,y,2.51,active?"var(--pale)":"none",active?"var(--blue)":"transparent",.18,'class="halo"');
    body+=circ(x,y,pin.d/2,"var(--panel)","var(--blue)",.18);
    if(mark&&!result.fault){
      const u=mark[0],v=54-mark[1];
      body+=path("M"+x+" "+y+"L"+u+" "+v,ink,.15);
      body+=circ(u,v,cfg.tip/2,ink,"var(--ink)",.08);
      if(pin.status==="border")body+=circ(u,v,.6,"none",ink,.16,'stroke-dasharray=".36 .21"');
      if(pin.status==="overhang")body+=path("M"+u+" "+(v-.95)+"l.8 1.45h-1.6Z",ink,.18);
    }else if(!result.fault)body+=path("M"+(x-.48)+" "+(y-.48)+"l.96 .96m0-.96-.96 .96","var(--dim)",.21);
    body+=titleAt(x,y+3.96,short,active?"heavy":"");
    }
    body+=circ(x,y,2.68,"transparent","none",0,'class="pad-hit"')+"</g>";
  }
  if(!showPaper||guides)for(const spot of survey.spots){
    const x=spot.x,y=54-spot.y;
    const d="M"+x+" "+(y-1.6)+"l1.6 1.6-1.6 1.6-1.6-1.6Z";
    body+=path(d,"#fff",.55,'pointer-events="none"');
    body+=path(d,showPaper?"#a22913":"var(--bad)",.30,'pointer-events="none" class="loose"');
  }
  $("diagram").innerHTML=svg("-5 -1.6 91.4 60.3","Carrier at 82 by 54 millimetres. Select a pin for its edge margin.",body,"group");
  for(const g of $("diagram").querySelectorAll(".tap")){
    g.onclick=e=>choose(closestPin(e,Number(g.dataset.pin)));
    g.onkeydown=e=>{
      if(["Enter"," "].includes(e.key)){
        e.preventDefault();choose(Number(g.dataset.pin));
        $("diagram").querySelector('[data-pin="'+selected+'"]').focus({preventScroll:true});
      }
    };
  }
}
function detail(){
  const p=result.pads[selected],ok=!p.error&&!result.fault;
  label("pinID",p.id);
  label("pinStatus",statusNames[p.status]);$("pinStatus").className=p.status;
  label("progress",(selected+1)+" / "+result.pads.length);
  let s=68/Math.max(p.d/2,ok?p.offset+cfg.tip/2:0,.5);
  const ox=140,oy=84,u=ox+(ok?p.dx:0)*s,v=oy-(ok?p.dy:0)*s,r=s*p.d/2;
  let image=circ(ox,oy,r,"var(--pale)","var(--blue)",1.55);
  if(ok)image+=path("M20 84h240M140 7v154","var(--frame)",.85,'stroke-dasharray="5 4"');
  if(ok){
    image+=path("M"+ox+" "+oy+"L"+u+" "+v,color(p.status),1.3);
    image+=circ(u,v,cfg.tip*s/2,"var(--panel)",color(p.status),2);
    image+=circ(u,v,2.2,color(p.status),"none",0);
    image+=path("M22 165h"+(s*.5)+"m0-3v6m-"+(s*.5)+"-6v6","var(--ink)",1.45);
    image+=titleAt(22,157,"0.5 mm","","start");
  }else image+=titleAt(140,89,"No reading");
  $("closeup").innerHTML=svg("0 0 280 178","Target "+p.id+(ok?" and measured tip at X "+signed(p.dx)+", Y "+signed(p.dy)+" mm relative to the pad centre":". No measured position to report."),image);
  label("edge",ok?signed(p.margin)+" mm":"—");
  const reason={inside:"The tip clears the edge by more than the error budget.",overhang:"The tip crosses the pad edge by more than the error budget.",border:"The margin falls within the error budget. Check this contact by hand.",blocked:"Check registration before reading any contact.",unread:(p.error||"Mark unclear")+". Inspect the slip before repeating the impression."};
  label("reason",reason[p.status]);
  list($("values"),[["Pad / tip Ø",fmt(p.d)+" / "+fmt(cfg.tip)],["ΔX, ΔY",ok?signed(p.dx)+", "+signed(p.dy):"—"],["Centre offset",ok?fmt(p.offset)+" mm":"—"],["Error budget",result.fault?"—":"±"+fmt(result.budget)+" mm"]]);
  label("announce",p.id+" "+statusNames[p.status]+". "+(ok?"Margin "+signed(p.margin)+" millimetres. ":"")+reason[p.status]);
}

function element(tag,text="",cls=""){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  e.textContent=text;
  return e;
}
function list(root,rows){
  const dl=element("dl");
  for(const [key,value] of rows)dl.append(element("dt",key),element("dd",value));
  if(root.nodeName==='DL')root.replaceChildren(...Array.from(dl.childNodes));else root.replaceChildren(dl);
}
function notice(msg=""){
  label("alert",msg);visible("alert",Boolean(msg));
}
const okPin=p=>!result.fault&&!p.error;
const sampleNames={shift:"Shifted pin",flat:"Close fit",slip:"Paper slip",double:"Double mark",missing:"Missing mark",extra:"Extra mark"};
let currentImage,decoding=0;
function rowList(which=filter){
  const rows=$("rows");
  rows.replaceChildren();
  for(const [i,p] of result.pads.entries()){
    if(which!=="all"&&which!==p.status)continue;
    const tr=element("tr","",i===selected?"selected":"");
    const th=element("th"),btn=element("button",p.id);
    th.scope="row";
    btn.dataset.row=String(i);
    btn.setAttribute("aria-label","Inspect "+p.id);
    btn.setAttribute("aria-pressed",String(i===selected));
    btn.onclick=()=>{
      choose(i);
      visible("targetsJump",true);
      $("pinID").focus({preventScroll:true});
      $("pinID").scrollIntoView({block:"start"});
    };
    th.append(btn);
    tr.append(th,element("td",statusNames[p.status],p.status));
    const v=okPin(p)?[signed(p.dx),signed(p.dy),fmt(p.offset),signed(p.margin)]:["—","—","—","—"];
    for(const t of [v[3],v[2],fmt(p.ref[0]),fmt(p.ref[1]),fmt(p.d),v[0],v[1]])tr.append(element("td",t));
    rows.append(tr);
  }
}
on("returnList",()=>{
  visible("targetsJump",false);
  const row=$("rows").querySelector('[data-row="'+selected+'"]');
  if(row){
    row.focus({preventScroll:true});
    row.scrollIntoView({block:"center",inline:"nearest"});
  } else $("sheet").focus();
});
function controls(){
  const f=$("filters");f.replaceChildren();
  for(const [k,n] of Object.entries({all:result.pads.length,...result.counts})){
    if(!n)continue;
    const b=element("button",(k==="all"?"All":statusNames[k])+" "+n);
    b.dataset.filter=k;
    b.setAttribute("aria-pressed",String(k===filter));
    b.onclick=()=>{
      filter=k;
      const index=result.pads.findIndex(p=>k==="all"||p.status===k);
      choose(index);
      f.querySelector('[data-filter="'+k+'"]').focus({preventScroll:true});
    };
    f.append(b);
  }
}
function choose(i){
  if(filter!=="all"&&result.pads[i].status!==filter)filter="all";
  selected=i;
  draw();detail();inspection();rowList();controls();
  const ids=filtered();
  const single=ids.length===1;
  $("back").disabled=single;$("forward").disabled=single;
  if(filter!=="all")label("progress",statusNames[filter]+" "+(ids.indexOf(selected)+1)+" / "+ids.length);
}
const filtered=()=>result.pads.map((p,i)=>filter==="all"||p.status===filter?i:-1).filter(i=>i>=0);
function move(step){
  const ids=filtered();
  choose(ids[(ids.indexOf(selected)+step+ids.length)%ids.length]);
}
on("back",()=>move(-1));on("forward",()=>move(1));
function checkSlip(){
  const n=survey.spots.length, manual=survey.state==="manual";
  const title=manual?"Inspect the slip by hand. Check for smears, shadows or tape.":
    n===1?"Check the spot between targets.":n+" spots between targets. Check the slip.";
  const where=survey.spots.map(p=>"X "+fmt(p.x,1)+", Y "+fmt(p.y,1)).join("  ·  ");
  label("surveyNote",(manual||n)?title+(n?" "+where+" mm.":""):"");
  visible("surveyNote",manual||n>0);
}
function calibration(){
  checkSlip();
  const bad=result.fault;
  const controlsMissing=result.controls.some(p=>p.error);
  const paperMissing=result.witnesses.some(p=>p.error);
  label("fault",bad.replace(/^Check holes disagree by /,"Largest check-hole offset: "));visible("fault",Boolean(bad));
  const a=element("strong",bad?"Registration failed":"Registration passed",bad?"stop":"");
  const b=element("span",bad?"Readings withheld":"Error budget ±"+fmt(result.budget)+" mm");
  $("register").replaceChildren(a,b);
  const mm=v=>fmt(v,3)+" mm";
  const drift=result.drift?result.drift.map(x=>signed(x)).join(", ")+" mm":"—";
  const entries=[
    ["Lowest corner density",fmt(result.density,1)+" px/mm"],
    ["Check holes E–H",controlsMissing?"Unread":mm(result.check)],
    ["Paper marks J, K",paperMissing?"Unread":mm(result.shift)],
    ["Extra allowance",mm(cfg.allow)],
    ["Median ΔX, ΔY",drift],
    ["Between targets",({blocked:"Withheld",none:"No spot flagged",manual:"Check by hand",inspect:"Check "+survey.spots.length})[survey.state]]
  ];
  for(const p of [...result.controls,...result.witnesses])entries.push([p.id+" offset",p.error?"Unread":mm(p.offset)]);
  list($("calStats"),entries);
  label("equation",bad?"Fix the registration before judging the tips.":("Error budget: "+
    [cfg.allow,result.check,result.shift,1.2/result.density].map(v=>fmt(v,3)).join(" + ")+" ≈ "+mm(result.budget)+"."));
}
function sample(id,settings=cfg){
  const s=GaugeSamples.make(Spec,57,id==="extra"?"flat":id,settings.rows);
  if(id==="extra"){
    // A visible mark beyond all of the search windows in the default layout.
    const [x,y]=s.map(49,33),{w,h,data}=s.photo;
    for(let j=Math.floor(y)-6;j<=Math.floor(y)+6;j++)for(let i=Math.floor(x)-6;i<=Math.floor(x)+6;i++)
      if(i>=0&&i<w&&j>=0&&j<h&&Math.hypot(i+.5-x,j+.5-y)<4.8)data[j*w+i]=32;
  }
  return {kind:id,photo:s.photo,clicks:s.clicks,outline:[[4,0],[82,0],[82,54],[0,54],[0,4]].map(([x,y])=>s.map(x,54-y))};
}
function update(r,settings=cfg){
  const value=Imprint.read(Spec,r.photo,r.clicks,settings.rows,settings.tip,settings.allow);
  const check=PaperSurvey.survey(r.photo,value);
  let pick=-1;
  for(const status of ["overhang","unread","border"]) {
    pick=value.pads.findIndex(p=>p.status===status);
    if(pick!==-1)break;
  }
  visible("targetsJump",false);
  survey=check;
  cfg=settings;
  currentImage=r;source=r.kind;filter="all";result=value;
  if(source==="photo")filePhoto=r;
  $("example").value=source;
  $("current").disabled=!filePhoto;
  visible("forget",!!filePhoto);
  label("type",source==="photo"?"Local photo":"Synthetic sample · "+sampleNames[source]);
  rectified=null;guides=true;$("guides").checked=true;setPaper(survey.state==="manual"||survey.spots.length>0);
  notice();calibration();choose(Math.max(pick,0));
}
function stopSetup(){
  visible("setup",false);
  $("setupButton").setAttribute("aria-expanded","false");
  label("setupError","");
}
function stopAlignment(){
  pending=null;manual=null;
  visible("align",false);visible("bench",true);
  $("example").disabled=false;$("setupButton").disabled=false;
  $("load").disabled=false;
  for(const id of ["photo","loupe"]){
    const canvas=$(id);canvas.width=canvas.width;
  }
}
$("example").addEventListener("change",e=>{
  const name=e.target.value;
  stopSetup();notice();
  try{update(name==="photo"?filePhoto:sample(name))}
  catch(err){e.target.value=source;notice(err.message);}
});
on("forget",()=>{
  filePhoto=null;$("current").disabled=true;$("picture").value="";
  stopSetup();
  update(sample("shift"));
});
on("setupButton",()=>{
  if(!$("setup").hidden){stopSetup();return;}
  notice();
  $("tip").value=cfg.tip;$("allow").value=cfg.allow;$("csvText").value=cfg.csv;
  visible("setup",true);
  $("setupButton").setAttribute("aria-expanded","true");
  $("setupLabel").focus();
});
on("closeSetup",()=>{stopSetup();$("setupButton").focus()});
on("reset",()=>{
  $("tip").value=Spec.probe_dia;$("allow").value=Spec.allowance;$("csvText").value=initial;
  label("setupError","");
});
on("csvImport",()=>{$("csvFile").value="";$("csvFile").click();});
$("csvFile").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>64000)throw Error("Use a list of up to 90 pins in 16,000 characters.");
    const body=await file.text();
    Imprint.parse(Spec,body);$("csvText").value=body;label("setupError","");
  }catch(err){label("setupError",err.message);$("setupError").focus()}
  finally{e.target.value=""}
});
on("apply",()=>{
  try{
    const csv=$("csvText").value,rows=Imprint.parse(Spec,csv);
    const s={tip:$("tip").valueAsNumber,allow:$("allow").valueAsNumber,rows,csv};
    const record=source==="photo"?filePhoto:sample(source,s);
    update(record,s);
    stopSetup();$("setupButton").focus();
  }catch(err){label("setupError",err.message);$("setupError").focus()}
});
function exportCSV(){
  const decimal=x=>Number.isFinite(x)?x.toFixed(5):"";
  const rows=["input,id,result,x_mm,y_mm,pad_diameter_mm,tip_diameter_mm,allowance_mm,dx_mm,dy_mm,offset_mm,edge_margin_mm,budget_mm,paper_review,spot_xy_mm"];
  for(const p of result.pads){
    rows.push([source==="photo"?"local_photo":"synthetic_"+source,p.id,p.status,...p.ref,p.d,cfg.tip,cfg.allow,
      ...(okPin(p)?[p.dx,p.dy,p.offset,p.margin].map(decimal):["","","",""]),result.fault?"":decimal(result.budget),
      survey.state,survey.spots.map(t=>fmt(t.x,2)+":"+fmt(t.y,2)).join(";")].join(","));
  }
  return rows.join("\r\n")+"\r\n";
}
on("save",()=>{
  const link=element("a"),url=URL.createObjectURL(new Blob([exportCSV()],{type:"text/csv;charset=utf-8"}));
  link.href=url;link.download="imprint-"+(source==="photo"?"local":"sample-"+source)+".csv";
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
});
on("paper",()=>window.print());
let wasOpen,printedPaper;
window.addEventListener("beforeprint",()=>{
  if(pending)return;
  printedPaper=showPaper;
  if(printedPaper){setPaper(false);draw()}
  wasOpen=$("calibration").open;
  rowList("all");$("calibration").open=true;
});
window.addEventListener("afterprint",()=>{
  if(printedPaper){setPaper(true);draw();printedPaper=false}
  if(wasOpen!==undefined){rowList();$("calibration").open=wasOpen;wasOpen=undefined}
});

let scanMode=false;
function inspection(){
  if(result.fault)scanMode=false;
  $("inkView").disabled=!!result.fault;
  $("fitView").setAttribute("aria-pressed",String(!scanMode));
  $("inkView").setAttribute("aria-pressed",String(scanMode));
  visible("closeup",!scanMode);visible("detailPhoto",scanMode);
  const c=$("detailPhoto"),g=c.getContext("2d");
  g.clearRect(0,0,c.width,c.height);
  if(!scanMode)return;
  const pin=result.pads[selected],photo=currentImage.photo;
  const {w,h,data}=photo;
  const r=g.createImageData(c.width,c.height),px=64;
  // Rectify a small crop only for viewing. The dot reader uses the original pixels.
  for(let j=0;j<c.height;j++)for(let i=0;i<c.width;i++){
    const x=pin.ref[0]+(i+.5-c.width*.5)/px;
    const y=pin.ref[1]-(j+.5-c.height*.5)/px;
    const [u,v]=Imprint.project(result.fwd,[x,y]).map(Math.floor);
    const z=u>=0&&u<w&&v>=0&&v<h?data[v*w+u]:236,k=4*(j*c.width+i);
    r.data[k]=r.data[k+1]=r.data[k+2]=z;r.data[k+3]=255;
  }
  g.putImageData(r,0,0);
  g.setLineDash([9,7]);
  g.beginPath();g.arc(c.width/2,c.height/2,px*pin.d/2,0,Math.PI*2);
  g.lineWidth=5;g.strokeStyle="#fafafa";g.stroke();g.lineWidth=3;g.strokeStyle="#123377";g.stroke();
  g.setLineDash([]);
  g.fillStyle="#182d3d";g.fillRect(10,298,146,50);
  g.fillStyle="white";g.font="23px sans-serif";g.fillText("1 mm",20,330);g.fillRect(84,320,px,4);
  c.setAttribute("aria-label","Rectified crop at "+pin.id+". The dashed circle marks the pad edge.");
}
on("inkView",()=>{scanMode=true;inspection()});
on("fitView",()=>{scanMode=false;inspection()});

function photoPreview(photo) {
  const scale=Math.min(1,1960/photo.w,1600/photo.h);
  const c=document.createElement("canvas");
  c.width=Math.max(1,Math.round(photo.w*scale));
  c.height=Math.max(1,Math.round(photo.h*scale));
  const ctx=c.getContext("2d"),pix=ctx.createImageData(c.width,c.height);
  for(let y=0;y<c.height;y++) {
    const row=photo.w*Math.floor((y+.5)*photo.h/c.height);
    for(let x=0;x<c.width;x++){
      const i=4*(y*c.width+x),col=Math.floor((x+.5)*photo.w/c.width);
      pix.data[i]=pix.data[i+1]=pix.data[i+2]=photo.data[row+col];
      pix.data[i+3]=255;
    }
  }
  ctx.putImageData(pix,0,0);
  return c;
}
function sight(ctx,x,y,ratio){
  const w=ctx.canvas.width,h=ctx.canvas.height,gap=5*ratio;
  ctx.beginPath();
  ctx.moveTo(0,y);ctx.lineTo(x-gap,y);ctx.moveTo(x+gap,y);ctx.lineTo(w,y);
  ctx.moveTo(x,0);ctx.lineTo(x,y-gap);ctx.moveTo(x,y+gap);ctx.lineTo(x,h);
  ctx.strokeStyle="#fff";ctx.lineWidth=2.8*ratio;ctx.stroke();
  ctx.strokeStyle="#123a77";ctx.lineWidth=1.1*ratio;ctx.stroke();
  ctx.fillStyle="#c03600";ctx.fillRect(x-ratio,y-ratio,2*ratio,2*ratio);
}
function paintFocus(){
  if(!manual)return;
  const {w,h,data}=pending.photo;
  const {pointer:[x,y],clicks,base}=manual;
  const c=$("photo"),ctx=c.getContext("2d"),s=c.width/w,t=c.height/h;
  ctx.drawImage(base,0,0);
  const unit=Math.max(1,c.width/890);
  if(pending.outline){
    ctx.beginPath();ctx.strokeStyle="#444";ctx.lineWidth=1.5*unit;
    for(const [i,[px,py]] of pending.outline.entries()){
      if(i===0)ctx.moveTo(px*s,py*t);else ctx.lineTo(px*s,py*t);
    }
    ctx.closePath();ctx.stroke();
  }
  for(const [i,[u,v]] of clicks.entries()){
    const cx=u*s,cy=v*t,r=12*unit;
    ctx.strokeStyle="#fff";ctx.lineWidth=unit*5;
    ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.stroke();
    ctx.strokeStyle="#075572";ctx.lineWidth=unit*2.5;ctx.stroke();
    const by=cy+(cy>3.6*r?-2.28:2.28)*r;
    ctx.fillStyle="#12355c";ctx.fillRect(cx-r,by-r,2*r,2*r);
    ctx.font="bold "+Math.round(r*1.42)+"px sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";
    ctx.fillText("ABCD"[i],cx,by);
  }
  if(clicks.length<4)sight(ctx,x*s,y*t,unit);
  const l=$("loupe"),g=l.getContext("2d"),n=l.width,half=n/2;
  const pix=g.createImageData(n,n),factor=Math.min(5,Math.max(1,4600/w));
  for(let b=0;b<n;b++){
    const j=Math.floor(y+(b-half)/factor);
    for(let a=0;a<n;a++){
      const i=Math.floor(x+(a-half)/factor),k=4*(b*n+a);
      const value=i>=0&&i<w&&j>=0&&j<h?data[j*w+i]:232;
      pix.data[k]=pix.data[k+1]=pix.data[k+2]=value;pix.data[k+3]=255;
    }
  }
  g.putImageData(pix,0,0);sight(g,half,half,1.32);
}
function nextPoint(){
  const n=manual.clicks.length;
  label("phase",n===4?"Four holes marked. Read the marks or undo a point.":"Next: "+"ABCD"[n]+" · "+
     ["clipped corner","upper right","lower right","lower left"][n]+" ("+(n+1)+"/4)");
  label("photoError","");
  $("undo").disabled=n===0;$("again").disabled=n===0;$("measure").disabled=n!==4;
  paintFocus();
}
function startAlignment(image){
  const {photo}=image;
  const base=photoPreview(photo);
  pending=image;
  manual={base,pointer:[photo.w*.10,photo.h*.12],clicks:[]};
  const c=$("photo");c.width=base.width;c.height=base.height;
  stopSetup();notice();
  visible("align",true);visible("bench",false);
  $("load").disabled=true;$("example").disabled=true;$("setupButton").disabled=true;
  label("alignLabel",image.kind==="photo"?"Locate the four large holes":"Practice on a synthetic impression");
  nextPoint();$("alignLabel").focus();
}
function aim(x,y){
  const {w,h}=pending.photo;
  manual.pointer=[Math.max(0,Math.min(x,w-1)),Math.max(0,Math.min(y,h-1))];
}
function mark(){
  if(!manual||manual.clicks.length===4)return;
  const last=manual.pointer;
  manual.clicks.push(last.slice());
  const {w,h}=pending.photo;
  const next=[[.90,.12],[.90,.88],[.10,.88]][manual.clicks.length-1];
  if(next)aim(next[0]*w,next[1]*h);
  nextPoint();
}
let pendingFrame=0;
function pointFromEvent(e){
  const r=$("photo").getBoundingClientRect();
  aim((e.clientX-r.left)*pending.photo.w/r.width,(e.clientY-r.top)*pending.photo.h/r.height);
}
$("photo").addEventListener("pointermove",e=>{
  if(!manual||manual.clicks.length===4||e.pointerType==="touch")return;
  pointFromEvent(e);
  if(!pendingFrame)pendingFrame=requestAnimationFrame(()=>{pendingFrame=0;paintFocus()});
});
on("photo",e=>{
  if(!manual||manual.clicks.length===4)return;
  pointFromEvent(e);mark();
});
$("photo").addEventListener("keydown",e=>{
  if(!manual)return;
  if(e.key==="Enter"||e.key===" "){
    e.preventDefault();if(!e.repeat)mark();return;
  }
  const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
  if(!delta||manual.clicks.length===4)return;
  e.preventDefault();
  const step=e.shiftKey?Math.max(8,Math.round(pending.photo.w/80)):1;
  aim(manual.pointer[0]+step*delta[0],manual.pointer[1]+step*delta[1]);
  paintFocus();
});
on("undo",()=>{
  if(!manual?.clicks.length)return;
  manual.pointer=manual.clicks.pop();nextPoint();$("photo").focus({preventScroll:true});
});
on("again",()=>{
  manual.clicks=[];aim(.1*pending.photo.w,.12*pending.photo.h);nextPoint();$("photo").focus({preventScroll:true});
});
on("cancel",()=>{stopAlignment();$("load").focus()});
on("realign",()=>startAlignment(currentImage));
on("measure",()=>{
  if(manual?.clicks.length!==4)return;
  try{
    const report={...pending,clicks:manual.clicks.map(p=>p.slice())};
    update(report);stopAlignment();
    if(result.fault){$("fault").tabIndex=-1;$("fault").focus()}
    else $("realign").focus();
  }catch(err){label("photoError",err.message);$("photoError").focus()}
});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(manual)$("cancel").click();
  else if(!$("setup").hidden)$("closeSetup").click();
});
async function decodeImage(file) {
  if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Choose a JPEG, PNG or WebP photo.");
  if(file.size>64000000)throw Error("Use a photo no larger than 64 MB.");
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  const c=document.createElement("canvas");
  try {
    const {width:w,height:h}=bitmap;
    if(w*h>24000000||Math.min(w,h)<64||Math.max(w,h)>16384)throw Error("Use a photo up to 24 megapixels with each side between 64 and 16,384 pixels.");
    c.width=w;c.height=h;
    const ctx=c.getContext("2d",{willReadFrequently:true});
    ctx.fillStyle="white";ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0);
    return Imprint.grayscale(w,h,ctx.getImageData(0,0,w,h).data);
  } finally{bitmap.close();c.width=0;c.height=0;}
}
on("load",()=>{$("picture").value="";$("picture").click()});
$("picture").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value="";
  const attempt=++decoding;
  label("progressNotice","Reading photo…");$("load").setAttribute("aria-busy","true");
  for(const k of ["load","example","setupButton","realign","forget","apply"])$(k).disabled=true;
  notice();
  try{
    const photo=await decodeImage(file);
    if(attempt===decoding)startAlignment({kind:"photo",photo});
  }catch(err){notice(err instanceof DOMException?"Could not open this photo. Use a JPEG, PNG or WebP image.":err.message)}
  finally{
    label("progressNotice","");$("load").removeAttribute("aria-busy");
    for(const k of ["load","example","setupButton","realign","forget","apply"])$(k).disabled=!!pending&&["load","example","setupButton"].includes(k);
  }
});
update(sample("shift"));
