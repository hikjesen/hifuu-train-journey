// Radiance of two seated passengers as seen in the main pane. Metres in car space.
// Reflecting their common seat depth across the glass gives a fixed virtual image.
const COMPANIONS = {left:-1.12, bottom:.71, width:2.12, height:1.03, seatZ:-.64, coverStart:.35, coverFull:.92, strength:.49};
const PANE_Z = 1.52;
const COMPANION_IMAGE_Z = -2*PANE_Z-COMPANIONS.seatZ;

function makeCompanionReflection(){
  const width=640,height=320;
  const make=()=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c;};
  const sketch=make(),ink=sketch.getContext('2d');
  function wash(x0,y0,x1,y1,stops){
    const g=ink.createLinearGradient(x0,y0,x1,y1);
    for(const [offset,color] of stops)g.addColorStop(offset,color);
    return g;
  }
  function shape(path,fill){ink.fillStyle=fill;ink.fill(new Path2D(path));}

  // Renko in profile. Light catches the lip of the felt, her cheek and turned collar.
  shape('M56 294 Q66 231 89 210 Q111 193 135 178 L141 148 Q151 134 166 144 L173 178 Q184 188 204 193 Q221 201 231 231 L244 295Z',
    wash(92,197,205,248,[[0,'#6b5850'],[.50,'#a28a72'],[.73,'#8f7462'],[1,'#534a47']]));
  shape('M126 178 Q139 169 141 151 L170 141 Q165 162 174 178 L185 185 Q173 192 161 200Z','#a28168');
  shape('M116 111 Q118 83 151 83 Q179 83 180 107 Q181 117 186 124 L194 132 Q194 135 187 136 L186 142 Q188 145 184 148 Q182 158 170 159 Q155 159 145 151 Q126 145 116 127Z',
    wash(121,110,189,136,[[0,'#554a42'],[.48,'#8c725b'],[.80,'#bd9678'],[1,'#dbc0a0']]));
  shape('M109 102 Q130 82 173 95 Q179 108 168 120 Q166 107 161 111 Q149 119 153 138 Q155 151 147 156 L151 166 Q140 164 136 155 Q129 166 115 165 Q122 157 120 149 Q111 157 103 154 Q112 138 107 130 Q102 118 109 102Z','#504642');
  shape('M89 107 C100 102 107 98 110 92 L109 68 Q108 57 117 56 L132 60 Q144 65 154 56 Q164 48 171 54 L178 90 Q189 95 207 89 Q214 89 208 96 C190 106 153 113 116 116 Q88 118 83 114 Q80 111 89 107Z',
    wash(129,53,147,115,[[0,'#836e5c'],[.28,'#4b4645'],[.76,'#494245'],[1,'#927762']]));
  shape('M110 88 Q138 94 176 79 L178 89 Q146 102 108 99Z','#c3aa8c');
  shape('M84 111 Q123 117 166 104 Q193 97 209 92 Q197 104 157 113 Q105 123 85 116Z','#a08b75');
  shape('M133 176 Q148 189 162 192 L150 210 L132 200 L121 181Z','#c1aa8f');
  shape('M163 192 L176 179 L187 186 L178 203Z','#b69c83');
  shape('M159 194 L168 190 L174 198 L167 203 L172 222 L162 229 L159 207 L153 202Z','#5f4f4b');

  // Merry turns toward the felt brim. The lamp leaves a broader pool on her waves.
  shape('M382 297 Q384 233 406 211 Q418 199 435 186 L450 165 L484 163 Q493 180 507 187 Q539 193 556 220 Q569 246 575 297Z',
    wash(404,215,554,228,[[0,'#92747a'],[.34,'#ac8891'],[.70,'#826976'],[1,'#60545c']]));
  shape('M448 169 Q458 160 461 148 L484 144 Q476 169 491 182 Q476 199 457 203 L436 189Z','#ad8b73');
  shape('M445 93 Q467 78 482 99 Q498 114 489 137 Q487 155 470 162 Q455 168 443 159 Q438 155 436 149 L432 147 L433 142 L426 140 Q423 138 428 133 L434 124 Q432 105 445 93Z',
    wash(429,129,482,133,[[0,'#dbc0a1'],[.4,'#c29a7c'],[1,'#886e61']]));
  shape('M430 115 Q424 95 439 81 Q460 61 483 75 Q508 82 511 111 Q519 124 514 140 Q508 154 516 165 Q528 182 516 195 Q513 201 519 210 Q505 208 499 198 Q501 212 482 217 Q488 206 480 200 Q466 191 472 178 Q462 186 465 197 Q454 189 458 175 Q461 162 467 146 Q473 129 463 111 Q458 106 456 101 Q444 116 431 123Z',
    wash(431,106,514,159,[[0,'#d7bb91'],[.28,'#c5a67e'],[.56,'#9b806a'],[.72,'#c3a786'],[1,'#887163']]));
  shape('M487 107 Q507 123 497 142 Q488 159 497 174 Q508 191 499 203 Q505 186 489 174 Q482 162 491 143 Q500 124 487 107Z','#dec19b');
  shape('M446 175 Q433 184 421 194 Q430 204 452 208 Q478 215 508 197 L501 189 Q482 199 458 193Z','#b3979b');
  shape('M421 197 Q427 204 437 209 Q453 218 476 215 Q455 225 435 216Z','#816674');
  shape('M425 99 Q420 93 426 86 Q421 78 431 73 Q431 63 441 62 Q446 52 459 57 Q472 48 483 57 Q494 55 498 64 Q512 68 511 79 Q521 86 516 95 L508 109 Q487 88 469 87 Q443 82 425 99Z',
    wash(454,58,479,106,[[0,'#d3bdab'],[.57,'#b5a399'],[1,'#917e80']]));
  shape('M424 97 Q449 78 473 86 Q500 91 511 105 L507 114 Q490 95 472 93 Q446 86 425 103Z','#89717a');
  shape('M500 101 Q501 87 514 86 Q520 93 513 104 Q527 100 534 110 Q529 118 514 112 L528 133 L518 128 L507 113Z','#9b7f8b');

  // Defocus in the reflected image, before the view projects it. Shoulders
  // vanish into the unlit seat and have no rectangular lower edge.
  const fade=wash(0,0,0,height,[[0,'#fff'],[.49,'#fff'],[.67,'rgba(255,255,255,.81)'],[.94,'rgba(255,255,255,0)'],[1,'transparent']]);
  ink.globalCompositeOperation='destination-in';ink.fillStyle=fade;ink.fillRect(0,0,width,height);
  const plate=make(),out=plate.getContext('2d');
  out.filter='blur(3.2px)';out.drawImage(sketch,0,0);
  return plate;
}
