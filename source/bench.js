/* Test images are generated in memory. The forward map is independent of the reader. */
const GaugeSamples = (() => {
  "use strict";
  function random32(seed) {
    let v=seed|0;
    return () => {v^=v<<13;v^=v>>>17;v^=v<<5;return (v>>>0)/4294967296;};
  }
  function make(config,seed=57,kind="shift",rows=config.layout,regime="trial") {
    const rnd=random32(seed), uni=(a,b)=>a+(b-a)*rnd();
    const scale=uni(10.8,14.0),theta=uni(-.105,.105),phi=uni(-.03,.03);
    const ax=uni(-.0013,.0013),ay=uni(-.0013,.0013);
    const kx=scale*Math.cos(theta), ky=scale*Math.sin(theta), aspect=uni(.945,1.03);
    const w=1440,h=1000, px=uni(700,740),py=uni(481,519);
    const bend=regime==="shifted"?uni(-.0017,.0017):0;
    const map=(x,y)=>{
      const u=x-41,v=27-y;
      let z=1+ax*u+ay*v;
      z/=1+bend*(u*u+v*v)/1600;
      return [px+(kx*u+(phi*kx-ky)*v)/z,py+(ky*u+aspect*kx*v)/z];
    };
    const paper=kind==="slip"?[.57,-.41]:[uni(-.04,.04),uni(-.04,.04)];
    const drift=[uni(.04,.21),uni(-.18,.14)];
    const data=new Uint8Array(w*h);
    const field=uni(176,236);
    for(let v=0;v<h;v++) data.fill(Math.round(field*(.86+.13*v/h)),v*w,(v+1)*w);
    function dot(x,y,dia,ink=38) {
      const [cx,cy]=map(x,y);
      const [ux,uy]=map(x+1,y);
      const [vx,vy]=map(x,y+1);
      const scaleX=Math.hypot(ux-cx,uy-cy),scaleY=Math.hypot(vx-cx,vy-cy);
      const size=Math.ceil(Math.max(scaleX,scaleY)*dia*.65+3);
      const rim=regime==="shifted"?uni(.7,1.8):.8;
      for(let v=Math.floor(cy)-size;v<cy+size;v++)for(let u=Math.floor(cx)-size;u<cx+size;u++) {
        const i=v*w+u;
        let r=Math.hypot((u+.5-cx)/scaleX,(v+.5-cy)/scaleY);
        const opacity=Math.max(0,Math.min(1,(dia*.5-r)*scale/rim+.5));
        data[i]=Math.max(0,Math.min(255,Math.round((1-opacity)*data[i]+opacity*ink+uni(-9,9))));
      }
    }
    for(const [,x,y]of config.outer)dot(x,y,config.outer_dia);
    for(const [id,x,y]of config.checks)if(!(kind==="lost"&&id==="G"))dot(x+(kind==="bow"&&id==="F"?.45:0),y,config.check_dia);
    for(const [,x,y]of config.paper_marks)dot(x+paper[0],y+paper[1],uni(1.2,1.7),uni(18,67));
    const truth=[];
    rows.forEach(([id,x,y,d],i)=>{
      const ang=uni(0,2*Math.PI), r=uni(.02,.11);
      let dx=drift[0]+r*Math.cos(ang),dy=drift[1]+r*Math.sin(ang);
      if(kind!=="flat"&&i===2){dx=1.41;dy=.17;}
      if(kind!=="flat"&&i===6){dx=.75;dy=.37;}
      const absent=(kind==="missing"&&i===5), twin=(kind==="double"&&i===4);
      if(!absent)dot(x+dx+paper[0],y+dy+paper[1],uni(.37,.69),uni(8,57));
      if(twin)dot(x-.94,y+.65,.46);
      truth.push({id,x,y,d,dx,dy,absent,twin});
    });
    let corners=config.outer.map(([,x,y])=>map(x,y));
    if(kind==="reverse")corners=corners.slice().reverse();
    if(kind==="rotated")corners=corners.slice(2).concat(corners.slice(0,2));
    const clicks=corners.map(([x,y])=>[x+uni(-4,4),y+uni(-4,4)]);
    return {photo:{w,h,data},truth,paper,drift,clicks,corners,map,rows};
  }
  return {make,random32};
})();
if (typeof module!=="undefined"&&module.exports)module.exports=GaugeSamples;
