const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
function smooth(a, b, x) { const k=clamp((x-a)/(b-a),0,1); return k*k*(3-2*k); }
const sub3 = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross3 = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function norm3(a){const n=Math.hypot(...a)||1; return a.map(x=>x/n);}
const paintCache = new Map();
function paint(hex){
  if(Array.isArray(hex)) return hex;
  if(paintCache.has(hex)) return paintCache.get(hex);
  let s=hex.replace('#','');
  if(s.length===3)s=s.split('').map(c=>c+c).join('');
  const k=parseInt(s,16), c=[(k>>16&255)/255,(k>>8&255)/255,(k&255)/255]; paintCache.set(hex,c);return c;
}
const lerp = (a, b, t) => a + (b - a) * t;
function noiseSheet(){
  const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size);
  const hash=(x,y,k)=>{let n=Math.imul(x+1933,0x9e3779b1)^Math.imul(y+911,0x85ebca6b)^Math.imul(k+35,0xc2b2ae35);n^=n>>>16;n=Math.imul(n,0x45d9f3b);n^=n>>>16;return (n>>>0)/4294967295;};
  function noise(x,y,f,k){let i=Math.floor(x*f),j=Math.floor(y*f),a=x*f-i,b=y*f-j;a*=a*(3-2*a);b*=b*(3-2*b);
    const mask=f-1;const at=(a,b)=>hash(a&mask,b&mask,k);
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,p=(y*size+x)*4;
    img.data[p]=255*(.46*noise(u,v,4,1)+.27*noise(u,v,8,2)+.17*noise(u,v,16,8)+.1*noise(u,v,32,10));
    img.data[p+1]=255*(.49*noise(u,v,16,4)+.29*noise(u,v,32,3)+.22*noise(u,v,64,2));
    img.data[p+2]=255*hash(x,y,12);img.data[p+3]=255;
  }ctx.putImageData(img,0,0);return canvas;
}
function cameraFrame(yaw,pitch,roll=0){
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch),sr=Math.sin(roll),cr=Math.cos(roll);
  const f=[sy*cp,sp,-cy*cp],r=[cy,0,sy],u=[-sy*sp,cp,cy*sp];
  return {f,r:r.map((v,i)=>v*cr+u[i]*sr),u:u.map((v,i)=>v*cr-r[i]*sr)};
}
