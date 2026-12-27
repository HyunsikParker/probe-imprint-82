/* Geometry in this module uses millimetres on the contact face, with Y up.
   Pixel coordinates start at the upper left. Pixel centres are (i+.5,j+.5). */
const Imprint = (() => {
  "use strict";
  const length = (p, q) => Math.hypot(p[0]-q[0],p[1]-q[1]);
  const mid = a => {
    const v = a.slice().sort((a,b)=>a-b);
    return (v[(v.length-1)>>1]+v[v.length>>1])/2;
  };
  function matrix(a,b) {
    const M = [];
    for (let i=0;i<4;i++) {
      const [x,y] = a[i], [u,v] = b[i];
      M.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);
    }
    for (let i=0;i<8;i++) {
      let r=i;
      for (let j=i+1;j<8;j++) if (Math.abs(M[j][i])>Math.abs(M[r][i])) r=j;
      [M[r],M[i]]=[M[i],M[r]];
      const w=M[i][i];
      if (!Number.isFinite(w)||Math.abs(w)<1e-10) throw Error("Check the order of the four corner holes.");
      for (let k=8;k>=i;k--) M[i][k]/=w;
      for (let j=0;j<8;j++) if(j!==i) {
        const s=M[j][i];
        for (let k=i;k<9;k++) M[j][k]-=s*M[i][k];
      }
    }
    return M.map(t=>t[8]);
  }
  function project(t,p) {
    const [x,y]=p;
    const d=t[6]*x+t[7]*y+1;
    if (!Number.isFinite(d)||d<1e-7) throw Error("The four corners do not describe a flat gauge.");
    return [(t[0]*x+t[1]*y+t[2])/d,(t[3]*x+t[4]*y+t[5])/d];
  }
  function scales(t,p) {
    const q=project(t,p);
    const r=project(t,[p[0]+1,p[1]]), s=project(t,[p[0],p[1]+1]);
    const x=r[0]-q[0],y=r[1]-q[1],u=s[0]-q[0],v=s[1]-q[1];
    const ab=Math.hypot(x+v,u-y),cd=Math.hypot(x-v,u+y);
    return [Math.abs(ab-cd)/2,(ab+cd)/2];
  }
  function verifyLayout(cfg,rows) {
    if (!Array.isArray(rows)||!rows.length||rows.length>90) throw Error("Use 1 to 90 target rows.");
    let labels=new Set();
    for (let i=0;i<rows.length;i++) {
      const [id,x,y,d]=rows[i];
      if (!/^[A-Za-z][A-Za-z0-9_.-]{0,23}$/.test(id)||labels.has(id)||rows[i].length!==4)
        throw Error("Each target needs a unique short label starting with a letter. Check row "+(i+2)+".");
      labels.add(id);
      if (![x,y,d].every(Number.isFinite)||d<.6||d>4) throw Error(id+": pad diameter must be 0.6 to 4 mm.");
      if (x<18||x>64||y<15||y>39) throw Error(id+": centre outside the gauge window. Use x 18–64 and y 15–39 mm.");
      for(let k=0;k<i;k++) if(length([x,y],rows[k].slice(1))<5.5)
        throw Error(id+" is too close to "+rows[k][0]+". Allow 5.5 mm between targets.");
    }
    return rows;
  }
  function parse(cfg,s) {
    if (s.length>16000) throw Error("The target list is too long.");
    const fields=s.replace(/^\uFEFF/,"").trim().split(/\r?\n/);
    if (fields.shift().trim()!=="id,x_mm,y_mm,pad_diameter_mm")
      throw Error("Start with id,x_mm,y_mm,pad_diameter_mm as in sample.csv.");
    return verifyLayout(cfg,fields.map(row=>{
      const [id,...v]=row.split(",").map(t=>t.trim());
      return [id,...v.map(t=>/^\d+(\.\d+)?$/.test(t)?Number(t):NaN)];
    }));
  }
  function grayscale(w,h,bytes) {
    if (w<64||h<64||w*h>24000000||bytes.length!==4*w*h) throw Error("Use a photo up to 24 megapixels.");
    const data=new Uint8Array(w*h);
    for(let i=0;i<data.length;i++) {
      const j=i*4; data[i]=Math.round(255-(255-((77*bytes[j]+150*bytes[j+1]+29*bytes[j+2])/256))*bytes[j+3]/255);
    }
    return {w,h,data};
  }
  // Local threshold, then one connected component. Two plausible dots are
  // ambiguous even if one is closer to the nominal pad.
  function findDot(photo,point,scale,type) {
    const {w,h,data}=photo;
    const params={corner:[3.2,1.7,3.35,1.75],check:[2.65,.96,2.1,1.1],
      paper:[2.8,.5,2.5,1.38],pad:[2.6,.17,1.44,2.12]}[type];
    const [span,dMin,dMax,drift]=params;
    const r=Math.ceil(span*scale),n=2*r+1;
    const x0=Math.floor(point[0])-r, y0=Math.floor(point[1])-r;
    if (r>450||r<5||x0<0||x0+n>w||y0<0||y0+n>h) return {error:"Outside photo"};
    const hist=new Uint32Array(256),patch=new Uint8Array(n*n);
    let z=0;
    for(let v=0;v<n;v++) for(let u=0;u<n;u++){
      let value=data[(y0+v)*w+x0+u];hist[value]++;patch[z++]=value;
    }
    let bg=0,num=0;
    while(bg<255 && (num+=hist[bg])<n*n*.73)bg++;
    if (bg<82) return {error:"Field too dark"};
    const floor=bg*.63;
    const buf=new Int32Array(n*n);
    const blobs=[];
    for(let k=0;k<patch.length;k++) {
      if(patch[k]>floor)continue;
      let count=1,sx=0,sy=0,weight=0,left=n,top=n,right=0,bottom=0;
      buf[0]=k;
      // Mark visited sites by raising the sample above the threshold.
      patch[k]=255;
      const push=(idx)=>{if(patch[idx]<=floor){buf[count++]=idx;patch[idx]=255;}};
      for(let t=0;t<count;t++){
        const idx=buf[t], u=idx%n,v=(idx-u)/n;
        const density=bg-data[(y0+v)*w+(x0+u)];
        weight+=density;sx+=(u+.5)*density;sy+=(v+.5)*density;
        left=Math.min(left,u);right=Math.max(right,u);
        top=Math.min(top,v);bottom=Math.max(bottom,v);
        if(u>0)push(idx-1);
        if(u+1<n)push(idx+1);
        if(v>0)push(idx-n);
        if(v+1<n)push(idx+n);
      }
      const center=[x0+sx/weight,y0+sy/weight];
      const diameter=Math.sqrt(4*count/Math.PI)/scale;
      const aspect=(bottom-top+1)/(right-left+1);
      if(count<4||diameter<dMin||length(center,point)>drift*scale)continue;
      const irregular=diameter>dMax||aspect>2.3||aspect<.43||left===0||top===0||right===n-1||bottom===n-1||
        count/((right-left+1)*(bottom-top+1))<.39;
      blobs.push({center,diameter,irregular});
    }
    if(blobs.length>1)return {error:"Multiple marks"};
    if(!blobs.length)return {error:"No mark"};
    if(blobs[0].irregular)return {error:"Irregular mark"};
    return blobs[0];
  }
  function read(cfg,photo,clicks,layout,tip=.4,allow=.2) {
    verifyLayout(cfg,layout);
    if(!Number.isFinite(tip)||tip<.15||tip>1.2||!Number.isFinite(allow)||allow<0||allow>2)
      throw Error("Use a tip diameter from 0.15 to 1.20 mm and an extra allowance from 0 to 2 mm.");
    if(clicks.length!==4||clicks.some(p=>p.length!==2||!p.every(Number.isFinite)))
      throw Error("Select all four corner holes in order.");
    const fixed=cfg.outer.map(row=>row.slice(1));
    for(let i=0;i<4;i++){
      const [x,y]=clicks[i], [u,v]=clicks[(i+1)%4], [a,b]=clicks[(i+2)%4];
      if ((u-x)*(b-v)-(v-y)*(a-u)<=0) throw Error("Mirrored photo or wrong corner order. Use A, B, C, D clockwise from the clipped corner.");
    }
    function getScale(t,p) {
      const [min,max]=scales(t,p);
      if(min<8||max>100||max/min>1.35)throw Error("Retake the photo square to the gauge. Fill the frame and resolve at least 8 pixels per mm.");
      return (min+max)/2;
    }
    const first=matrix(fixed,clicks);
    const anchors=clicks.map((point,i)=>{
      const dot=findDot(photo,point,getScale(first,fixed[i]),"corner");
      if(dot.error)throw Error(cfg.outer[i][0]+": "+dot.error+". Click the centre of each large corner hole.");
      return dot.center;
    });
    const fwd=matrix(fixed,anchors),inv=matrix(anchors,fixed);
    const samples=fixed.map(p=>getScale(fwd,p));
    const density=Math.min(...samples);
    if (Math.max(...samples)>1.40*density) throw Error("The photo has too much perspective. Hold the camera parallel to the carrier.");
    function measure(row,type) {
      const [id,x,y,d]=row;
      const ref=[x,y], aim=project(fwd,ref);
      const dot=findDot(photo,aim,getScale(fwd,ref),type);
      if(dot.error)return {id,ref,d,aim,error:dot.error};
      const got=project(inv,dot.center);
      const dx=got[0]-x,dy=got[1]-y;
      return {id,ref,d,aim,got,px:dot.center,dx,dy,offset:Math.hypot(dx,dy),size:dot.diameter};
    }
    const controls=cfg.checks.map(q=>measure(q,"check"));
    const witnesses=cfg.paper_marks.map(q=>measure(q,"paper"));
    const check=Math.max(...controls.map(t=>t.offset??0));
    const shift=Math.max(...witnesses.map(t=>t.offset??0));
    let fault="";
    for (const t of controls.concat(witnesses)) if(t.error&&!fault)fault=t.id+": "+t.error+". Check the marker pattern and retake the photo.";
    if (!fault&&check>.18)fault="Check holes disagree by "+check.toFixed(2)+" mm. Inspect the gauge and retake the photo.";
    if (!fault&&shift>.30)fault="Paper mark offset: "+shift.toFixed(2)+" mm. Check the stencil and tape, then repeat the impression.";
    const budget=allow+check+shift+1.2/density;
    const pads=layout.map(row=>{
      const p=measure(row,"pad");
      if(fault)return {...p,status:"blocked"};
      if(p.error)return {...p,status:"unread"};
      const margin=(p.d-tip)/2-p.offset;
      return {...p,margin,status:margin>budget?"inside":margin< -budget?"overhang":"border"};
    });
    const seen=pads.filter(q=>!q.error);
    const drift=seen.length>=4&&!fault?[mid(seen.map(p=>p.dx)),mid(seen.map(p=>p.dy))]:null;
    for (const p of seen) if (drift) p.residual=length([p.dx,p.dy],drift);
    const counts={inside:0,border:0,overhang:0,unread:0,blocked:0};
    for (const item of pads) counts[item.status]++;
    return {fwd,inv,anchors,density,check,shift,fault,budget,allow,tip,pads,controls,witnesses,counts,drift};
  }
  return {read,parse,matrix,project,findDot,grayscale,verifyLayout,scales};
})();
if (typeof module!=="undefined"&&module.exports) module.exports=Imprint;
