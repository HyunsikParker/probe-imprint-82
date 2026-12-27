// The packed vertex table stores the original STL float triples without rounding.
const $=id=>document.getElementById(id);
const spec=assembled.spec;
const parts={
  mask:["Pencil stencil","82 × 54 × 2","The window frames the contact area.","#2459bb"],
  slip:["Paper","60 × 36 × 0.10","Tape the margins to the plate.","#fff6df"],
  film:["Transfer film","56 × 32 × 0.10","Trim 6.4 mm off two opposite corners.","#d6932e"],
  carrier:["Carrier","82 × 54 × 1.40","Fit the round hole first, then the slot.","#bbcfd9"],
  posts:["Two desk dowels","Ø3 × 10","Push both dowels down until they touch the bench.","#8196ab"],
  nest:["Desk nest","96 × 68 × 5","The dark base shows through the holes.","#344657"]
};
const stories={
  mark:["At the desk","Mark the slip","Fit the carrier over the dowels and tape down the paper. Place the stencil on top. Shade J and K through the stencil with a soft pencil.","Lift the stencil. Check both pencil dots without moving the slip.",["mask","slip","carrier","posts","nest"]],
  press:["At the unpowered fixture","Take one impression","Leave the stencil, dowels and nest on the desk. Place the transfer film coated side down. Check that both pencil dots show at the cut corners.","The carrier, paper and film total 1.60 mm at nominal thickness. Check their compressed height, the closing force and the available travel before pressing once.",["film","slip","carrier"]],
  photo:["Back at the desk","Photograph the slip","Lift the film. Return the carrier to the nest. Aim the camera straight down with the clipped corner at the upper left. Include the eight reference holes.","In the reader, select holes A to D clockwise from the clip. Four smaller holes check the photo alignment. J and K reveal paper movement.",["slip","carrier","posts","nest"]]
};
function mesh(points,triangles){
  const normals=new Float32Array(triangles.length);
  for(let i=0;i<triangles.length;i+=3){
    const a=3*triangles[i],b=3*triangles[i+1],c=3*triangles[i+2];
    const u=points[b]-points[a],v=points[b+1]-points[a+1],w=points[b+2]-points[a+2];
    const r=points[c]-points[a],s=points[c+1]-points[a+1],t=points[c+2]-points[a+2];
    const nx=v*t-w*s,ny=w*r-u*t,nz=u*s-v*r,mag=Math.hypot(nx,ny,nz)||1;
    normals[i]=nx/mag;normals[i+1]=ny/mag;normals[i+2]=nz/mag;
  }
  return {points,triangles,normals};
}
function unpack(src){
  const raw=Uint8Array.from(atob(src.buffer),c=>c.charCodeAt(0)), v=new DataView(raw.buffer);
  const p=new Float32Array(src.n*3),t=new Uint16Array(src.count*3);
  for(let i=0;i<p.length;i++)p[i]=v.getFloat32(i*4,true);
  for(let i=0;i<t.length;i++)t[i]=v.getUint16(p.byteLength+i*2,true);
  return mesh(p,t);
}
// Reference geometry for the bench rods and pencil marks.
function rods(centres,r,z,height){
  const p=[],t=[],n=60;
  for(const [x,y]of centres){
    const l=p.length/3;
    p.push(x,y,z+height,x,y,z);
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n,u=x+r*Math.cos(a),v=y+r*Math.sin(a);
      p.push(u,v,z+height,u,v,z);
      const f=l+2+2*j,g=l+2+2*((j+1)%n);
      t.push(l,f,g,l+1,g+1,f+1,f,f+1,g+1,f,g+1,g);
    }
  }
  return mesh(Float32Array.from(p),Uint16Array.from(t));
}
const objects=Object.fromEntries(Object.entries(assembled.meshes).map(([k,v])=>[k,unpack(v)]));
objects.posts=rods([spec.locator_left,spec.locator_right],1.5,-4,10);
objects.pencil=rods(spec.paper_marks.map(r=>r.slice(1)),.75,1.50,.002);
objects.ink=rods(spec.layout.map(r=>r.slice(1)),.30,1.50,.002);
const colours=Object.fromEntries(Object.keys(objects).map(id=>[id,parts[id]?parts[id][3].slice(1).match(/../g).map(x=>parseInt(x,16)):[30,36,39]]));
let labels=true;
let phase="mark",solo="",request=0,drag=null;
const view=$("view"),pen=view.getContext("2d",{alpha:false});
function visibleParts(){
  const spacing=+$("z").value, desk=phase!=="press";
  const level={posts:0,nest:0,carrier:desk?1:0,slip:desk?2:1,film:2,mask:3};
  const present=solo?[solo]:stories[phase][4];
  const group=present.map(id=>[id,level[id]*spacing]);
  if(present.includes("slip")){
    group.push(["pencil",level.slip*spacing]);
    if(phase==="photo")group.push(["ink",level.slip*spacing]);
  }
  return group;
}
// Orthographic camera, millimetres on all three axes. At 90 degrees the
// contact face is up, exactly as it appears in the reader.
function project(group,width,height){
  const angle=+$("turn").value*Math.PI/180,elev=+$("tilt").value*Math.PI/180;
  const c=Math.cos(angle),s=Math.sin(angle),e=Math.cos(elev),f=Math.sin(elev);
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  const layers=group.map(([id,d])=>{
    const {points,triangles,normals}=objects[id],screen=new Float32Array(points.length);
    for(let k=0;k<points.length;k+=3){
      const x=points[k]-41,y=points[k+1]-27,z=points[k+2]+d,b=-s*x+c*y;
      const u=c*x+s*y,v=-f*b-e*z;
      screen[k]=u;screen[k+1]=v;screen[k+2]=f*z-e*b;
      x0=Math.min(u,x0);x1=Math.max(u,x1);y0=Math.min(v,y0);y1=Math.max(v,y1);
    }
    return {id,screen,triangles,normals};
  });
  const scale=Math.min(.89*width/(x1-x0),.82*height/(y1-y0));
  for(const {screen} of layers)for(let j=0;j<screen.length;j+=3){
    screen[j]=width*.5+(screen[j]-(x0+x1)/2)*scale;
    screen[j+1]=height*.5+(screen[j+1]-(y0+y1)/2)*scale;
  }
  function point(x,y,z){
    const a=x-41,b=y-27,r=-s*a+c*b;
    return [width*.5+(c*a+s*b-(x0+x1)*.5)*scale,height*.5+(-f*r-e*z-(y0+y1)*.5)*scale,f*z-e*r];
  }
  return {layers,scale,e,f,c,s,point};
}

// Draw the original triangles with a depth buffer. Split the spans at the
// middle vertex so long, thin facets do not require a bounding-box scan.
function raster(width,height,camera){
  const {layers,scale,e,f,c,s}=camera;
  const frame=pen.createImageData(width,height),rgba=frame.data;
  const size=width*height,depth=new Float32Array(size).fill(-1e8);
  const tag=new Uint8Array(size),face=new Uint8Array(size);
  for(let j=0;j<height;j++){
    const tint=7*(j/height);
    for(let i=0;i<width;i++){
      const k=(j*width+i)*4;
      rgba[k]=241-tint;rgba[k+1]=245-tint;rgba[k+2]=246-tint;rgba[k+3]=255;
    }
  }
  let material=0;
  for(const {id,screen:p,triangles:t,normals} of layers) {
    material++;
    const [red,green,blue]=colours[id];
    for(let k=0;k<t.length;k+=3){
      const nx=normals[k],ny=normals[k+1],nz=normals[k+2];
      if((s*nx-c*ny)*e+nz*f<=0)continue;
      let a=3*t[k],b=3*t[k+1],d=3*t[k+2];
      if(p[a+1]>p[b+1]){const temp=b;b=a;a=temp;}
      if(p[b+1]>p[d+1]){const temp=d;d=b;b=temp;}
      if(p[a+1]>p[b+1]){const temp=b;b=a;a=temp;}
      const low=p[a+1],high=p[d+1],mid=p[b+1];
      if(high-low<.00001)continue;
      const x0=p[a],z0=p[a+2],dx=(p[d]-x0)/(high-low),dz=(p[d+2]-z0)/(high-low);
      const power=.58+.48*Math.max(0,-.34*nx-.39*ny+.85*nz)+.06*Math.max(0,nx*.72+ny*.28);
      const litR=red*power,litG=green*power,litB=blue*power;
      const top=nz>.95?2:1;
      for(let half=0;half<2;half++){
        const u=half?b:a,v=half?d:b,begin=half?mid:low,end=half?high:mid;
        if(end-begin<.00001)continue;
        const dx2=(p[v]-p[u])/(end-begin),dz2=(p[v+2]-p[u+2])/(end-begin);
        const limit=Math.ceil(end-.5);
        for(let j=Math.ceil(begin-.5);j<limit;j++){
          const y=j+.5,x=x0+dx*(y-low),w=p[u]+dx2*(y-begin);
          const z=z0+dz*(y-low),kz=p[u+2]+dz2*(y-begin);
          const start=Math.ceil(Math.min(x,w)-.5),stop=Math.ceil(Math.max(x,w)-.5);
          if(start>=stop)continue;
          const delta=(kz-z)/(w-x),base=j*width;
          let near=z+(start+.5-x)*delta;
          for(let i=start;i<stop;i++,near+=delta){
            const q=base+i;
            if(depth[q]>=near)continue;
            depth[q]=near;tag[q]=material;face[q]=top;
            const t=q*4,glow=1.04-.08*(i/width+j/height)*.5;
            rgba[t]=litR*glow;rgba[t+1]=litG*glow;rgba[t+2]=litB*glow;
          }
        }
      }
    }
  }
  // Outline depth breaks. A short cast shadow separates touching layers.
  const far=Math.max(1.3,2.5/(scale*Math.max(.06,f)));
  const step=Math.max(1,Math.round(Math.min(width/760,scale*.18)));
  for(let j=step;j<height-step;j++)for(let i=step;i<width-step;i++){
    const q=j*width+i,t=tag[q];
    if(!t)continue;
    const v=depth[q],w=width*step;
    const edge=t!==tag[q-step]||t!==tag[q+step]||t!==tag[q-w]||t!==tag[q+w];
    const ridge=face[q]!==face[q+step]||face[q]!==face[q+w]||
      v-depth[q-step]>far||v-depth[q-w]>far;
    let ink=edge?.55:ridge?.74:1;
    if(face[q]===2&&j>step*8&&i>step*8){
      for(let d=1;d<=6;d+=2){
        const loc=q-d*(w+step);
        if(tag[loc]&&tag[loc]!==t&&depth[loc]>v-.35&&depth[loc]<v+8){
          ink*=.95;
        }
      }
    }
    const k=4*q;
    rgba[k]*=ink;rgba[k+1]*=ink;rgba[k+2]*=ink;
  }
  pen.putImageData(frame,0,0);
  camera.depth=depth;
}
// Draw only witness labels that face the viewer. Do not display pencil
// marks through the transfer film when the camera tilts down at an angle.
function legend(scene,width,height,ratio){
  if(solo||$("guides").getAttribute("aria-pressed")!=="true")return;
  const {point,scale,depth}=scene;
  const spacing=+$("z").value,marker=phase==="mark";
  const turns=+$("tilt").value,style=boxSize();
  const flags=spec.paper_marks.map(([id,x,y])=>[id,x,y,marker?3.50+3*spacing:1.5+(phase==="press"?1:2)*spacing]);
  if(phase==="photo")flags.push(...spec.outer.map(([id,x,y])=>[id,x,y,1.4+spacing]));
  if(turns<13)return;
  function boxSize(){return Math.max(8,Math.min(11,width/ratio/46))*ratio}
  const points=[];
  pen.save();
  pen.lineCap="round";pen.lineJoin="round";
  for(const [id,x,y,z] of flags){
    const [u,v,d]=point(x,y,z),isPencil=id==="J"||id==="K";
    if(depth[Math.floor(v)*width+Math.floor(u)]>d+.07)continue;
    const [cx,cy]=point(41,27,z),r=Math.max(style*.58,(isPencil?1.25:1.6)*scale);
    const len=Math.hypot(u-cx,v-cy)||1,reach=r+2.35*style;
    const tx=Math.max(style+5,Math.min(width-style-5,u+(u-cx)/len*reach));
    const ty=Math.max(style+5,Math.min(height-style-5,v+(v-cy)/len*reach));
    if(Math.hypot(tx-u,ty-v)<r+style||points.some(([a,b])=>Math.hypot(tx-a,ty-b)<style*2.4))continue;
    if((tx<ratio*149&&ty<ratio*38)||(tx>width-ratio*135&&ty>height-ratio*38))continue;
    const ink=isPencil?"#88260c":"#143b8d";
    points.push([tx,ty]);
    const a=Math.atan2(ty-v,tx-u);
    pen.beginPath();pen.moveTo(u+Math.cos(a)*r,v+Math.sin(a)*r);pen.lineTo(tx,ty);
    pen.moveTo(u+r,v);pen.arc(u,v,r,0,2*Math.PI);
    pen.lineWidth=3.1*ratio;pen.strokeStyle="#fff";pen.stroke();
    pen.lineWidth=1.4*ratio;pen.strokeStyle=ink;pen.stroke();
    pen.beginPath();pen.arc(tx,ty,style,0,Math.PI*2);
    pen.lineWidth=ratio;pen.strokeStyle="#fff";pen.fillStyle=ink;pen.fill();pen.stroke();
    pen.fillStyle="#fff";pen.font="bold "+style*1.34+"px system-ui";pen.textAlign="center";pen.textBaseline="middle";
    pen.fillText(id,tx,ty+style*.04);
  }
  pen.restore();
}

function paint(){
  request=0;
  const box=view.getBoundingClientRect();
  if(!box.width||!box.height)return;
  const ratio=Math.min(drag?1:2.1,(drag?740:1720)/box.width,(drag?630:1330)/box.height);
  const w=Math.ceil(box.width*ratio),h=Math.ceil(box.height*ratio);
  if(view.width!==w)view.width=w;
  if(view.height!==h)view.height=h;
  const group=visibleParts(),camera=project(group,w,h);
  raster(w,h,camera);
  legend(camera,w,h,ratio);
  const zoom=camera.scale*box.width/w;
  const mm=[1,2,5,10,20,50].find(n=>n*zoom>=56)||50;
  $("scale").style.width=zoom*mm+"px";$("scale").textContent=mm+" mm";
  const tag=solo?parts[solo][0]:+$("z").value===0?"Seated":"Exploded";
  $("stats").textContent=tag+"  /  "+$("tilt").value+"°";
  view.setAttribute("aria-label",tag+". "+(solo?parts[solo][2]:stories[phase][4].map(id=>parts[id][0]).join(", "))+".");
}
function refresh(){
  for(const id of ["tilt","turn","z"]){
    const units=id==="z"?" mm":"°";
    $(id+"Text").value=$(id).value+units;
    $(id).setAttribute("aria-valuetext",$(id).value+units);
  }
  for(const id of ["close","explode","z","guides"])$(id).disabled=Boolean(solo);
  $("all").disabled=!solo;
  $("guides").disabled=Boolean(solo)||+$("tilt").value<13;
  $("guides").setAttribute("aria-pressed",String(!$("guides").disabled&&labels));
  for(const el of $("stageItems").children)el.setAttribute("aria-pressed",String(el.dataset.kind===solo));
  if(!request)request=requestAnimationFrame(paint);
}

function stage(key){
  phase=key;solo="";
  const [where,title,body,note,items]=stories[key];
  for(const name of Object.keys(stories))$(name).setAttribute("aria-pressed",String(name===phase));
  $("location").textContent=where;$("step").textContent=title;
  $("hint").textContent=body;$("desc").textContent=note;
  const buttons=items.map(id=>{
    const [part,size,how,col]=parts[id];
    const btn=document.createElement("button");
    btn.className="member";btn.dataset.kind=id;
    const swatch=document.createElement("i");
    swatch.style.backgroundColor=col;
    const cap=document.createElement("b"),value=document.createElement("span"),label=document.createElement("small");
    cap.textContent=part;value.textContent=size;label.textContent=how;
    btn.append(swatch,cap,value,label);
    btn.addEventListener("click",()=>{solo=solo===id?"":id;refresh()});
    return btn;
  });
  $("stageItems").replaceChildren(...buttons);
  if(phase==="photo"){
    $("turn").value=0;$("tilt").value=90;$("z").value=0;
  }else reset();
  refresh();
}
function reset(){
  solo="";$("turn").value=24;$("tilt").value=27;$("z").value=17;refresh();
}
for(const k of Object.keys(stories))$(k).onclick=()=>stage(k);
for(const id of ["turn","z","tilt"])$(id).oninput=refresh;
$("all").onclick=()=>{solo="";refresh()};
$("home").onclick=()=>{labels=true;stage(phase)};
$("guides").onclick=()=>{labels=!labels;refresh()};
$("plan").onclick=()=>{$("turn").value=0;$("tilt").value=90;refresh()};
$("close").onclick=()=>{$("z").value=0;refresh()};
$("explode").onclick=()=>{
  if(+$("tilt").value>78)$("tilt").value=27;
  $("z").value=17;refresh();
};
view.addEventListener("pointerdown",ev=>{
  if(!ev.isPrimary||ev.button!==0)return;
  view.setPointerCapture(ev.pointerId);
  drag={x:ev.clientX,turn:+$("turn").value,id:ev.pointerId};
});
view.addEventListener("pointermove",ev=>{
  if(!drag||drag.id!==ev.pointerId)return;
  const deg=drag.turn+(ev.clientX-drag.x)*240/view.clientWidth;
  $("turn").value=Math.round(((deg+180)%360+360)%360-180);
  refresh();
});
for(const end of ["pointerup","pointercancel","lostpointercapture"])view.addEventListener(end,e=>{
  if(drag&&drag.id===e.pointerId){drag=null;refresh()}
});
window.addEventListener("beforeprint",paint);
new ResizeObserver(refresh).observe(view);
stage("mark");
