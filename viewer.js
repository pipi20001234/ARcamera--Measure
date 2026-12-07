const el=id=>document.getElementById(id);
const fields=['w','d','h'].map(el), defaults=[570,59.2,965];
let dimensions, geometry=[], turn=.55, appleURL, photoImage, picks=[], sideView=false;
const apple=el('apple'), launch=el('launch'), screenCanvas=el('preview');
const useQuickLook=apple.relList.supports?.('ar') && (navigator.maxTouchPoints>0);
function update() {
  const mm=fields.map(i=>i.valueAsNumber);
  const ok=mm.every(n=>Number.isFinite(n) && n>=.1 && n<=100000);
  dimensions=ok?mm.map(n=>n/1000):null;
  el('error').textContent=ok?'':'請將三個尺寸都設在 0.1 到 100,000 mm 之間。';
  launch.disabled=!ok;el('manual').disabled=!ok;el('demo').disabled=!ok;
  apple.hidden=!ok || !useQuickLook; launch.hidden=!!useQuickLook && ok;
  geometry=ok?buildFrame(...dimensions):[];
  if(appleURL) URL.revokeObjectURL(appleURL);
  if(useQuickLook && ok) {
    appleURL=URL.createObjectURL(new Blob([usdz(geometry)],{type:'model/vnd.usdz+zip'}));
    apple.href=appleURL+'#allowsContentScaling=0';
  }
  drawPreview(); drawPhoto();
}
function drawPreview() {
  const canvas=screenCanvas, ctx=canvas.getContext('2d'), rect=canvas.getBoundingClientRect();
  const W=rect.width,H=rect.height, ratio=Math.min(devicePixelRatio || 1,2);
  canvas.width=Math.max(1,Math.round(W*ratio));canvas.height=Math.max(1,Math.round(H*ratio));
  ctx.scale(ratio,ratio);ctx.strokeStyle='#20443a';ctx.lineWidth=1;
  for(let x=0;x<W;x+=26){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=0;y<H;y+=26){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  if(!dimensions)return;
  const [w,d,h]=dimensions,c=Math.cos(turn),s=Math.sin(turn),pitch=.24;
  const scale=Math.min((W-60)/Math.max(.0001,Math.abs(c)*w+Math.abs(s)*d),(H-58)/(h*Math.cos(pitch)+(Math.abs(s)*w+Math.abs(c)*d)*Math.sin(pitch)));
  const project=([x,y,z])=>{
    const lateral=c*x+s*z, forward=-s*x+c*z, vertical=y-h/2;
    return [W/2+lateral*scale,H/2-3+(-vertical*Math.cos(pitch)+forward*Math.sin(pitch))*scale,forward*Math.cos(pitch)+vertical*Math.sin(pitch)];
  };
  const polygons=[];
  for(const b of geometry){
    const pts=vertices(b).map(project);
    faces.forEach((face,i)=>{
      const a=face.map(k=>pts[k]);
      polygons.push({a,depth:a.reduce((sum,p)=>sum+p[2],0)/4,fill:b.gold?'#ffd46d':['#53b49a','#68d6aa','#29856d','#a4f5c9','#3a927d','#72e2b4'][i]});
    });
  }
  polygons.sort((a,b)=>a.depth-b.depth);
  for(const {a,fill} of polygons){ctx.beginPath();ctx.moveTo(...a[0].slice(0,2));for(const p of a.slice(1))ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
}
let dragX=null;
screenCanvas.onpointerdown=e=>{dragX=e.clientX;screenCanvas.setPointerCapture(e.pointerId);};
screenCanvas.onpointermove=e=>{if(dragX==null)return;turn+=(e.clientX-dragX)*.012;dragX=e.clientX;drawPreview();};
screenCanvas.onpointerup=screenCanvas.onpointercancel=()=>{dragX=null;};
fields.forEach(input=>input.addEventListener('input',update));
el('reset').onclick=()=>{fields.forEach((input,i)=>input.value=defaults[i]);update();};
new ResizeObserver(drawPreview).observe(screenCanvas);
function drawPhoto(){
  if(!photoImage)return;
  const canvas=el('picture'),ctx=canvas.getContext('2d');
  canvas.width=photoImage.width;canvas.height=photoImage.height;ctx.drawImage(photoImage,0,0);
  const r=Math.max(3,canvas.width*.006);
  ctx.strokeStyle='#ffcf64';ctx.fillStyle='#ffcf64';ctx.lineWidth=r*.55;
  for(const p of picks.slice(0,2)){ctx.beginPath();ctx.arc(...p,r,0,Math.PI*2);ctx.fill();}
  if(picks.length>=2){
    const [a,b]=picks;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    if(picks[2] && dimensions){
      const [x,y]=picks[2], [w,d,h]=dimensions, ux=(b[0]-a[0])/.297,uy=(b[1]-a[1])/.297;
      const span=sideView?d:w;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-uy*span,y+ux*span);
      ctx.lineTo(x-uy*span+ux*h,y+ux*span+uy*h);ctx.lineTo(x+ux*h,y+uy*h);ctx.closePath();
      ctx.fillStyle='#23d69836';ctx.strokeStyle='#22de99';ctx.fill();ctx.stroke();
    }
  }
  el('photoHint').textContent=['先點 A4 紙一條長邊的下端。','再點同一條長邊的上端（相距 29.7 公分）。','點照片中要放外框的左下角。','再點照片可移動外框。綠框依 A4 紙的比例估算。'][picks.length];
}
el('file').onchange=()=>{
  const file=el('file').files[0];if(!file)return;
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{
    const ratio=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    photoImage=document.createElement('canvas');photoImage.width=Math.round(img.naturalWidth*ratio);photoImage.height=Math.round(img.naturalHeight*ratio);
    photoImage.getContext('2d').drawImage(img,0,0,photoImage.width,photoImage.height);URL.revokeObjectURL(url);
    picks=[];el('calibrate').hidden=false;drawPhoto();
  };
  img.onerror=()=>{URL.revokeObjectURL(url);el('calibrate').hidden=false;el('photoHint').textContent='無法讀取照片，請選擇 JPG 或 PNG。';};img.src=url;
};
el('picture').onclick=e=>{
  if(!photoImage)return;
  const b=e.currentTarget.getBoundingClientRect(),p=[(e.clientX-b.left)*photoImage.width/b.width,(e.clientY-b.top)*photoImage.height/b.height];
  if(picks.length===1 && Math.hypot(p[0]-picks[0][0],p[1]-picks[0][1])<3)return;
  if(picks.length>=2)picks[2]=p;else picks.push(p);drawPhoto();
};
el('again').onclick=()=>{picks=[];drawPhoto();};
el('side').onclick=()=>{sideView=!sideView;el('side').textContent=sideView?'切換至正面':'切換至側面';drawPhoto();};
update();
