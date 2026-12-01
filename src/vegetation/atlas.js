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
    ['#514931','#8b7034','#bb9137','#dbb34f','#f1d888'],
    ['#474a34','#78743b','#999348','#b9a653','#d9c77c'],
    ['#424334','#775e37','#a07a41','#c59651','#dfbc77'],
    ['#444631','#74683c','#9e8541','#c0a34f','#ddc472'],
    ['#202d29','#314234','#4a5740','#606545','#8b845a'],
    ['#22312f','#35493d','#4c6050','#687664','#89917b'],
    ['#544037','#875137','#ac5937','#cb7945','#e8ad64'],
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
            ctx.fillStyle=tint(illum+acc+(front?.075:-.035)+range(-.15,.32)-.11*Math.sin(phi)*dist);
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

function createAlphaCoverageTexture(gl, canvas) {
  let w=canvas.width, h=canvas.height;
  const source=canvas.getContext('2d').getImageData(0,0,w,h).data;
  let pixels=new Uint8Array(source.length);
  // Typed arrays use bottom-up atlas rows in the tree shader.
  for(let y=0;y<h;y++)
    pixels.set(source.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
  const cutoff=Math.ceil(.38*255);
  let covered=0;
  for(let i=3;i<pixels.length;i+=4) if(pixels[i]>=cutoff) covered++;
  const target=covered/(w*h);
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  for(let level=0;;level++){
    const upload=pixels.slice();
    // Extend edge colours into transparent texels for bilinear sampling.
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(pixels[i+3]) continue;
      let j=i;
      if(x>0 && pixels[i-1]) j=i-4;
      else if(x+1<w && pixels[i+7]) j=i+4;
      else if(y>0 && pixels[i-4*w+3]) j=i-4*w;
      else if(y+1<h && pixels[i+4*w+3]) j=i+4*w;
      if(j!==i){
        upload[i]=pixels[j]; upload[i+1]=pixels[j+1]; upload[i+2]=pixels[j+2];
      }
    }
    if(level){
      const histogram=new Uint32Array(257);
      for(let i=3;i<pixels.length;i+=4) histogram[pixels[i]]++;
      for(let a=254;a>=1;a--) histogram[a]+=histogram[a+1];
      const coverage=scale=>histogram[Math.min(256,Math.ceil((cutoff-.5)/scale))]/(w*h);
      let lo=0, hi=cutoff, best=1;
      for(let step=0;step<24;step++){
        const mid=(lo+hi)*.5, fraction=coverage(mid);
        const error=Math.abs(fraction-target), previous=Math.abs(coverage(best)-target);
        if(error<previous || (error===previous && Math.abs(mid-1)<Math.abs(best-1))) best=mid;
        if(fraction<target) lo=mid; else hi=mid;
      }
      for(let i=3;i<upload.length;i+=4) upload[i]=Math.min(255,Math.round(pixels[i]*best));
    }
    gl.texImage2D(gl.TEXTURE_2D,level,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,upload);
    if(w===1 && h===1) break;
    const nw=Math.max(1,w>>1), nh=Math.max(1,h>>1);
    const next=new Uint8Array(nw*nh*4);
    for(let y=0;y<nh;y++) for(let x=0;x<nw;x++){
      let a=0,r=0,g=0,b=0;
      for(let dy=0;dy<2;dy++) for(let dx=0;dx<2;dx++){
        const j=4*(Math.min(h-1,2*y+dy)*w+Math.min(w-1,2*x+dx)), weight=pixels[j+3];
        a+=weight; r+=weight*pixels[j]; g+=weight*pixels[j+1]; b+=weight*pixels[j+2];
      }
      const i=4*(y*nw+x);
      if(a){next[i]=Math.round(r/a); next[i+1]=Math.round(g/a); next[i+2]=Math.round(b/a);}
      next[i+3]=Math.round(a*.25);
    }
    // Filter the original opacity field so coverage corrections never compound.
    pixels=next; w=nw; h=nh;
  }
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  if(ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,
    Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return tex;
}

