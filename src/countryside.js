// All coordinates are metres.  The negative-Z bank faces the mountain.
function makeTreeAtlas() {
  const atlas = document.createElement('canvas');
  atlas.width = 1024; atlas.height = 1024;
  const ctx = atlas.getContext('2d');
  const W = 256, H = 512;
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  const ramps = [
    ['#4e4c2f','#86733a','#b49445','#d2b45e','#ead387'],
    ['#474a34','#78743b','#999348','#b9a653','#d9c77c'],
    ['#424334','#775e37','#a07a41','#c59651','#dfbc77'],
    ['#444631','#74683c','#9e8541','#c0a34f','#ddc472'],
    ['#202d29','#314234','#4a5740','#606545','#8b845a'],
    ['#22312f','#35493d','#4c6050','#687664','#89917b'],
    ['#514336','#805437','#a0643d','#c3804c','#e2a46b'],
    ['#595444','#7b7351','#9f915e','#baa672','#dbca9a']
  ];
  function palette(stops) {
    const rgb = stops.map(s => [1,3,5].map(i => parseInt(s.slice(i,i+2),16)));
    return Array.from({length:64}, (_, i) => {
      const k = i * (rgb.length - 1) / 63, a = Math.min(rgb.length-2, k|0), t = k-a;
      return 'rgb('+rgb[a].map((n,j)=>Math.round(n+(rgb[a+1][j]-n)*t)).join(',')+')';
    });
  }
  for (let species = 0; species < 8; species++) {
    const r = random(310379 + species * 37591);
    const range = (a,b) => a+(b-a)*r();
    const colors = palette(ramps[species]);
    const tint = v => colors[Math.max(0,Math.min(63, (v * 63)|0))];
    ctx.save();
    ctx.translate((species % 4) * W, (species >> 2) * H);
    ctx.beginPath(); ctx.rect(2, 2, W-4, H-3); ctx.clip();
    const line = (x1,y1,x2,y2,width,color) => {
      ctx.strokeStyle=color; ctx.lineWidth=width; ctx.beginPath();
      ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
    };
    const taper = (p,q,a,b,c) => {
      const dx=q[0]-p[0], dy=q[1]-p[1], inv=1/(Math.hypot(dx,dy)||1);
      const ux=-dy*inv*.5, uy=dx*inv*.5;
      ctx.fillStyle=c;
      ctx.beginPath(); ctx.moveTo(p[0]+a*ux,p[1]+a*uy);
      ctx.lineTo(q[0]+b*ux,q[1]+b*uy); ctx.lineTo(q[0]-b*ux,q[1]-b*uy);
      ctx.lineTo(p[0]-a*ux,p[1]-a*uy); ctx.closePath(); ctx.fill();
    };
    if (species === 7) {
      // Japanese silver grass. Light catches individual seed awns.
      for (let i=0;i<125;i++) {
        const base = range(79,173), h=range(92,440), lean=range(-100,100);
        const x=base+lean*.83, y=508-h*.72, tipx=x+lean*.35, tipy=y+range(12,97);
        ctx.strokeStyle=tint(range(.12,.76));
        ctx.lineWidth=range(1.0,2.9); ctx.beginPath();ctx.moveTo(base,509);
        ctx.quadraticCurveTo(base+lean*.55,505-h*.84,tipx,tipy);ctx.stroke();
      }
      for (let i=0;i<34;i++) {
        const base=range(88,165), h=range(245,455), lean=range(-81,80);
        const x=base+lean*.74,y=509-h, endx=x+lean*.41+range(-4,18), endy=y+range(-28,9);
        ctx.strokeStyle=tint(range(.40,.7));ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(base,509);
        ctx.quadraticCurveTo(base+lean*.25,509-h*.76,x,y);ctx.stroke();
        for(let j=0;j<31;j++){
          const t=r(), px=x+(endx-x)*t, py=y+(endy-y)*t-Math.sin(t*Math.PI)*7;
          const spread=(1-t*.65)*range(3,13);
          line(px,py,px+range(-1,1)*spread+4,py-range(4,15),range(.65,1.45),tint(range(.66,1)));
        }
      }
    } else if (species===0 || species===1 || species===6) {
      const birch=species!==6;
      const wood=[], leaves=[], knots=[], trunks=[];
      const stems=species===0 ? [[122,490,18,1],[139,333,-30,.63]] :
        species===1 ? [[133,482,-16,1],[121,394,42,.62]] : [[126,470,8,1],[130,356,-24,.74]];
      function twig(p, dx, dy, width, level, side, factor) {
        const q=[p[0]+dx,p[1]+dy];
        wood.push([p,q,width,Math.max(.38,width*.56)]);
        if(level<2 || (level===2 && r()<.45)) {
          const n=level===0 ? 1 : 2;
          for(let k=0;k<n;k++){
            const t=range(.25,1);
            leaves.push([p[0]+dx*t,p[1]+dy*t,
              range(3.6,7.3)*factor,range(6.2,12.4)*factor,range(.16,.78)]);
          }
        }
        if(level===0) return;
        const l=Math.hypot(dx,dy), angle=Math.atan2(dx,-dy), keep=range(.59,.73);
        for(let k=0;k<2;k++){
          let a=angle+(k?1:-1)*range(.26,.71);
          if (level===1 && birch) a+=side*.25;
          const len=l*keep*range(.75,1.08);
          twig(q,Math.sin(a)*len,-Math.cos(a)*len,width*.59,level-1,side,factor);
        }
      }
      for(const [base,height,lean,scale] of stems) {
        const phase=range(0,6), sway=range(2,5);
        const trunkPoint=(t)=>[base+lean*(t*.4+t*t*.6)+sway*t*Math.sin(t*9+phase),
                               508-height*t];
        const radius=birch?7.7:10.4;
        for(let i=0;i<29;i++) {
          const t=i/29;
          trunks.push([trunkPoint(t),trunkPoint((i+1)/29),(.30+radius*(1-t))*scale,
            (.30+radius*(1-(i+1)/29))*scale,t]);
        }
        if(birch) for(let i=0;i<108*scale;i++){
          const t=r(), p=trunkPoint(t), rad=(.30+radius*(1-t))*scale;
          knots.push([p[0]+range(-.25,.25)*rad,p[1],rad*range(.12,.72),range(.45,1.5)]);
        }
        const count=Math.round((birch?68:59)*scale);
        for(let i=0;i<count;i++) {
          const t=.20+.784*((i+r())/count), p=trunkPoint(t);
          const azimuth=phase+i*2.39996+range(-.32,.32);
          const side=Math.cos(azimuth)<0?-1:1, u=(t-.20)/.79;
          const envelope=(.38+.62*Math.pow(Math.sin(Math.PI*Math.pow(u,.82)),.64)) *
            Math.min(1,(1-u)*4.2+.1);
          // The spiral places some twigs in front of the trunk. Foreshortening
          // those branches keeps the silver birch's inner crown naturally open.
          const foreshorten=.13+.87*Math.abs(Math.cos(azimuth));
          const dx=side*range(22,55)*envelope*foreshorten*(birch?1:1.15)*Math.sqrt(scale);
          const dy=-range(18,48)*Math.sqrt(scale)*(.64+.36*envelope)+7*Math.sin(azimuth);
          twig(p,dx,dy,range(1.3,3.0)*scale*(1-t*.48),3,side,Math.sqrt(scale));
        }
      }
      let minX=Infinity,maxX=-Infinity,minY=999;
      for(const s of leaves){ minX=Math.min(minX,s[0]-s[2]*1.4);maxX=Math.max(maxX,s[0]+s[2]*1.4);minY=Math.min(minY,s[1]-s[3]*1.2); }
      const sx=234/(maxX-minX), sy=488/(508-minY);
      ctx.translate(11-minX*sx,508-508*sy);ctx.scale(sx,sy);
      const drawLeaves=(front)=>{
        for(const [x,y,rx,ry,depth] of leaves) {
          if((depth>.53)!==front) continue;
          const illum=.048 + .37*(1-(x-minX)/(maxX-minX))+
            .16*(1-(y-minY)/(508-minY)) + (depth-.16)*.36;
          const count=birch?21:29, acc=range(-.12,.12);
          for(let j=0;j<count;j++){
            const phi=range(0,Math.PI*2), dist=Math.sqrt(r()),
              px=x+Math.cos(phi)*dist*rx, py=y+Math.sin(phi)*dist*ry;
            const size=range(.75,birch?2.05:2.25);
            ctx.fillStyle=tint(illum+acc+range(-.15,.32)-.11*Math.sin(phi)*dist);
            ctx.beginPath();ctx.ellipse(px,py,size,size*range(.60,1.23),range(-1.3,1.3),0,Math.PI*2);ctx.fill();
          }
        }
      };
      drawLeaves(false);
      for(const s of wood) taper(s[0],s[1],s[2],s[3],birch?'#5e5945':'#685641');
      for(const [p,q,a,b,t] of trunks) {
        taper(p,q,a,b,birch?'#736f5e':'#6b5740');
        taper([p[0]-a*.15,p[1]],[q[0]-b*.15,q[1]],a*.59,b*.59,
          birch ? (t<.11?'#a09a83':'#d1c7a6') : '#8d7554');
      }
      ctx.fillStyle='#57594b';
      for(const [x,y,w,h] of knots) ctx.fillRect(x-w/2,y,w,h);
      drawLeaves(true);
    } else {
      const larch=species===2 || species===3, top=17, bottom=larch?429:474;
      const tx = y => 129+Math.sin(y*.012+.4)*2.7+(508-y)*.009*(species%2?1:-1);
      for(let k=0;k<33;k++){
        const y=top+(508-top)*k/33, yy=top+(508-top)*(k+1)/33;
        taper([tx(y),y],[tx(yy),yy],.5+k*.16,.66+k*.16,'#665c47');
        line(tx(y)-k*.043,y,tx(yy)-k*.044,yy,Math.max(.45,k*.044),'#9a8767');
      }
      // Thin hanging branchlets interrupt each whorl. Both branch spacing and
      // the upward turn of individual tips vary across the crown.
      const count=larch?105:154;
      for(let i=count-1;i>=0;i--) {
        const t=(i+r()*.82)/count, y=top+t*(bottom-top);
        const side=(i%2?1:-1), envelope=Math.pow(t,.78)*(1-.28*Math.max(0,(t-.65)/.35));
        const len=(12+112*envelope)*range(.67,1.02);
        const droop=range(-8,16)+13*t, lift=range(7,23)*(larch?1:.69);
        const cx=tx(y), phase=range(0,6.28);
        function point(u) {
          return [cx+side*len*u,y+droop*u-lift*u*u+Math.sin(u*Math.PI)*range(.8,2.5)];
        }
        const end=point(1);
        ctx.strokeStyle=tint(.10+range(.02,.14));ctx.lineWidth=.8+1.4*t;
        ctx.beginPath();ctx.moveTo(cx,y);ctx.quadraticCurveTo(cx+side*len*.66,y+droop*.73,end[0],end[1]);ctx.stroke();
        const n=Math.round(7+len*.31); 
        for(let j=0;j<n;j++) {
          const u=(j+r())/n, q=point(u), plume=(1-u*.61)*(.32+.68*t);
          const fall=range(6,31)*plume, towards=side*range(1.7,9.8);
          const illum=.18+.15*(1-t)+.11*(side===-1)+.18*u+range(-.15,.14);
          const strand=larch?5:7;
          for(let m=0;m<strand;m++) {
            const v=m/strand, bx=q[0]+towards*v, by=q[1]+fall*v;
            const needle=(1-v*.7)*range(2.0,8.1);
            line(bx-1.45,by,bx+towards*.54,by+needle,range(.82,1.8),tint(illum+range(-.01,.18)));
            if(larch || r()<.62) line(bx,by,bx-side*range(.9,4.3),by-range(1.3,5.3),range(.64,1.45),tint(illum+range(.04,.28)));
          }
          if (r()<.28) line(q[0],q[1],q[0]+side*3.4,q[1]-4.6,1,tint(illum+.29));
        }
        if(i<9) line(cx,y,cx+Math.sin(phase)*5,y-7,1,tint(.54));
      }
    }
    ctx.restore();
  }
  // A mature stand has several canopy layers and very few views through to
  // the sky. Two cells retain that depth at distances where single branches
  // occupy less than a display pixel. All source silhouettes are the trees
  // just grown above, including the irregular lower boughs and fine bark.
  const groveSources=Array.from({length:7},(_,id)=>{
    const tile=document.createElement('canvas');tile.width=72;tile.height=192;
    tile.getContext('2d').drawImage(atlas,(id%4)*W,(id>>2)*H,W,H,0,0,tile.width,tile.height);
    return tile;
  });
  for(const target of [3,5]){
    const mixed=target===3, r=random(mixed?13971:86137);
    const card=document.createElement('canvas');card.width=384;card.height=512;
    const c=card.getContext('2d'),wide=card.width;
    const ratio=mixed?3.35:4.10;
    const crest=u=>Math.pow(Math.max(0,Math.sin(Math.PI*u)),.39)*
      (.83+.13*Math.sin(u*8.8+(mixed?.75:2.5))+.11*Math.sin(u*18.0+.2));
    function drawTree(u,base,h,id,brightness) {
      const cw=h*(id===4||id===5?.50: id===2||id===3?.47:.65)*(wide/512)/ratio*(.79+.52*r());
      c.drawImage(groveSources[id],u*wide-cw*.5,base-h,cw,h);
      if(brightness<.55 && r()<.24){
        const b=h*.30;
        c.drawImage(groveSources[id],u*wide-cw*.40,base-b,cw*.84,b);
      }
    }
    for(let layer=0;layer<5;layer++){
      const count=[29,34,36,35,28][layer],base=431+layer*17;
      for(let n=0;n<count;n++){
        const u=.022+.956*(n+r()*.94)/count;
        const shape=crest(u);
        const h=(90+337*shape)*(.68+.43*r())*[.96,1.03,.88,.69,.38][layer];
        const pick=r();let id;
        if(mixed)id=pick<.49?4:pick<.68?5:pick<.83?2:pick<.91?3:pick<.96?1:6;
        else id=pick<.66?4:pick<.92?5:pick<.965?3:pick<.988?1:6;
        drawTree(u,base+(r()-.5)*29,h,id,r());
      }
      // Ambient shade between decks connects neighbouring crowns. Texture
      // outside the already occupied canopy remains transparent.
      if(layer===1||layer===3){
        c.globalCompositeOperation='source-atop';
        c.fillStyle=layer===1?'rgba(29,47,39,.30)':'rgba(40,50,36,.17)';
        c.fillRect(0,0,wide,512);c.globalCompositeOperation='source-over';
      }
    }
    const tx=(target%4)*W,ty=(target>>2)*H;
    ctx.clearRect(tx,ty,W,H);ctx.drawImage(card,tx+1,ty+1,W-2,H-2);
  }
  return atlas;
}

function buildCountryside(g) {
  const pi=Math.PI, sin=Math.sin, cos=Math.cos;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function smooth(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
  let state=0x76e982ab;
  function rnd(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
  const range=(a,b)=>a+(b-a)*rnd();
  function hash(a,b,c=0){
    let h=(Math.imul(a|0,1597334677)^Math.imul(b|0,3812015801)^Math.imul(c|0,2798796415))|0;
    h=Math.imul(h^(h>>>16),0x27d4eb2d);return ((h^(h>>>15))>>>0)/4294967296;
  }
  // A gently indented glacial basin. A single horizontal water surface
  // intersects the continuous ground and exposes the coves and islands.
  const waterY=-14, lakeA=-690, lakeB=1650;
  function lake(x){
    const u=(x-(lakeA+lakeB)*.5)/((lakeB-lakeA)*.5);
    const envelope=Math.sqrt(Math.max(0,1-u*u));
    const mid=171+36*sin(.0045*x-.53)+15*sin(.0103*x+.44)+7*sin(.021*x+1.0);
    const width=108*envelope*(.98+.14*sin(.0067*x+.7)+.064*sin(.022*x+.13));
    return [mid-width,mid+width];
  }
  function shoreDistance(x,d,s){
    if(s>0) return 1000;
    const l=lake(x), outside=Math.max(0,lakeA-x,x-lakeB);
    return Math.max(l[0]-d,d-l[1])+outside*.76;
  }
  function ground(x,d,s){
    const n=.63*sin(x*.0102+d*.015*s)+.37*sin(x*.0181-d*.023+1.9);
    const roll= .55*sin(x*.0043-d*.009*s)+.32*sin(x*.0101+d*.0133)+.2*sin(x*.025+d*.033);
    let h=-1.02-smooth(2.15,7.8,d)*(3.56+.62*n) -
      smooth(8,115,d)*(4.7+3.0*roll) + smooth(100,294,d)*(.8+1.5*n);
    h+= smooth(185,765,d)*(27+17*sin(x*.0032+d*.007)+8*sin(x*.0071-d*.012*s)+5*n);
    h+=smooth(290,490,d)*(6*cos(x*.0064+d*.016));
    const sh=shoreDistance(x,d,s);
    if(sh<67) {
      const bed=waterY+Math.max(-6.9,sh*(.20+.05*n))+(.28*n+.18*sin(x*.05+d*.046));
      h=h+(bed-h)*(1-smooth(4,67,sh))*smooth(6,22,d);
    }
    return h;
  }
  function islet(x,d){
    // Two glacial gravel spits, one long and low, one crowned with larch.
    const k1=Math.pow((x-720)/95,2)+Math.pow((d-174-.085*(x-720))/14,2);
    const k2=Math.pow((x-1040)/48,2)+Math.pow((d-172+.07*(x-1040))/11,2);
    return Math.min(k1,k2);
  }
  function height(x,d,s){
    const h=ground(x,d,s);
    if(s<0 && x>590 && x<1120 && d>110 && d<245){
      const q=islet(x,d);
      if(q<4) return Math.max(h,waterY+2.4-q*3.1);
    }
    return h;
  }
  const dMarks=[0,1.5,2.25,3.3,4.8,6.3,8.2,11,15,20,25,30,36,42,48,54,60,66,72,81,90,99,108,120,132,144,156,168,180,198,216,234,252,270,288,312,336,360,396,432,468,504,552,600,666,744,832,952];
  const xMin=-768,xMax=3840,dx=18,N=Math.round((xMax-xMin)/dx)+1;
  const sideData={};
  // Displace parcel corners together so neighbouring fields share a slanting headland.
  function parcelTurn(x,d,s) {
    const reach=smooth(9,30,d)*(1-smooth(79,110,d));
    const opening=smooth(180,302,x)*(1-smooth(468,580,x));
    const summit=s<0?smooth(2420,2490,x)*(1-smooth(2600,2700,x)):0;
    return reach*(opening+summit);
  }
  function warp(x,d,s){
    return [x+d*.12+Math.min(d*.034,7)*sin(d*.009+x*.0028)+parcelTurn(x,d,s)*(d-52)*.35,
      d+sin(x*.0052+d*.0047+s*.9)*Math.min(d*.07,11)];
  }
  function gridGround(x,z) {
    const s=z<0?-1:1,d=Math.abs(z), data=sideData[s];
    if(!data) return height(x,d,s);
    let u=x-d*.12,v=d;
    for(let i=0,iterations=parcelTurn(x,d,s)>0?5:2;i<iterations;i++){const q=warp(u,v,s);u+=x-q[0];v+=d-q[1];}
    const j=clamp(Math.floor((u-xMin)/dx),0,N-2);
    let lo=0,hi=dMarks.length-1;
    while(lo+1<hi){const k=(lo+hi)>>1;if(dMarks[k]<=v)lo=k;else hi=k;}
    const A=data[j][lo],B=data[j+1][lo],C=data[j+1][lo+1],D=data[j][lo+1];
    const px=x-A[0],pz=z-A[2],det=(P,Q)=>(P[0]-A[0])*(Q[2]-A[2])-(Q[0]-A[0])*(P[2]-A[2]);
    const interp=(P,Q)=>{
      const den=det(P,Q);
      const b=(px*(Q[2]-A[2])-(Q[0]-A[0])*pz)/den,
        c=((P[0]-A[0])*pz-px*(P[2]-A[2]))/den;
      return A[1]+b*(P[1]-A[1])+c*(Q[1]-A[1]);
    };
    const side=(C[0]-A[0])*pz-(C[2]-A[2])*px;
    return side*det(C,B)>=0 ? interp(C,B) : interp(D,C);
  }
  const soilStops=[[100,95,62],[112,104,68],[136,123,78],[152,133,84]];
  const greenStops=[[42,56,47],[55,69,51],[76,83,57],[103,98,64]];
  const pineStops=[[37,50,45],[42,59,51],[53,68,54],[71,78,57]];
  const shoreStops=[[94,94,63],[113,107,73],[137,121,85],[158,140,102]];
  const rgbHex=(rgb)=>'#'+rgb.map(x=>Math.round(clamp(x,0,255)).toString(16).padStart(2,'0')).join('');
  function blendRamp(stops,t){
    t=clamp(t,0,.9999)*(stops.length-1);
    const k=t|0;
    return rgbHex(stops[k].map((v,j)=>v+(stops[k+1][j]-v)*(t-k)));
  }
  function woods(x,d,s){
    const coast=s<0&&x>lakeA&&x<lakeB?lake(x)[1]:s<0?164:140;
    const y=d-coast;
    const folds=.25*sin(x*.0107+d*.017)+.19*sin(x*.0201-d*.0137)+.12*sin(x*.047+d*.028);
    // Beyond the near-bank hayfields, woods return on a sequence of folds.
    // Meadows and broad notches in different planes keep their outlines open.
    return .47+folds+smooth(112,310,y)*.23+.13*sin(.014*x+.027*y);
  }
  function groundColor(P,s){
    const x=P[0],d=Math.abs(P[2]);
    const t=.47+.19*sin(.026*x+d*.021)+.12*sin(x*.063-d*.047)+.11*sin(.063*d+x*.043);
    const coast=shoreDistance(x,d,s);
    const stops=coast<7 ? shoreStops : (d>280 || (x>1510&&x<2250&&d>64)) ? (woods(x,d,s)>.54?pineStops:greenStops):soilStops;
    return blendRamp(stops,t);
  }
  const crops=['#c3a35a','#b39a59','#c5a75c','#ad9259','#b69c5c','#d0ac64','#a18955','#b59a65','#bb9d55','#c7a762','#a4975e','#c0a167'];
  const harvested=['#ac8d61','#b49969','#a78960','#aa9169','#b2966b','#ba9c6e'];
  function fieldInfo(row,band,s,d,x) {
    const h=hash(row,band,s+3), mixed=hash(row*3-11,band+15,s+8);
    const turn=parcelTurn(x,d,s), summit=x>2300;
    const isHarvest=turn>.48 ? (summit ? band%2===1 : (row+band)%3!==0) : h>.66;
    const colors=isHarvest?harvested:crops;
    const color=colors[(mixed*colors.length)|0];
    // Parcel families follow similar orientations. Adjacent owners leave the
    // occasional plot turned across the valley for a fan of oblique furrows.
    const oldAngle=.30+.16*sin(row*.34+s)+.16*(h-.5)+(mixed>.65?.86:0);
    const target=summit ? (band%2===1?-.62:.51) : (s<0?-.43:.76)+.09*sin(row);
    const angle=oldAngle+(target-oldAngle)*turn;
    return {color,mat:isHarvest?11:13,angle,id:(row*173+band)*3+s};
  }
  function tileGround(P,Q,R,S,s,colorMap) {
    if(g.vtri){
      g.vtri(P,Q,R,colorMap(P),colorMap(Q),colorMap(R),10);
      g.vtri(P,R,S,colorMap(P),colorMap(R),colorMap(S),10);
    } else g.quad(P,Q,R,S,colorMap(P),10);
  }
  function rowUV(p,angle){
    const ca=cos(angle),sa=sin(angle);
    return [-p[0]*sa+p[2]*ca,p[0]*ca+p[2]*sa];
  }
  function flatStrip(A,B,C,D,t0,t1,color) {
    const lerp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+.028,p[2]+(q[2]-p[2])*t];
    g.quad(lerp(A,D,t0),lerp(B,C,t0),lerp(B,C,t1),lerp(A,D,t1),color,10);
  }
  const bridgeX=1330, bridgeZ=trackLane(bridgeX,1);
  const waterways=[
    {side:1, x:bridgeX, near:15, far:116, centre:bridgeZ, skew:.64, width:2.05, depth:.94,
      bank:'#897953', bed:'#535e54'},
    {side:-1, x:412, near:23, far:76, centre:49, skew:1.12, width:1.32, depth:.46,
      bank:'#8e7950', bed:'#625a44'}
  ];
  // Split each original ground triangle at the two banks and the bed. All cut
  // vertices interpolate the original face, so adjacent parcels meet exactly.
  function cutField(points, field, channel) {
    const cross=p=>{
      const d=Math.abs(p[2]), along=d-channel.centre;
      return p[0]-channel.x-along*channel.skew-2.1*sin(along*.09);
    };
    const strength=p=>smooth(channel.near,channel.near+8,Math.abs(p[2]))*
      (1-smooth(channel.far-12,channel.far,Math.abs(p[2])));
    const clip=(poly,edge,keepHigh)=>{
      const result=[];
      if(!poly.length)return result;
      let a=poly[poly.length-1];
      for(const b of poly){
        if((a[3]>edge)!==(b[3]>edge)){
          const f=(edge-a[3])/(b[3]-a[3]);
          result.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2]),edge]);
        }
        if(keepHigh?b[3]>=edge:b[3]<=edge)result.push(b);
        a=b;
      }
      return result;
    };
    const w=channel.width, bounds=[-w,-w*.36,w*.36,w];
    for(const indices of [[0,1,2],[0,2,3]]){
      const tri=indices.map(i=>[...points[i],cross(points[i])]);
      for(let band=0;band<=bounds.length;band++){
        let poly=tri;
        if(band>0)poly=clip(poly,bounds[band-1],true);
        if(band<bounds.length)poly=clip(poly,bounds[band],false);
        if(poly.length<3)continue;
        const rim=band===0||band===4;
        const verts=poly.map(p=>[p[0],p[1]-channel.depth*strength(p)*
          (1-smooth(w*.36,w,Math.abs(p[3]))),p[2]]);
        for(let j=1;j+1<verts.length;j++){
          const face=[verts[0],verts[j],verts[j+1]];
          g.tri(...face,rim?field.color:band===2?channel.bed:channel.bank,
            rim?field.mat:10,face.flatMap(p=>rowUV(p,field.angle)));
        }
      }
    }
  }
  for(const s of [-1,1]){
    const data=Array.from({length:N},(_,i)=>dMarks.map(d=>{
      const [x,w]=warp(xMin+i*dx,d,s);
      return [x,height(x,w,s),s*w];
    }));
    sideData[s]=data;
    for(let i=0;i<N-1;i++) for(let j=0;j<dMarks.length-1;j++){
      const A=data[i][j], B=data[i+1][j], C=data[i+1][j+1], D=data[i][j+1];
      const w=(Math.abs(A[2])+Math.abs(C[2]))*.5, x=(A[0]+C[0])*.5, nominalX=xMin+(i+.5)*dx;
      const coast=shoreDistance(x,w,s), parcelBand=Math.floor((dMarks[j]+dMarks[j+1])/72);
      const owner=Math.floor((i+((parcelBand*3)%5))/5);
      const wooded=x>1510&&x<2260 && w>45 && (w<195 || s>0);
      const open = w>9.6 && w < (s<0 ? 259:219) && coast>9 && !wooded;
      const field=open && (hash(owner,parcelBand,11+s)>.07 || w<81);
      const p=s<0?[A,B,C,D]:[A,D,C,B];
      if(field) {
        const t=fieldInfo(owner,parcelBand,s,w,nominalX);
        const channel=waterways.find(c=>c.side===s && w>=c.near-2 && w<=c.far+2 &&
          Math.abs(x-c.x-(w-c.centre)*c.skew)<22);
        if(channel){cutField(p,t,channel);continue;}
        g.quad(...p,t.color,t.mat,p.flatMap(P=>rowUV(P,t.angle)));
        if((i+1+(parcelBand*3)%5)%5===0) flatStrip(A,D,C,B,.982,1,'#a28e5e');
        if(dMarks[j+1]%36===0) flatStrip(A,B,C,D,1-Math.min(.14,(.26+.07*sin(i*.73))/(dMarks[j+1]-dMarks[j])),1,'#a38e5e');
      } else if (w<3.35) {
        g.quad(...p,'#716d65',15);
      } else if (coast<-5 && p.every(P=>P[1]<waterY-.45)) {
        // The opaque lake covers its bed. Avoid needless per-vertex colour work.
        g.quad(...p,'#635f49',10);
      } else {
        tileGround(...p,s,P=>groundColor(P,s));
      }
    }
  }
  // Lake strips extend under both shores: the depth test cuts their outline.
  for(let x=lakeA-25;x<lakeB+25;x+=22){
    const X=x+22, a=lake(x), b=lake(X);
    const A=[x,waterY,-(a[0]-18)],B=[X,waterY,-(b[0]-18)],
      C=[X,waterY,-(b[1]+18)],D=[x,waterY,-(a[1]+18)];
    g.quad(A,B,C,D,'#a89d92',12,[x,-A[2],X,-B[2],X,-C[2],x,-D[2]]);
  }
  function placeTree(x,d,s,h,w,type){
    const y=gridGround(x,d*s);
    if(s<0 && y<waterY+.15) return;
    const phase=rnd(); // Consume the original draw even when a local vista removes a tree.
    if(s<0 && Math.abs(x-1958)<17 && d>43 && d<72)return;
    if(s>0 && Math.abs(x-2040)<12 && d>25 && d<65)return;
    g.tree(x,y-.006*h,d*s,w,h,type,phase);
  }
  function treeAt(x,d,s,type,size=1){
    // The atlas reserves 3 and 5 for full stands. Their individual larches
    // and spruce keep their own proportions in the remaining cells.
    if(type===3)type=2;
    if(type===5)type=4;
    const conifer=type>=2 && type<=5;
    const h=(conifer?range(8.5,17.4):range(7.3,15.3))*size;
    const ratio=conifer?range(.31,.53):type===6?range(.67,.94):range(.40,.69);
    placeTree(x,d,s,h,h*ratio,type);
  }
  // The distant canopy makes a continuous, ragged shore with clear breaks
  // at inlets, farmsteads and the edge of the rice basin.
  for(const s of [-1,1]){
    const groups=s<0?217:126;
    for(let i=0;i<groups;i++){
      const x=range(-620,3650), lakeRange=lake(x), shore=x>lakeA&&x<lakeB && s<0;
      const d=shore && rnd()<.64 ? lakeRange[1]+range(5,104) : range(s<0?180:140,755);
      const span=range(17,66), spread=range(5,28), n=Math.floor(range(8,25)), choice=rnd(),
        type = choice<.46?4:choice<.64?5:choice<.78?2:choice<.92?3:1;
      for(let j=0;j<n;j++){
        const X=x+(rnd()+rnd()-1)*span, D=d+(rnd()+rnd()-1)*spread;
        const sp=rnd()<.78?type:(rnd()<.60?4:3);
        treeAt(X,D,s,sp,range(.81,1.23));
      }
    }
  }
  function groveAt(x,d,s,shadow,size=1) {
    const h=range(shadow?14:11,shadow?24:20)*size;
    const w=h*(shadow?range(3.55,4.95):range(2.9,4.0));
    placeTree(x,d,s,h,w,shadow?5:3);
  }
  // Several irregular planes overlap in a distant undisturbed stand. Heights
  // change together across each alcove instead of repeating a row of crowns.
  for(const s of [-1,1]){
    const lim=s<0?11:8;
    for(let band=0;band<lim;band++){
      const start=-620+range(-12,20);
      for(let x=start;x<3550;x+=range(s<0?18:27,s<0?37:53)){
        const coast=(s<0&&x>lakeA&&x<lakeB)? lake(x)[1]:s<0?164:140;
        const base=coast+([7,27,52,89,141,205,274,356,449,559,646][band]);
        const d=base+sin(x*.012+band*1.79)*Math.min(22,4+band*3)+range(-5,9);
        if(d>943)continue;
        const f=woods(x,d,s);
        if(f<(band===0?.48:.33) || (f<.58 && rnd()<.29))continue;
        const deep=band>0&&(f>.61||rnd()<.56);
        groveAt(x+range(-7,7),d,s,deep,range(.82,1.13)*(.85+.21*smooth(.3,.9,f)));
      }
    }
  }
  // A second storey on the middle section of track joins the open birch
  // margins to a darker copse. It sits well back from the train window.
  for(let x=1490;x<2280;x+=range(15,30)){
    for(const s of [-1,1]){
      const d=74+38*(1+sin(x*.015+s))*.5+range(0,39);
      if(sin(x*.027+s)>.0 || woods(x,d,s)>.55) groveAt(x,d,s,rnd()<.67,range(.64,.93));
    }
  }
  // Birches follow field boundaries, with longer intervals of open view.
  for(const s of [-1,1]){
    const n=s<0?83:60;
    for(let k=0;k<n;k++){
      const x=range(-465,3480), inGrove=x>1470&&x<2300;
      const d=inGrove?range(22,115):range(39,148);
      const spread=range(4,14),count=Math.floor(inGrove?range(10,24):range(3,10));
      const type=rnd()<.43?0:rnd()<.56?1:rnd()<.54?3:6;
      for(let j=0;j<count;j++) {
        const X=x+range(-1,1)*spread,D=Math.max(16,d+range(-1,1)*spread*.46);
        treeAt(X,D,s,rnd()<.87?type:2,range(.7,1.05));
      }
    }
    const clumps = s<0 ? [[134,20],[315,14],[528,22],[766,11],[1065,16],[1192,25],[1440,15],
      [1582,18],[1698,12],[1763,20],[1861,16],[1980,13],[2079,21],[2208,14],
      [2345,22],[2620,19],[2830,14]] : [[-60,22],[110,18],[410,21],[675,15],[990,17],
      [1295,19],[1535,18],[1715,15],[1888,17],[1960,19],[2150,13],[2540,17],[2735,22],[2900,17]];
    for(const [x,d] of clumps){
      const n=Math.floor(range(2,6)),sp=rnd()<.67?0:1;
      for(let j=0;j<n;j++) treeAt(x+range(-4,5),d+range(-2,3),s,sp,range(.63,.91));
    }
  }
  for(const [x,d] of [[685,170],[711,175],[733,173],[750,177],[1034,171],[1043,170]])
    treeAt(x,d,-1,rnd()<.6?2:4,range(.51,.76));
  // Younger shoreline trees join selected mature stands into a continuous,
  // uneven canopy. The gravel beach remains visible between successive stands.
  for(let x=-575;x<1520;x+=range(2.55,4.3)){
    const openness=.52*sin(x*.031-.9)+.35*sin(x*.013+.4)+.2*sin(x*.094);
    if(openness<-.45)continue;
    const d=lake(x)[1]+range(3,18);
    const u=rnd(),type=u<.43?4:u<.63?5:u<.80?3:u<.97?0:6;
    treeAt(x+range(-1.2,1.2),d,-1,type,range(.48,.98));
  }
  // Sparse susuki catches low sun at the embankment and the water's edge.
  for(const s of [-1,1]) for(let i=0;i<(s<0?248:152);i++){
    const x=range(-390,3470),d=range(6.6,15.5),n=Math.floor(range(2,6));
    for(let j=0;j<n;j++) {
      const h=range(.58,1.34);
      placeTree(x+range(-2.8,2.8),d+range(-.9,1.7),s,h,h*range(.68,1.29),7);
    }
  }
  function trackLane(x,s) {
    const d=(s<0?31:44)+12*sin(x*.005+s*.65)+4.6*sin(x*.012+.55)+1.4*sin(x*.024+s);
    return s*d;
  }
  for(const s of [-1,1]){
    for(let x=-540;x<3520;x+=8) {
      if(s<0 && x>1530 && x<2190) continue;
      if(s>0 && x<bridgeX+14 && x+8>bridgeX-14)continue;
      const a=trackLane(x,s),b=trackLane(x+8,s);
      const P=(X,z)=>[X,gridGround(X,z)+.035,z];
      // Grass between these two worn tyre tracks belongs to the field.
      // Each rut tapers over a few metres as the farm lane returns to grass.
      const wheel=.17+.085*(1+sin(x*.032+s))*.5;
      if(sin(x*.013+s*1.5)<-.62)continue;
      for(const o of [-.77,.77]){
        const c=sin(x*.021+s)>.16?'#b39d73':'#a18f6a';
        g.quad(P(x,a+o-wheel),P(x,a+o+wheel),P(x+8,b+o+wheel),P(x+8,b+o-wheel),c,15);
      }

    }
  }
  // The slab and both approaches follow the existing cart tracks. The raised
  // deck crosses the excavated bed; each abutment has its own ground elevation.
  function buildFarmBridge() {
    const start=bridgeX-3.15, end=bridgeX+3.15;
    const deck=(x,z,h=0)=>{
      const f=(x-start)/(end-start);
      return [x,(1-f)*gridGround(start,trackLane(start,1))+f*gridGround(end,trackLane(end,1))+.42+h,
        trackLane(x,1)+z];
    };
    const beam=(x0,x1,z0,z1,h,col)=>g.quad(deck(x0,z0,h),deck(x1,z0,h),deck(x1,z1,h),deck(x0,z1,h),col,14);
    beam(start,end,-1.77,1.77,0,'#948675');
    for(let i=0;i<16;i++){
      const x=start+i*(end-start)/16;
      beam(x,x+.37,-1.72,1.72,.012,i%4===1?'#af9c7c':'#a18f74');
    }
    for(const side of [-1,1]){
      const z=side*1.72;
      g.quad(deck(start,z,0),deck(end,z,0),deck(end,z,-.28),deck(start,z,-.28),'#645d54',14);
      for(const x of [start+.2,bridgeX,end-.2]){
        const [X,Y,Z]=deck(x,z);
        g.box(X,Y+.32,Z,.17,.66,.17,'#786b58',14);
      }
      g.cyl(deck(start,z,.60),deck(end,z,.60),.075,'#ad9877',14,5);
    }
    for(const [x,sign,edge] of [[start,-1,1316],[end,1,1348]]){
      const lane=trackLane(x,1),y=deck(x,0)[1];
      g.box(x,y-.63,lane,.62,1.23,3.58,'#79776b',18);
      const across=(X,o)=>{
        const Z=trackLane(X,1)+o;
        const top=gridGround(X,Z)+.055, f=1-smooth(0,4,Math.abs(X-x));
        return [X,top+(y+.018-top)*f,Z];
      };
      const stations=[x,x+sign*2,x+sign*4,edge];
      for(let i=0;i+1<stations.length;i++){
        const a=stations[i],b=stations[i+1];
        for(const [lo,hi,shade] of [[-1.6,1.6,'#958664'],[-.98,-.56,'#c0aa82'],[.56,.98,'#c0aa82']]){
          const face=[across(a,lo),across(b,lo),across(b,hi),across(a,hi)];
          if(lo!==-1.6)face.forEach(p=>p[1]+=.025);
          g.quad(...face,shade,15);
        }
      }
    }
  }
  buildFarmBridge();

  function groundPoint(x,z,rise=.055){return [x,gridGround(x,z)+rise,z];}
  // Trace the measured lake intersection, including the steep toe of the little spit.
  function waterEdge(x,centre,sign,level){
    let inner=centre;
    if(gridGround(x,-inner)<level)return null;
    let outer=centre+sign*22;
    for(let i=0;i<12;i++){
      const mid=(inner+outer)/2;
      if(gridGround(x,-mid)>=level)inner=mid;else outer=mid;
    }
    return groundPoint(x,-inner,.045);
  }
  function gravelSpit(from,to,centre,sign){
    let previous=null;
    for(let x=from,i=0;x<=to;x+=2,i++){
      const mid=centre(x),w=.25+.65*smooth(from,from+10,x)*(1-smooth(to-10,to,x));
      const section=[-.17,.15,.15+w].map(level=>waterEdge(x,mid,sign,waterY+level));
      if(previous && section.every(Boolean) && previous.every(Boolean)){
        for(let j=0;j<2;j++)g.quad(previous[j],section[j],section[j+1],previous[j+1],
          j===0?'#71695b':(hash(x,4)>.43?'#b9ad92':'#b3a68a'),10);
      }
      previous=section;
    }
  }
  gravelSpit(655,725,x=>174+.085*(x-720),-1);
  gravelSpit(1036,1074,x=>172-.07*(x-1040),1);
  for(let i=0;i<19;i++){
    const x=1036+hash(i,71)*33,d=172-.07*(x-1040);
    const pt=waterEdge(x,d,1,waterY-.13+hash(i,72)*.50);
    if(!pt)continue;
    const size=.27+hash(i,73)*.55;
    g.sphere(pt[0],pt[1]-.04,pt[2],size,size*.50,size*.71,'#817d72',18,5,3);
    if(i%3===0){
      const tuft=waterEdge(x,d,1,waterY+.65);
      if(tuft)g.tree(...tuft,.65,.75,7,hash(i,74));
    }
  }

  // A shallow ribbon of pale shingle becomes visible between the two birch stands.
  let lastBed=null;
  for(let x=1927;x<=1990;x+=3){
    const d=54+.19*(x-1958)+2.4*sin((x-1958)*.093);
    const w=.32+3.3*smooth(1927,1943,x)*(1-smooth(1973,1990,x));
    const section=[-1,-.43,.26,1].map(k=>groundPoint(x,-d+k*w,.085));
    if(lastBed)for(let j=0;j<3;j++)g.quad(lastBed[j],section[j],section[j+1],lastBed[j+1],
      ['#a5997c','#a8a592','#c5baa2'][j],10);
    if(x%2===1){
      const p=groundPoint(x,-d+(hash(x,81)-.5)*w);
      g.sphere(...p,.57+hash(x,82),.23,.63,'#9c9988',18,5,2);
    }
    lastBed=section;
  }

  // Broken, low rock faces taper into the approach cutting before the portal.
  let previousRock=null;
  for(let x=2827;x<=2869;x+=3){
    const w=smooth(2827,2838,x)*(1-smooth(2858,2869,x)),z=-29+2*sin(x*.15);
    const h=w*(1.05+hash(x,92)*1.38);
    const seam=[groundPoint(x,z+2.9),groundPoint(x,z+.45,h*.62+.08),
      groundPoint(x,z-.3,h+.11),groundPoint(x,z-3.8,.08)];
    if(previousRock)for(let j=0;j<3;j++)g.quad(previousRock[j],seam[j],seam[j+1],previousRock[j+1],
      j===0?'#776b5c':j===1?'#a89c86':'#948871',18);
    previousRock=seam;
  }
  function farm(x,z,size,weathered=false){
    const y=gridGround(x,z)-.18, L=11.8*size, w=6.4*size, h=3.4*size, roof=1.9*size;
    const dark=weathered?'#74776b':'#9b9181', trim='#746b5e', roofing=weathered?'#787971':'#945f4c';
    const p=(X,Y,Z)=>[x+X,y+Y,z+Z];
    g.box(x,y+h*.5-.16,z,L,h+.26,w,dark,14);
    for(const Z of [-1,1]){
      const z0=Z*(w*.5+.35*size);
      const A=p(-L*.53,h-.13,z0), B=p(L*.53,h-.13,z0),
        C=p(L*.53,h+roof,0),D=p(-L*.53,h+roof,0);
      g.quad(A,B,C,D,roofing,14,[-L*.53,0,L*.53,0,L*.53,w*.5,-L*.53,w*.5]);
      g.box(x,y+h-.14,z+z0,L*1.065,.14*size,.13*size,trim,0);
      for(const sign of [-1,1]){
        const cx=x+sign*(L*.33),cz=z+Z*(w*.5+.025);
        g.box(cx,y+h*.68,cz,1.32*size,1.0*size,.09*size,'#dac5a1',0);
        g.box(cx,y+h*.68,cz+Z*.056*size,1.12*size,.76*size,.035*size,'#4a5855',0);
        g.box(cx,y+h*.68,cz+Z*.08*size,.073*size,.78*size,.03*size,trim,0);
      }
      g.box(x,y+h*.41,z+Z*(w*.5+.035),2.1*size,h*.83,.08*size,'#867b67',14);
    }
    for(const k of [-1,1]){
      const X=k*L*.5;
      g.tri(p(X,h,-w*.5),p(X,h+roof,0),p(X,h,w*.5),'#b2a58a',14);
      g.box(x+X,y+h*.46,z,.12*size,h*.90,2.1*size,'#6a6359',14);
    }
    g.box(x,y+h+roof+.026,z,L*1.066,.105*size,.23*size,'#b0967c',14);
  }
  for(const [x,s,size] of [[51,-1,1.1],[-104,-1,.71],[432,-1,1.2],[944,-1,.85],[1425,-1,1.12],
      [2240,-1,.91],[2500,-1,1.18],[2840,-1,.91],[153,1,1.03],[762,1,.95],[2040,1,1.1],[2640,1,.92]]){
    const d=s<0 && x<1600 ? lake(x)[1]+range(28,60) : range(45,146);
    farm(x,d*s,size,rnd()<.28);
    if(rnd()<.7) farm(x+21*size,(d+9)*s,size*.58,true);
  }
  // A low open hay shed sits beyond the farmhouse gable. Posts land independently on the slope.
  const yardX=2640,yardZ=78,roofY=gridGround(yardX,yardZ)+2.23;
  for(const x of [yardX-8,yardX,yardX+8])for(const z of [yardZ-2.3,yardZ+2.3]){
    const y=gridGround(x,z), top=roofY+(z-yardZ)*.14;
    g.box(x,(y+top)/2,z,.22,top-y+.12,.22,'#645c49',14);
  }
  const roof=(x,z)=>[x,roofY+(z-yardZ)*.14,z];
  g.quad(roof(yardX-8.6,yardZ-2.7),roof(yardX+8.6,yardZ-2.7),
    roof(yardX+8.6,yardZ+2.7),roof(yardX-8.6,yardZ+2.7),'#81786a',14);
  for(let j=0;j<10;j++){
    const x=yardX-6.7+(j%5)*2.1,z=yardZ+(j<5?-.75:.8),y=gridGround(x,z);
    g.box(x,y+.54,z,1.96,1.08,1.39,j%3?'#ad925c':'#c1a66e',11);
  }
  farm(141,-38,.67,true); farm(846,39,.65,true);
  // Straw racks are slender enough for the hills to show between the bundles.
  for(const [xx,z] of [[252,-32],[515,-47],[1226,-46],[2392,-33],[2774,-38],[734,52],[1945,58]]){
    const by=gridGround(xx,z);
    for(let q=0;q<4;q++){
      const x=xx+q*3.3;
      g.cyl([x,gridGround(x,z-.57),z-.57],[x,by+1.63,z+.11],.063,'#716147',0,5);
      g.cyl([x,gridGround(x,z+.57),z+.57],[x,by+1.63,z-.11],.06,'#786448',0,5);
    }
    g.cyl([xx-.35,by+1.42,z],[xx+10.3,by+1.42,z],.065,'#756044',0,6);
    for(let j=0;j<30;j++){
      const x=xx-.15+j*.342, h=range(.76,1.08),top=by+1.44+range(-.045,.04),
        col=rnd()<.5?'#b99a59':'#ccb274';
      for(const k of [-1,1]){
        const off=range(.27,.41)*k;
        g.quad([x-.10,top,z],[x+.12,top,z],[x+.23,top-h,z+off],[x-.23,top-h+.05,z+off],col,11);
      }
    }
  }
  // Short runs of wires, with real catenary sag between porcelain insulators.
  for(const [start,end,spacing,s] of [[167,701,77,-1],[1230,2030,85,-1],[2500,2965,85,-1],
      [-238,3047,114,1]]){
    let last=null;
    for(let x=start;x<end;x+=spacing+range(-4,4)){
      const d=16.4+1.4*sin(x*.008),z=d*s,y=gridGround(x,z),h=range(6.15,6.6);
      const top=[x+.05,y+h,z+.045];
      g.cyl([x,y-.12,z],top,.131,'#776a58',0,7,.079);
      g.box(top[0],top[1]-.22,z,.13,.14,1.42,'#6a6257',0);
      for(const o of [-.6,.6]){
        g.cyl([x,y+h-.16,z+o],[x,y+h+.08,z+o],.058,'#b4b0a0',0,7);
        if(last) {
          let A=[last[0],last[1],last[2]+o];
          for(let j=1;j<=6;j++){
            const t=j/6,B=[last[0]+(x-last[0])*t,last[1]+(y+h+.07-last[1])*t-2.8*t*(1-t),
              last[2]+(z-last[2])*t+o];
            g.cyl(A,B,.018,'#5c5c55',0,4);A=B;
          }
        }
      }
      last=[x,y+h+.07,z];
    }
  }
  // Short brittle stubble left by the combine. A few rows at each headland
  // preserve real scale and parallax close to the glass.
  const stubbleColors=['#9c854e','#b59a5d','#b49b62','#c2a766','#cbb17a'];
  for(const s of [-1,1]){
    for(let x=-265;x<3380;x+=range(s<0?15:23,s<0?29:37)){
      const d=range(12.0,s<0?45:42),z=d*s;
      if(gridGround(x,z)<waterY+1.5 || Math.abs(trackLane(x,s)-z)<3.1)continue;
      const n=Math.floor(range(6,14)),direction=range(.12,.48)+(rnd()<.32?.92:0);
      const along=[cos(direction),sin(direction)],across=[-along[1],along[0]];
      for(let j=0;j<n;j++){
        const row=Math.floor(range(-3.2,3.8))*.47,alongRow=range(-3.6,3.6);
        const X=x+along[0]*alongRow+across[0]*row,Z=z+along[1]*alongRow+across[1]*row;
        const y=gridGround(X,Z)-.012,h=range(.115,.265);
        const color=stubbleColors[(rnd()*stubbleColors.length)|0];
        for(let k=0;k<3;k++){
          const cx=X+range(-.071,.071),cz=Z+range(-.065,.065),r=range(.012,.024);
          g.tri([cx-r,y,cz],[cx+r,y,cz+.007],[cx+(k-1)*range(.028,.084),
            y+h*range(.75,1.16),cz+range(-.045,.045)],color,0);
        }
      }
    }
  }
  // Bound sheaves stand in small groups where a few parcels were cut by hand.
  // The pinched waist and loose cut ends read even as the group passes quickly.
  for(const [px,d0,s,count] of [[203,33,-1,3],[545,35,-1,4],[938,28,-1,2],
      [1368,46,-1,4],[2396,32,-1,3],[2766,43,-1,3],[906,36,1,3],[1879,47,1,4]]){
    for(let j=0;j<count;j++){
      const x=px+range(-3.6,3.6),z=(d0+range(-1.9,2.3))*s,y=gridGround(x,z);
      const radius=range(.23,.33),waist=range(.49,.6),top=waist+range(.17,.26),lean=range(-.09,.09);
      const n=9,b=[],w=[],head=[];
      for(let k=0;k<n;k++){
        const a=pi*2*k/n,co=cos(a),si=sin(a),r=radius*range(.82,1.17);
        b.push([x+co*r,y+.016,z+si*r]);
        w.push([x+lean+.075*co,y+waist,z+si*.075]);
        head.push([x+lean+.14*co,y+top+range(-.055,.06),z+si*.13]);
      }
      for(let k=0;k<n;k++){
        const K=(k+1)%n,col=stubbleColors[(k+((j+1)%3))%stubbleColors.length];
        g.quad(b[k],b[K],w[K],w[k],col,0);
        g.quad(w[k],w[K],head[K],head[k],col,0);
      }
      g.cyl([x+lean,y+waist-.021,z],[x+lean,y+waist+.021,z],.084,'#8c7150',0,7);
    }
  }

}
