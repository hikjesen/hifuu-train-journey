// Metres of rise per metre away from the track (~1.8°). The outer ground
// uses the lower part of this band, leaving room for the distant crowns.
const FOOTHILL_SLOPE = .032;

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
    const field=smooth(8,19,d)*(1-smooth(110,168,d))*smooth(9,28,sh)*smooth(waterY+2,waterY+4,h);
    h+=field*(.15*sin(x*.075+d*.14*s)+.075*cos(x*.19-d*.08));
    if(d>380){
      const toe=d*FOOTHILL_SLOPE*(.20+.12*roll);
      h-=.84*smooth(380,590,d)*Math.max(0,h-toe);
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
    let h=ground(x,d,s);
    if(d>14 && d<240){
      // Leave the landing's foreground and the wet basin on their original grade.
      const vista=s<0?smooth(112,166,Math.abs(x-784)):1;
      const dry=smooth(18,48,shoreDistance(x,d,s))*smooth(waterY+2,waterY+5,h);
      const reach=smooth(14,48,d)*(1-smooth(184,240,d));
      const swell=sin(x*.028+d*.024*s+.7*sin(x*.009))+
        .48*sin(x*.046-d*.032*s+1.6);
      h+=vista*dry*reach*(1.05+1.13*smooth(1940,2210,x))*swell;
    }
    if(s<0 && x>590 && x<1120 && d>110 && d<245){
      const q=islet(x,d);
      if(q<4) return Math.max(h,waterY+2.4-q*3.1);
    }
    return h;
  }
  const dMarks=[0,1.5,2.25,3.3,4.8,6.3,8.2,11,15,20,25,30,36,42,48,54,60,66,72,81,90,99,108,120,132,144,156,168,180,198,216,234,252,270,288,312,336,360,396,432,468,504,552,600,666,744,832,952];
  const xMin=-768,xMax=3840,dx=18,N=Math.round((xMax-xMin)/dx)+1;
  const sideData={};
  const shoreCells=new Map();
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
  function gridGround(x,z,followShore=true) {
    const s=z<0?-1:1,d=Math.abs(z), data=sideData[s];
    let u=x-d*.12,v=d;
    for(let i=0,iterations=parcelTurn(x,d,s)>0?5:2;i<iterations;i++){const q=warp(u,v,s);u+=x-q[0];v+=d-q[1];}
    const j=clamp(Math.floor((u-xMin)/dx),0,N-2);
    let lo=0,hi=dMarks.length-1;
    while(lo+1<hi){const k=(lo+hi)>>1;if(dMarks[k]<=v)lo=k;else hi=k;}
    const shore=followShore && s<0 && shoreCells.get(j*dMarks.length+lo);
    if(shore)for(const [a,b,c] of shore){
      const bx=b[0]-a[0], bz=b[2]-a[2], cx=c[0]-a[0], cz=c[2]-a[2];
      const det=bx*cz-bz*cx;
      const u=((x-a[0])*cz-(z-a[2])*cx)/det, v=(bx*(z-a[2])-bz*(x-a[0]))/det;
      if(u>=-1e-6 && v>=-1e-6 && u+v<=1.000001)return a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
    }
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
    return {color,mat:isHarvest?11:13,angle};
  }
  function tileGround(P,Q,R,S,colorMap) {
    g.vtri(P,Q,R,colorMap(P),colorMap(Q),colorMap(R),10);
    g.vtri(P,R,S,colorMap(P),colorMap(R),colorMap(S),10);
  }
  function rowUV(p,angle){
    const ca=cos(angle),sa=sin(angle);
    return [-p[0]*sa+p[2]*ca,p[0]*ca+p[2]*sa];
  }
  function flatStrip(A,B,C,D,t0,t1,color) {
    const lerp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+.028,p[2]+(q[2]-p[2])*t];
    g.quad(lerp(A,D,t0),lerp(B,C,t0),lerp(B,C,t1),lerp(A,D,t1),color,24,[0,0,1,0,1,1,0,1]);
  }
  // Split only the narrow waterline. Midpoints outside the wet band stay on
  // their original edge, so adjacent coarse triangles still meet the bank.
  function shoreFace(a,b,c,level,faces){
    const band=level===2?.95:.24;
    if(level && Math.min(a[1],b[1],c[1])<waterY+band && Math.max(a[1],b[1],c[1])>waterY-band){
      const mid=(p,q)=>{
        const x=(p[0]+q[0])*.5, z=(p[2]+q[2])*.5, y=(p[1]+q[1])*.5;
        const gravel=.13*sin(x*.21+z*.29)+.07*cos(x*.34-z*.19);
        const weight=1-smooth(.12,band,Math.abs(y-waterY));
        return [x,y+weight*(height(x,-z,-1)+gravel-y),z];
      };
      const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
      shoreFace(a,ab,ca,level-1,faces); shoreFace(ab,b,bc,level-1,faces);
      shoreFace(ca,bc,c,level-1,faces); shoreFace(ab,bc,ca,level-1,faces);
      return;
    }
    faces.push([a,b,c]);
  }
  function lakeCell(points,key){
    const faces=[];
    shoreFace(points[0],points[1],points[2],2,faces);
    shoreFace(points[0],points[2],points[3],2,faces);
    if(faces.length>2)shoreCells.set(key,faces);
    for(const face of faces){
      if(face.some(p=>p[1]>waterY))g.vtri(...face,...face.map(p=>groundColor(p,-1)),10);
      if(face.every(p=>p[1]>=waterY))continue;
      const wet=[];
      let a=face[2];
      for(const b of face){
        if((a[1]<waterY)!==(b[1]<waterY)){
          const f=(waterY-a[1])/(b[1]-a[1]);
          wet.push([a[0]+f*(b[0]-a[0]),waterY,a[2]+f*(b[2]-a[2])]);
        }
        if(b[1]<waterY)wet.push(b);
        a=b;
      }
      for(let j=1;j+1<wet.length;j++){
        const tri=[wet[0],wet[j],wet[j+1]];
        g.tri(...tri.map(p=>[p[0],waterY,p[2]]),'#a89d92',12,tri.flatMap(p=>[waterY-p[1],0]));
      }
    }
  }
  const bridgeX=1330, bridgeZ=trackLane(bridgeX,1);
  const waterways=[
    {side:1, x:bridgeX, near:15, far:116, centre:bridgeZ, skew:.64, width:2.05, depth:.94,
      bank:'#897953', bed:'#535e54'},
    {side:-1, x:412, near:23, far:76, centre:49, skew:1.12, width:1.32, depth:.46,
      bank:'#8e7950', bed:'#625a44'}
  ];
  function channelX(c,d){
    const along=d-c.centre;
    return c.x+along*c.skew+2.1*sin(along*.09);
  }
  function cutStrength(c,d){
    return smooth(c.near,c.near+8,d)*(1-smooth(c.far-12,c.far,d));
  }
  // Split each original ground triangle at the two banks and the bed. All cut
  // vertices interpolate the original face, so adjacent parcels meet exactly.
  function cutField(points, field, channel) {
    const cross=p=>p[0]-channelX(channel,Math.abs(p[2]));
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
        const verts=poly.map(p=>[p[0],p[1]-channel.depth*cutStrength(channel,Math.abs(p[2]))*
          (1-smooth(w*.36,w,Math.abs(p[3]))),p[2]]);
        for(let j=1;j+1<verts.length;j++){
          const face=[verts[0],verts[j],verts[j+1]];
          g.tri(...face,rim?field.color:band===2?channel.bed:channel.bank,
            rim?field.mat:26,face.flatMap(p=>rowUV(p,field.angle)));
        }
      }
    }
  }
  const cutMeadows=[];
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
      if(s<0 && x>lakeA-20 && x<lakeB+20 && coast<17 && p.some(P=>P[1]<waterY+2.4)){
        lakeCell(p,i*dMarks.length+j);
        continue;
      }
      const channel=waterways.find(c=>c.side===s && w>=c.near-2 && w<=c.far+2 &&
        Math.abs(x-channelX(c,w))<22);
      if(channel){
        cutField(p,field?fieldInfo(owner,parcelBand,s,w,nominalX):{mat:10,color:groundColor(A,s),angle:0},channel);
        continue;
      }
      if(field) {
        const t=fieldInfo(owner,parcelBand,s,w,nominalX);
        if(t.mat===11 && w>22 && w<99)cutMeadows.push({x,z:s*w,A,B,C,D});
        g.quad(...p,t.color,t.mat,p.flatMap(P=>rowUV(P,t.angle)));
        if((i+1+(parcelBand*3)%5)%5===0) flatStrip(A,D,C,B,.982,1,'#a28e5e');
        if(dMarks[j+1]%36===0) flatStrip(A,B,C,D,1-Math.min(.14,(.26+.07*sin(i*.73))/(dMarks[j+1]-dMarks[j])),1,'#a38e5e');
      } else if (w<3.35) {
        g.quad(...p,'#716d65',15);
      } else {
        tileGround(...p,P=>groundColor(P,s));
      }
    }
  }
  const occupied=[], pendingTrees=[], contacts=[];
  // Radii include the penumbra. The optional flat core follows rectangular foundations.
  function contact(x,z,rx,rz,strength,angle=0,core=0){
    contacts.push({x,z,rx,rz,strength,angle,core});
  }
  function overlaps(x,z,r){
    return occupied.some(o=>Math.abs(x-o.x)<r+o.r &&
      (x-o.x)**2+(z-o.z)**2<(r+o.r)**2);
  }
  function placeTree(x,d,s,h,w,type){
    // Preserve the planting random stream at shore sites exposed by the finer mesh.
    if(s<0 && gridGround(x,d*s,false)<waterY+.15) return;
    const phase=rnd(); // Consume the original draw even when a local vista removes a tree.
    const y=gridGround(x,d*s);
    if(s<0 && y<waterY+.15)return;
    if(s<0 && Math.abs(x-1958)<17 && d>43 && d<72)return;
    if(s>0 && Math.abs(x-2040)<12 && d>25 && d<65)return;
    // Farm coordinates draw from this same stream later. Resolve clearance once
    // those footprints are known, keeping this tree's original position and phase.
    pendingTrees.push([x,y-.006*h,d*s,w,h,type,phase]);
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
  function rutHalfWidth(x,side){
    return (.22+.045*sin(x*.032+side))*smooth(-.78,-.25,sin(x*.013+side*1.5));
  }
  function rutSection(a,b,side,offset){
    const z0=trackLane(a,side)+offset,z1=trackLane(b,side)+offset;
    const mid=(a+b)/2,zm=trackLane(mid,side)+offset;
    // Stop the unbridged wheel tracks at the lip of the drainage cut.
    if(waterways.some(c=>c.side===side && Math.abs(zm)>c.near && Math.abs(zm)<c.far &&
      Math.abs(mid-channelX(c,Math.abs(zm)))<c.width+(b-a)/2+.45))return;
    const w0=rutHalfWidth(a,side),w1=rutHalfWidth(b,side);
    if(w0+w1<.01)return;
    const P=(x,z)=>[x,gridGround(x,z)+.042,z];
    const A=P(a,z0-w0),B=P(a,z0+w0),C=P(b,z1+w1),D=P(b,z1-w1);
    if(b-a>.5 && Math.abs((A[1]+C[1])/2-gridGround(mid,zm)-.042)>.014){
      rutSection(a,mid,side,offset);rutSection(mid,b,side,offset);
    }else g.quad(A,B,C,D,'#a99773',25,[a,0,a,1,b,1,b,0]);
  }
  for(const s of [-1,1]){
    for(let x=-540;x<3520;x+=4) {
      if(s<0 && x>1530 && x<2190) continue;
      if(s>0 && x<bridgeX+14 && x+4>bridgeX-14)continue;
      for(const offset of [-.77,.77])rutSection(x,x+4,s,offset);
    }
  }
  // Rectangular sawn timber between two centre points, including a sloping span.
  function timber(a,b,width,height,color){
    const dx=b[0]-a[0],dz=b[2]-a[2],scale=width/(2*Math.hypot(dx,dz));
    const end=p=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([w,h])=>
      [p[0]-w*dz*scale,p[1]+h*height*.5,p[2]+w*dx*scale]);
    const A=end(a),B=end(b);
    g.quad(...A,color,30);
    g.quad(...B.slice().reverse(),color,30);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      g.quad(A[i],B[i],B[j],A[j],color,30);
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
    const beam=(x0,x1,z0,z1,h,col)=>g.quad(deck(x0,z0,h),deck(x1,z0,h),deck(x1,z1,h),deck(x0,z1,h),col,30);
    beam(start,end,-1.77,1.77,0,'#948675');
    for(let i=0;i<16;i++){
      const x=start+i*(end-start)/16;
      beam(x,x+.37,-1.72,1.72,.012,i%4===1?'#af9c7c':'#a18f74');
    }
    for(const side of [-1,1]){
      const z=side*1.72;
      g.quad(deck(start,z,0),deck(end,z,0),deck(end,z,-.28),deck(start,z,-.28),'#645d54',30);
      for(let i=0;i<7;i++){
        const x=start+.15+i*(end-start-.30)/6;
        const [X,Y,Z]=deck(x,z);
        g.box(X,Y+.46,Z,.14,.94,.14,'#786b58',30);
      }
      for(const [h,w,t,col] of [[.10,.16,.18,'#72634f'],[.48,.11,.12,'#917b5e'],[.96,.19,.10,'#ad9877']])
        timber(deck(start,z,h),deck(end,z,h),w,t,col);
    }
    for(const [x,sign,edge] of [[start,-1,1316],[end,1,1348]]){
      const lane=trackLane(x,1),y=deck(x,0)[1];
      contact(x,lane,.93,2.34,.37,0,.62);
      g.box(x,y-.63,lane,.62,1.23,3.58,'#79776b',28);
      for(const side of [-1,1]){
        const X=x+sign*4.1,Z=trackLane(X,1)+side*1.89,Y=gridGround(X,Z);
        g.box(X,Y+.20,Z,.57,.61,.47,'#898577',28);
        g.box(X,Y+.53,Z,.65,.10,.54,'#a39b89',28);
        contact(X,Z,.62,.55,.36,0,.36);
      }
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
  for(const c of waterways)for(let d=c.near+5;d<c.far-5;d+=2.7){
    const id=Math.round(d*10), side=hash(id,c.side)>.48?1:-1;
    const offset=c.width*(.74+.32*hash(id,8));
    const z=c.side*d, x=channelX(c,d)+side*offset;
    const incision=c.depth*cutStrength(c,d)*(1-smooth(c.width*.36,c.width,offset));
    const y=gridGround(x,z)-incision, r=.16+.24*hash(id,9);
    g.sphere(x,y-.025,z,r,.55*r,.82*r,'#8f8976',18,5,2);
    const foot=groundPoint(channelX(c,d)+side*(c.width+.13),z,0);
    for(let j=-1;j<=1;j++){
      const [X,Y,Z]=foot;
      g.tri([X+j*.10-.06,Y-.03,Z],[X+j*.10+.06,Y-.03,Z+.04],
        [X+j*.16,Y+.16+.13*hash(id,j),Z+.09],'#85864f',0);
    }
  }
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
  function nearBank(x,level){
    const dry=lake(x)[0]-10;
    if(gridGround(x,-(dry+22))>=level)return null;
    return waterEdge(x,dry,1,level);
  }
  function buildLanding(){
    // The outer bend stays above the foreground shoulder in both window views.
    const x=741, shore=waterEdge(x,lake(x)[1]+10,-1,waterY);
    if(!shore)return;
    const angle=2.34,co=cos(angle),si=sin(angle);
    const point=(along,across,h)=>[shore[0]+along*si+across*co,waterY+h,shore[2]-along*co+across*si];
    for(const s of [-1.8,1.2,4.25,7.65]){
      const [x,,z]=point(s,0,0);
      occupied.push({x,z,r:6.5});
      for(const side of [-1,1]){
        const top=point(s,.64*side,.33);
        g.cyl(groundPoint(top[0],top[2],-.30),top,.13,'#655b4c',30,8,.12);
        if(s<0)contact(top[0],top[2],.40,.40,.32);
      }
      timber(point(s,-.86,.38),point(s,.86,.38),.18,.18,'#6f6453');
    }
    for(const w of [-.64,.64])
      timber(point(-2.15,w,.57),point(7.95,w,.57),.15,.20,'#766957');
    const boards=['#948977','#a49a87','#817969','#998e7b'];
    for(let i=0;i<34;i++){
      const s=-2+.30*i,h=.715+.012*hash(i,101);
      timber(point(s,-.94-.08*hash(i,102),h),point(s+.015*(hash(i,103)-.5),.94+.07*hash(i,104),h),
        .28,.11,boards[Math.floor(4*hash(i,105))]);
    }
    const step=w=>{
      const [x,,z]=point(-2.43,w,0);
      return groundPoint(x,z,.07);
    };
    timber(step(-1.05),step(1.08),.54,.15,'#897b67');
    for(const [s,w,h] of [[-.7,1.06,1.32],[7.45,-1.06,1.45],[7.62,1.09,1.37]]){
      const top=point(s,w,h),[x,,z]=top;
      g.cyl(groundPoint(x,z,-.32),top,.19,'#746754',30,10,.17);
      contact(x,z,.46,.46,.33);
      let prev=null;
      for(let i=0;i<=20;i++){
        const a=i*pi/5;
        const rope=[x+.18*cos(a),top[1]-.29+i*.004,z+.18*sin(a)];
        if(prev)g.cyl(prev,rope,.026,'#afa083',0,5);
        prev=rope;
      }
    }
  }
  buildLanding();

  // Follow the measured waterline through each cove. The central run has
  // shorter gaps between groups as it passes the main window at 38–65 s.
  for(let station=lakeA+27,id=0;station<lakeB-12;id++){
    const count=2+Math.floor(4*hash(id,111));
    const onSpit=station>=490 && station<910;
    const centre=onSpit?658+(station-490)*.31:station;
    for(let j=0;j<count;j++){
      const x=centre+9*(hash(id,j,112)-.5),r=.33+.63*hash(id,j,113);
      const ry=r*(.36+.16*hash(id,j,114)),rz=r*(.65+.34*hash(id,j,115));
      const level=waterY+ry*(2.1*hash(id,j,116)-.60);
      const p=onSpit?waterEdge(x,174+.085*(x-720),-1,level):nearBank(x,level);
      if(!p || overlaps(x,p[2],r))continue;
      g.sphere(x,p[1]-.045+.08*ry,p[2],r,ry,rz,hash(id,j,117)<.4?'#948d7e':'#807e73',18,8,4);
      contact(x,p[2],r+.29,rz+.26,.33,0,.24);
      occupied.push({x,z:p[2],r});
    }
    station+=(station>490 && station<910?28:69)*(1+.83*hash(id,118));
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
      if(tuft)pendingTrees.push([...tuft,.65,.75,7,hash(i,74)]);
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
  const farmyards=[], farmViews=[];
  function silo(x,z,size){
    const y=gridGround(x,z)-.18, r=1.65*size, h=6.4*size;
    farmViews.push({station:x,x:x+.48*r,y:y+.8*size,z,width:1.66*r});
    occupied.push({x,z,r:2.16*r}); // Includes the forward unloading pipe.
    contact(x,z,r+.74,r+.74,.36,0,.42);
    g.cyl([x,y-.45*size,z],[x,y+h,z],r,'#aaa798',14,16);
    g.cyl([x,y-.46*size,z],[x,y+.32*size,z],r*1.06,'#8e8b7c',28,16);
    const polar=(a,rad,H)=>[x+rad*cos(a),y+H,z+rad*sin(a)];
    for(let i=0;i<16;i++){
      const a=i*pi/8,b=a+pi/8;
      const dome=t=>[polar(t,1.08*r,h),polar(t,.95*r,h+.55*size),polar(t,.59*r,h+1.07*size)];
      const A=dome(a),B=dome(b),col=i%3===1?'#7b8585':'#707d81';
      g.quad(A[0],B[0],B[1],A[1],col,14);g.quad(A[1],B[1],B[2],A[2],col,14);
      g.tri(A[2],B[2],[x,y+h+1.32*size,z],col,14);
      g.quad(polar(a-.018,r*1.006,.32*size),polar(a+.018,r*1.006,.32*size),
        polar(a+.018,r*1.006,h),polar(a-.018,r*1.006,h),'#888e85',0);
    }
    const front=-Math.sign(z), face=z+front*(r+.11*size);
    for(const offset of [-.23,.23])
      g.box(x+offset*size,y+h*.53,face,.065*size,h,.085*size,'#545951',0);
    for(let i=1;i<=14;i++)
      g.box(x,y+h*i/14,face,.51*size,.055*size,.08*size,'#797b71',0);
    const cage=(a,H)=>[x+.43*size*cos(a),y+H,face+front*.57*size*sin(a)];
    for(const level of [.40,.61,.82,1.03]){
      for(let k=0;k<6;k++){
        const a=pi*k/6,b=a+pi/6;
        g.quad(cage(a,h*level),cage(b,h*level),cage(b,h*level+.063*size),cage(a,h*level+.063*size),'#78817d',0);
      }
    }
    for(const a of [pi/4,pi/2,3*pi/4])
      g.quad(cage(a-.045,h*.40),cage(a+.045,h*.40),cage(a+.045,h*1.04),cage(a-.045,h*1.04),'#717c76',0);
    const elbow=[x+1.17*r,y+h*.56,z+front*.78*r], mouth=[x+1.74*r,y+.81*size,z+front*r];
    g.cyl([x+.68*r,y+h*.79,z+front*.66*r],elbow,.25*size,'#817f71',14,7);
    g.cyl(elbow,mouth,.25*size,'#928e7f',14,7,.29*size);
  }
  function farm(x,z,size,weathered=false){
    const angle=(14+14*hash(x,17))*(hash(x,18)<.5?-1:1)*pi/180;
    const co=cos(angle),si=sin(angle);
    const wall=weathered?'#776b5a':hash(x,20)<.5?'#8b7b66':'#968772',trim='#b5a892';
    const roofing=weathered?'#48594e':hash(x,19)>.45?'#7c3b32':'#44535c';
    let y=gridGround(x,z)-.18*size;
    const p=(X,Y,Z)=>[x+(X*co-Z*si)*size,y+Y*size,z+(X*si+Z*co)*size];
    for(const X of [-6,0,6])for(const Z of [-3.3,3.3]){
      const [wx,,wz]=p(X,0,Z);
      y=Math.max(y,gridGround(wx,wz)-.30*size);
    }
    function box(X,Y,Z,l,h,w,color,m=14){
      const ring=H=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>p(X+a*l/2,H,Z+b*w/2));
      const low=ring(Y-h/2), high=ring(Y+h/2);
      g.quad(...low,color,m);g.quad(...high.slice().reverse(),color,m);
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        g.quad(low[j],high[j],high[k],low[k],color,m);
      }
    }
    const footprint={x,z,r:8.3*size};
    occupied.push(footprint);
    farmyards.push({footprint,size,angle});
    contact(x,z,6.9*size,4.24*size,.36,angle,.77);
    const cottage=size<1.10 && (!weathered || size>=.64);
    const profile=cottage?[[3.62,3.31],[0,5.45]]:[[3.58,3.28],[2.48,5.27],[0,6.15]];
    const peak=profile[profile.length-1][1],front=-Math.sign(z);
    const foundation=[[-5.98,-3.27],[5.98,-3.27],[5.98,3.27],[-5.98,3.27]].map(([X,Z])=>p(X,.39,Z));
    const footing=foundation.map(([X,,Z])=>[X,gridGround(X,Z)-.23*size,Z]);
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      g.quad(footing[j],footing[k],foundation[k],foundation[j],'#928e7e',28);
    }
    for(const side of [-1,1]){
      const face=side*3.2;
      g.quad(p(-5.9,-.55,face),p(5.9,-.55,face),p(5.9,3.4,face),p(-5.9,3.4,face),
        wall,14,[0,-3.95,11.8,-3.95,11.8,0,0,0]);
      for(let i=1;i<profile.length;i++){
        const [a,h]=profile[i-1],[b,k]=profile[i];
        g.quad(p(-6.32,h,side*a),p(6.32,h,side*a),p(6.32,k,side*b),p(-6.32,k,side*b),roofing,14);
        for(const end of [-6.32,6.32]){
          g.quad(p(end,h,side*a),p(end,k,side*b),p(end,k-.14,side*b),p(end,h-.14,side*a),trim,14);
        }
      }
      box(0,3.24,side*3.58,12.66,.16,.11,trim);
      box(0,1.4,side*3.22,2.18,2.8,.08,'#665d50');
      const panel=(cx,cy,w,h,depth,color,mat)=>g.quad(p(cx-w/2,cy-h/2,side*depth),p(cx+w/2,cy-h/2,side*depth),
        p(cx+w/2,cy+h/2,side*depth),p(cx-w/2,cy+h/2,side*depth),color,mat);
      for(const [X,width] of [[-3.72,2.04],[3.38,1.26]]){
        panel(X,2.18,width,1.21,3.26,trim,0);
        panel(X,2.18,width-.21,1.01,3.285,hash(x+X,side)>.5?'#435869':'#4b626f',22);
        panel(X,2.18,.075,1.04,3.31,trim,0);
        panel(X,2.25,width-.17,.07,3.32,trim,0);
      }
      const X=side*5.9;
      g.quad(p(X,-.55,-3.2),p(X,-.55,3.2),p(X,3.4,3.2),p(X,3.4,-3.2),wall,14);
      if(cottage)g.tri(p(X,3.31,-3.62),p(X,3.31,3.62),p(X,peak,0),wall,14);
      else{
        g.quad(p(X,3.28,-3.58),p(X,3.28,3.58),p(X,5.27,2.48),p(X,5.27,-2.48),wall,14);
        g.tri(p(X,5.27,-2.48),p(X,5.27,2.48),p(X,peak,0),wall,14);
      }
      box(X,1.49,0,.16,2.98,2.45,'#685e50');
      const gable=(Y,Z)=>p(X+.045*side,Y,Z);
      for(const hand of [-1,1])
        g.quad(gable(3.51,hand*2.66),gable(3.64,hand*2.66),gable(peak-.25,0),gable(peak-.39,0),'#695844',30);
      g.quad(gable(3.85,-.57),gable(3.85,.57),gable(4.64,.57),gable(4.64,-.57),'#4f5248',0);
      for(let j=0;j<4;j++){
        const h=3.92+j*.17;
        g.quad(p(X+.07*side,h,-.52),p(X+.07*side,h,.52),p(X+.10*side,h+.061,.52),p(X+.10*side,h+.061,-.52),trim,30);
      }
    }
    box(0,peak,0,12.69,.12,.18,roofing);
    const porch=(X,Y,D)=>p(X,Y,front*D);
    const [lampX,lampY,lampZ]=porch(.79,2.39,3.40);
    farmViews.push({station:x,x:lampX,y:lampY,z:lampZ,width:.42*size});
    g.quad(porch(-1.49,2.95,3.22),porch(1.49,2.95,3.22),porch(1.49,2.58,4.62),porch(-1.49,2.58,4.62),roofing,14);
    box(0,2.54,front*4.60,3.03,.16,.13,trim);
    for(const X of [-1.26,1.26]){
      const top=porch(X,2.55,4.43), bottom=[top[0],gridGround(top[0],top[2])-.13*size,top[2]];
      g.cyl(bottom,top,.079*size,'#7a6852',30,4);
      contact(top[0],top[2],.37*size+.11,.37*size+.11,.30);
    }
    box(.79,2.57,front*3.40,.32,.13,.29,'#60594c',0);
    box(.79,2.39,front*3.40,.19,.24,.17,'#d5b67b',29);
    if(size>=.64){
      const posts=[];
      for(let i=0;i<4;i++){
        const [X,,Z]=porch(1.96+i*1.54,0,4.89+.10*sin(i));
        const Y=gridGround(X,Z);
        g.box(X,Y+.45*size,Z,.13*size,.96*size,.14*size,'#78664e',30);
        posts.push([X,Y,Z]);
      }
      for(let i=1;i<posts.length;i++)for(const h of [.30,.68]){
        const at=(k,dy)=>[posts[k][0]-si*front*.077*size,posts[k][1]+(h+dy)*size,
          posts[k][2]+co*front*.077*size];
        g.quad(at(i-1,0),at(i,0),at(i,.11),at(i-1,.11),'#a18b6c',30);
      }
    }
    if(size>=1.1){
      const [X,,Z]=porch(-11.8,0,4.7);
      silo(X,Z,size);
    }
  }
  for(const [x,s,size] of [[51,-1,1.1],[-104,-1,.71],[432,-1,1.2],[944,-1,.85],[1425,-1,1.12],
      [2240,-1,.91],[2500,-1,1.18],[2840,-1,.91],[153,1,1.03],[762,1,.95],[2040,1,1.1],[2640,1,.92]]){
    const d=s<0 && x<1600 ? lake(x)[1]+range(28,60) : range(45,146);
    farm(x,d*s,size,rnd()<.28);
    if(rnd()<.7) farm(x+21*size,(d+9)*s,size*.58,true);
  }
  // A low open hay shed sits beyond the farmhouse gable. Posts land independently on the slope.
  const yardX=2640,yardZ=78,roofY=gridGround(yardX,yardZ)+2.23;
  occupied.push({x:yardX,z:yardZ,r:9.2});
  for(const x of [yardX-8,yardX,yardX+8])for(const z of [yardZ-2.3,yardZ+2.3]){
    const y=gridGround(x,z), top=roofY+(z-yardZ)*.14;
    contact(x,z,.51,.51,.36);
    g.box(x,(y+top)/2,z,.22,top-y+.12,.22,'#645c49',14);
  }
  const roof=(x,z)=>[x,roofY+(z-yardZ)*.14,z];
  g.quad(roof(yardX-8.6,yardZ-2.7),roof(yardX+8.6,yardZ-2.7),
    roof(yardX+8.6,yardZ+2.7),roof(yardX-8.6,yardZ+2.7),'#81786a',14);
  for(let j=0;j<10;j++){
    const x=yardX-6.7+(j%5)*2.1,z=yardZ+(j<5?-.75:.8),y=gridGround(x,z);
    contact(x,z,1.26,.96,.30,0,.52);
    g.box(x,y+.54,z,1.96,1.08,1.39,j%3?'#ad925c':'#c1a66e',11);
  }
  farm(141,-38,.67,true); farm(846,39,.65,true);
  // The wet roots stand apart, with the tied straw folded over the ridge pole.
  for(const [xx,z] of [[252,-32],[515,-47],[1226,-46],[2392,-33],[2774,-38],[734,52],[1945,58]]){
    const by=gridGround(xx,z), rise=(gridGround(xx+9.9,z)-by)/9.9;
    const rail=x=>by+(x-xx)*rise+1.48;
    for(let q=0;q<4;q++){
      const x=xx+q*3.3;
      for(const off of [-.57,.57])contact(x,z+off,.53,.45,.38);
      for(const s of [-1,1]){
        g.cyl([x,gridGround(x,z+s*.57)-.04,z+s*.57],[x,rail(x)+.18,z-s*.11],.063,'#716147',0,5);
        if(q===0||q===3){
          const end=x+(q===0?2.7:-2.7);
          g.cyl([x,rail(x)-1.20,z+s*.49],[end,rail(end)-.12,z+s*.12],.042,'#76644a',0,4);
        }
      }
    }
    g.cyl([xx-.35,rail(xx-.35),z],[xx+10.3,rail(xx+10.3),z],.077,'#756044',0,6);
    for(let j=0;j<30;j++){
      const x=xx-.15+j*.342, h=range(.76,1.08),top=rail(x)+.10+range(-.045,.04),
        col=rnd()<.5?'#b99a59':'#ccb274';
      for(const k of [-1,1]){
        const off=range(.27,.41)*k,lean=.08*(hash(xx,j,k)-.5);
        const a=[x-.11,top,z],b=[x+.12,top,z];
        const l=[x-.094,top-.21,z+off*.56],r=[x+.096,top-.21,z+off*.56];
        const skirt=[x-.18+lean,top-h*.77,z+off],tip=[x+.19+lean,top-h*.80,z+off];
        g.quad(a,b,r,l,col,27);
        g.quad(l,r,tip,skirt,col,27);
        const middle=[x+lean,top-h*.78,z+off*1.10];
        g.tri(skirt,middle,[x-.12+lean,top-h-.10*hash(j,6),z+off*1.28],col,27);
        g.tri(middle,tip,[x+.11+lean,top-h-.09*hash(j,7),z+off*1.20],'#b59a62',27);
        g.quad(l,r,[r[0],r[1]-.042,r[2]+k*.016],[l[0],l[1]-.042,l[2]+k*.016],'#816e4a',0);
      }
    }
    for(let j=0;j<2;j++){
      const x=xx+1.7+j*5.2,Z=z+(j?1.22:-1.15),y=gridGround(x,Z);
      const a=[x-.37,y+.20,Z-.12],mid=[x,y+.17,Z],b=[x+.52,y+.21,Z+.16];
      g.cyl(a,mid,.18,'#b59a63',27,6,.09);
      g.cyl(mid,b,.09,'#c5a66a',27,6,.23);
      g.cyl([x-.045,y+.17,Z-.015],[x+.045,y+.175,Z+.015],.102,'#786b50',0,6);
      contact(x,Z,.76,.40,.31,.28);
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
      contact(x,z,radius+.26,radius+.26,.25);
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

  function hayBale(x,z,id){
    const angle=hash(id,21)*2*pi, upright=hash(id,22)<.09;
    const tilt=(upright?pi/2:0)+(hash(id,23)-.5)*.13;
    const axis=[cos(angle)*cos(tilt),sin(tilt),sin(angle)*cos(tilt)];
    const r=.72+.16*hash(id,24), half=.81+.12*hash(id,25);
    contact(x,z,(upright?r:half)+.48,r+(upright?.43:.20),.40,angle,upright?.15:.43);
    const col=['#b79a5e','#c4aa6d','#a88d56'][Math.floor(3*hash(id,26))];
    const sides=18, phase=2*pi*hash(id,27);
    const profile=[[-1,.83],[-.87,.97],[0,1.035],[.87,.97],[1,.83]];
    // Rotate the entire roll onto the local grade, keeping its circular ends
    // rigid. The three axes are the field tangent, surface normal and bitangent.
    const gx=(gridGround(x+r,z)-gridGround(x-r,z))/(2*r);
    const gz=(gridGround(x,z+r)-gridGround(x,z-r))/(2*r);
    const tangentLength=Math.hypot(1,gx),normalLength=Math.hypot(1,gx,gz);
    const tx=1/tangentLength,ty=gx/tangentLength;
    const nx=-gx/normalLength,ny=1/normalLength,nz=-gz/normalLength;
    const onGrade=(dx,dy,dz)=>[x+tx*dx+nx*dy+ty*nz*dz,
      ty*dx+ny*dy-tx*nz*dz,z+nz*dy+tangentLength/normalLength*dz];
    const rings=profile.map(([u,width])=>Array.from({length:sides},(_,k)=>{
      const a=2*pi*k/sides,offset=u*half;
      const radius=r*width*(1+.012*sin(3*a+phase)+.008*cos(5*a+u));
      const t=radius*cos(a),v=radius*sin(a);
      const dx=axis[0]*offset-sin(angle)*t-cos(angle)*sin(tilt)*v;
      const dz=axis[2]*offset+cos(angle)*t-sin(angle)*sin(tilt)*v;
      const dy=axis[1]*offset+cos(tilt)*v;
      return onGrade(dx,dy,dz);
    }));
    const seat=([X,dy,Z])=>gridGround(X,Z)-dy;
    // The standing roll rests on its flat end. A lying roll bears on the
    // belly and both shoulders; the bevels beyond them curve off the soil.
    const supports=upright?rings[0].map(seat):rings.slice(1,-1).map(ring=>
      Math.max(...ring.filter(p=>p[1]<0).map(seat)));
    const y=Math.min(gridGround(x,z)+(upright?half:r)*normalLength,...supports)-.06;
    for(const ring of rings)for(const p of ring)p[1]+=y;
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides,v=i/sides,w=(i+1)/sides;
      for(let k=1;k<rings.length;k++){
        const u=(profile[k-1][0]+1)*.5,t=(profile[k][0]+1)*.5;
        g.quad(rings[k-1][i],rings[k][i],rings[k][j],rings[k-1][j],col,23,[u,v,t,v,t,w,u,w]);
      }
      for(const end of [0,rings.length-1]){
        const offset=profile[end][0]*half;
        const centre=onGrade(axis[0]*offset,axis[1]*offset,axis[2]*offset);
        centre[1]+=y;
        // Negative U selects the cut end. Side U runs between the two shoulders.
        g.tri(centre,rings[end][i],rings[end][j],col,23,[-2,0,-2+cos(v*2*pi),sin(v*2*pi),-2+cos(w*2*pi),sin(w*2*pi)]);
      }
    }
  }
  // Choose whole groups inside actual cut parcels. A separate hash stream
  // keeps the farms, straw racks and trees at their original seeded positions.
  const baleStations=[[158,-1],[325,1],[550,-1],[650,1],[878,-1],[982,1],[1170,-1],
    [1240,1],[1460,-1],[1490,1],[2320,-1],[2460,1],[2690,-1],[2780,1]];
  for(const [group,[target,side]] of baleStations.entries()){
    const count=3+group%5;
    const candidates=cutMeadows.filter(f=>f.z*side>0 &&
      [412,720,1040,1330,1958,2562,2640,2842].every(x=>Math.abs(x-f.x)>32));
    const score=f=>Math.abs(f.x-target)+Math.abs(f.z*side-49)*.6;
    candidates.sort((a,b)=>score(a)-score(b));
    for(const {A,B,C,D,x,z} of candidates){
      if(overlaps(x,z,10))continue;
      const rolls=[];
      for(let j=0;j<count;j++){
        const id=group*8+j, u=.12+(j%4)*.23+(j<4?0:.10)+.085*(hash(id,31)-.5);
        const v=(j<4?.20:.80)+.22*(hash(id,32)-.5);
        const coord=k=>(1-v)*(A[k]+u*(B[k]-A[k]))+v*(D[k]+u*(C[k]-D[k]));
        const X=coord(0), Z=coord(2);
        if(Math.abs(Z-trackLane(X,side))<3.4 || gridGround(X,Z)<waterY+1.6 ||
          shoreDistance(X,Math.abs(Z),side)<8 || Math.abs(gridGround(X,Z+1)-gridGround(X,Z-1))>.6)break;
        if(rolls.some(([px,pz])=>Math.hypot(px-X,pz-Z)<2.45))break;
        rolls.push([X,Z,id]);
      }
      if(rolls.length!==count)continue;
      for(const roll of rolls)hayBale(...roll);
      occupied.push({x,z,r:9});
      break;
    }
  }
  // Place the garden trees after all buildings, pipework, sheds and rolls have footprints.
  function screensFarm(x,y,z,r,h){
    return farmViews.some(view=>{
      const t=z/view.z;
      return t>0 && t<1 && y+h>1.385+(view.y-1.385)*t &&
        Math.abs(x-view.station-(view.x-view.station)*t)<r+view.width*t;
    });
  }
  const gardenTrees=[];
  for(const {footprint,size,angle} of farmyards){
    const {x,z}=footprint, side=Math.sign(z), co=cos(angle), si=sin(angle);
    const frontCount=size>=.78 && size<1.1?2:1;
    const rearCount=4+Math.floor(hash(x,71)*3);
    for(let j=0;j<frontCount+4+rearCount;j++){
      const front=j<frontCount, wing=j-frontCount;
      for(let attempt=0;attempt<28;attempt++){
        const seed=j*32+attempt, a=hash(x,seed,72), b=hash(x,seed,73);
        const h=(front?5.5+2.7*a:7.5+5.5*a)*Math.sqrt(size);
        const type=[0,2,6,4,1][Math.floor(hash(x,seed,74)*5)];
        const w=h*(type===6?.58:type===2||type===4?.35:.44), r=w*.5+.25;
        let X,Z;
        if(front){
          // In the window projection a crown overlaps one corner, clear of the lamp and silo.
          X=x+(j===0?1:-1)*(4.7+1.8*a)*size;
          Z=z-side*((6.6+4*b)*size+r);
        }else{
          // Widen the back arc when a neighbouring shed occupies the inner yard.
          const reach=1+attempt*.028;
          const u=(wing<4?(wing%2?1:-1)*(9.5+6*a):
            ((wing-4+b)/rearCount-.5)*23)*reach;
          const v=(wing<4?(wing<2?1:8)+4*b:9+8*a)*reach;
          X=x+(co*u-si*v*side)*size;Z=z+(si*u+co*v*side)*size;
        }
        const dx=X-x,dz=Z-z;
        const lx=Math.abs(co*dx+si*dz),lz=Math.abs(-si*dx+co*dz);
        if(Math.hypot(Math.max(0,lx-6.7*size),Math.max(0,lz-5*size))<r ||
          occupied.some(o=>o!==footprint && Math.hypot(X-o.x,Z-o.z)<o.r+r) ||
          gardenTrees.some(t=>Math.hypot(X-t[0],Z-t[2])<r+t[3]*.40) ||
          Math.abs(Z-trackLane(X,side))<1.3+r)continue;
        const y=gridGround(X,Z);
        if(y<waterY+.45 || screensFarm(X,y,Z,r,h))continue;
        const tree=[X,y-.006*h,Z,w,h,type,2*pi*hash(x,seed,75)];
        gardenTrees.push(tree);g.tree(...tree);
        break;
      }
    }
  }
  for(const {footprint,size} of farmyards)footprint.r=Math.max(14,20*size);

  function fieldTree(x,d,s,seed,size){
    const z=d*s;
    // The track-to-landing cone narrows towards the dock across the lake.
    const f=clamp(d/282,0,1);
    const landingView=s<0 && d<287 && x>672+69*f-8 && x<896-149*f+8;
    if(shoreDistance(x,d,s)<5 || landingView ||
      Math.abs(z-trackLane(x,s))<3.4 || overlaps(x,z,3.8) ||
      waterways.some(c=>c.side===s && d>c.near && d<c.far && Math.abs(x-channelX(c,d))<c.width+2))return;
    const y=gridGround(x,z);
    if(y<waterY+.65)return;
    const type=[0,1,2,2,6][Math.floor(5*hash(seed,s,80))];
    const h=(7+6*hash(seed,s,81))*size,w=h*(type===6?.60:type===2?.36:.45);
    if(screensFarm(x,y,z,w*.5+.25,h))return;
    g.tree(x,y-.006*h,z,w,h,type,2*pi*hash(seed,s,82));
  }
  for(const s of [-1,1]){
    // Follow a slanted parcel edge. On the lake side the line ends at the bank.
    for(const [start,end] of [[180,1450],[2180,2980]]){
      for(let station=start+(s>0?49:0);station<=end;station+=114+Math.floor(61*hash(station,s,83))){
        const n=8+Math.floor(7*hash(station,s,84));
        let near=26+8*hash(station,s,85),far=145;
        if(s<0 && station<1450){
          const [bank,opposite]=lake(station);
          far=Math.min(far,bank-10);
          if(far-near<32){near=opposite+11;far=near+69;}
        }
        // Neighbouring ownership bands shift two mesh columns at the headland.
        const edge=xMin+Math.round((station-xMin)/(5*dx))*5*dx;
        const A=warp(edge,near,s),B=warp(edge+2*dx,far,s);
        for(let j=0;j<n;j++){
          const seed=station*17+j,t=(j+.45*hash(seed,s,87))/n;
          fieldTree(A[0]+(B[0]-A[0])*t+2*(hash(seed,s,88)-.5),
            A[1]+(B[1]-A[1])*t,s,seed,.78+.18*hash(seed,s,89));
        }
      }
    }
    // Small groups on the higher of three neighbouring field shoulders leave
    // open space between crowns. Deeper groups continue the broken forest edge.
    for(let station=40;station<3050;station+=34){
      for(let band=0;band<3;band++){
        const seed=station*7+band, cx=station+25*hash(seed,s,90);
        let d=band===0?48+66*hash(seed,s,91):band===1?131+55*hash(seed,s,91):235+84*hash(seed,s,91);
        if(s<0 && station<1650 && band===0)d=Math.min(d,Math.max(17,lake(cx)[0]-12));
        if(s<0 && station<1650 && band>0)d=Math.max(d,lake(cx)[1]+10+band*7);
        let crest=cx;
        for(const candidate of [cx-12,cx+12])
          if(gridGround(candidate,s*d)>gridGround(crest,s*d))crest=candidate;
        const count=band===0?2+Math.floor(3*hash(seed,s,92)):
          4+Math.floor(4*hash(seed,s,92))+(station>2180?2:0);
        for(let j=0;j<count;j++){
          const k=seed*11+j;
          fieldTree(crest+(hash(k,s,93)-.5)*(band===0?12:31),
            d+(hash(k,s,94)-.5)*(band===0?8:18),s,k,.74+.31*hash(k,s,95));
        }
      }
    }
  }
  for(const tree of pendingTrees){
    const [x,y,z,w,h]=tree;
    // Atlas stands expand into individual trees with up to eight metres of crown overhang.
    if(!overlaps(x,z,w*.5) && !screensFarm(x,y,z,w*.5+(w>20?8:.25),h))g.tree(...tree);
  }
  return {heightAt:gridGround,waterLevel:waterY,contacts,overlaps,trackLane};
}
