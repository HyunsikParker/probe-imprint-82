/* Survey the space between targets. Positions are for visual review; a
   speck of dirt can look exactly like an impression. Never assign it a pin. */
const PaperSurvey = (() => {
  "use strict";
  const left=13, top=43, ppm=16, width=56*ppm, height=32*ppm, tile=2*ppm;
  const mm=(u,v)=>[left+(u+.5)/ppm,top-(v+.5)/ppm];
  function survey(photo,reading) {
    if(reading.fault)return {state:"blocked",spots:[]};
    const {data,w,h}=photo, t=reading.fwd, n=width*height;
    const inspect=()=>({state:"manual",spots:[]});
    const gray=new Uint8Array(n), mask=new Uint8Array(n);
    // Map only the inset rectangle. Tape and shadows often cover the edges.
    for(let v=0;v<height;v++) {
      const y=top-(v+.5)/ppm;
      const tx=t[1]*y+t[2],ty=t[4]*y+t[5],tz=t[7]*y+1;
      for(let u=0;u<width;u++) {
        const x=left+(u+.5)/ppm, d=t[6]*x+tz;
        const i=Math.floor((t[0]*x+tx)/d), j=Math.floor((t[3]*x+ty)/d);
        if(!(d>0&&i>=0&&i<w&&j>=0&&j<h))return inspect();
        gray[v*width+u]=data[j*w+i];
      }
    }
    // Estimate paper white in each 2 mm square to follow gradual changes in light.
    const hist=new Uint16Array(256);
    let ink=0;
    for(let y=0;y<height;y+=tile)for(let x=0;x<width;x+=tile) {
      hist.fill(0);
      for(let v=y;v<y+tile;v++)for(let u=x;u<x+tile;u++)hist[gray[v*width+u]]++;
      let b=0,sum=0;
      while(b<255&&(sum+=hist[b])<.85*tile*tile)b++;
      if(b<82)return inspect();
      for(let v=y;v<y+tile;v++)for(let u=x;u<x+tile;u++) {
        const k=v*width+u;
        if(gray[k]<b*.59){mask[k]=1;ink++;}
      }
    }
    if(ink>n*.10)return inspect();
    const queue=new Int32Array(ink),spots=[];
    let large=false;
    for(let k=0;k<n;k++) {
      if(!mask[k])continue;
      let total=1,sx=0,sy=0,lo=width,hi=0,bottom=0,roof=height;
      mask[k]=0;queue[0]=k;
      for(let r=0;r<total;r++){
        const p=queue[r],u=p%width,v=(p-u)/width;
        sx+=u;sy+=v;
        lo=Math.min(lo,u);hi=Math.max(hi,u);roof=Math.min(roof,v);bottom=Math.max(bottom,v);
        for(let j=Math.max(0,v-1);j<=Math.min(height-1,v+1);j++){
          for(let i=Math.max(0,u-1);i<=Math.min(width-1,u+1);i++) {
            const q=j*width+i;
            if(mask[q]){mask[q]=0;queue[total++]=q;}
          }
        }
      }
      if(total<10)continue;
      const [x,y]=mm(sx/total,sy/total);
      const near=(q,r)=>Math.hypot(x-q.ref[0],y-q.ref[1])<=r;
      const span=Math.max(hi-lo+1,bottom-roof+1)/ppm;
      if(span>2.6){large=true;continue;}
      if(reading.witnesses.some(q=>near(q,1.6)))continue;
      if(reading.pads.some(q=>near(q,2.2)))continue;
      if(span>1.6||lo===0||roof===0||hi===width-1||bottom===height-1){
        large=true;continue;
      }
      spots.push({x,y,span});
      if(spots.length>12)return inspect();
    }
    return {state:large?"manual":spots.length?"inspect":"none",spots};
  }
  return {survey};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=PaperSurvey;
