function buildFrame(w, d, h) {
  const t = Math.min(.012, w / 14, d / 4, h / 20);
  const boxes = [];
  const add = (lo, hi, gold = false) => boxes.push({lo, hi, gold});
  const xs = [-w / 2, w / 2 - t], zs = [-d / 2, d / 2 - t];
  for (const z of zs) {
    for (const x of xs) add([x,0,z], [x+t,h,z+t]);
    for (const y of [0,h-t]) add([xs[0]+t,y,z], [xs[1],y+t,z+t]);
  }
  for (const x of xs) for (const y of [0,h-t]) {
    add([x,y,zs[0]+t], [x+t,y+t,zs[1]]);
  }
  for (let i=1; i*.1 < h-2*t && i<=200; i++) {
    const x=xs[0]+t, y=i*.1;
    add([x,y-t/6,d/2-t/3], [x+Math.min(w-2*t,(i%5 ? 1.6 : 3.3)*t),y+t/6,d/2],true);
  }
  return boxes;
}
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]];
function vertices(box) {
  return Array.from({length:8},(_,i)=>box.lo.map((v,k)=>(i & (1<<k)) ? box.hi[k] : v));
}
function usdz(boxes) {
  let source='#usda 1.0\n(\n defaultPrim = "Envelope"\n metersPerUnit = 1\n upAxis = "Y"\n)\ndef Xform "Envelope" {\n';
  for(const gold of [false,true]){
    const parts=boxes.filter(b=>b.gold===gold);
    if (!parts.length) continue;
    const id=gold?'Gold':'Teal', color=gold?'(1, 0.52, 0.04)':'(0.015, 0.42, 0.30)';
    source+='def Material "'+id+'" {\n token outputs:surface.connect = </Envelope/'+id+'/S.outputs:surface>\n def Shader "S" {\n uniform token info:id = "UsdPreviewSurface"\n color3f inputs:diffuseColor = '+color+'\n token outputs:surface\n }\n}\n';
    source+='def Mesh "'+id+'Parts" (\n prepend apiSchemas = ["MaterialBindingAPI"]\n) {\n';
    source+='point3f[] points = ['+parts.flatMap(vertices).map(p=>'('+p.map(n=>Number(n.toPrecision(9))).join(',')+')').join(',')+']\n';
    source+='int[] faceVertexCounts = ['+Array(parts.length*6).fill(4).join(',')+']\n';
    source+='int[] faceVertexIndices = ['+parts.flatMap((b,i)=>faces.flat().map(n=>8*i+n)).join(',')+']\n';
    source+='uniform token subdivisionScheme = "none"\nrel material:binding = </Envelope/'+id+'>\n}\n';
  }
  const enc=new TextEncoder(), data=enc.encode(source+'}\n'), name=enc.encode('Envelope.usda');
  let crc=0xffffffff;
  for(const b of data){crc^=b; for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  crc=(~crc)>>>0;
  const c=64+data.length,e=c+46+name.length, bytes=new Uint8Array(e+22), view=new DataView(bytes.buffer);
  const u16=(offset,n)=>view.setUint16(offset,n,true), u32=(offset,n)=>view.setUint32(offset,n,true);
  u32(0,0x04034b50);u16(4,20);u16(12,33);u32(14,crc);u32(18,data.length);u32(22,data.length);
  u16(26,name.length);u16(28,34-name.length);bytes.set(name,30);u16(30+name.length,0x1986);u16(32+name.length,30-name.length);
  bytes.set(data,64);
  u32(c,0x02014b50);u16(c+4,20);u16(c+6,20);u16(c+14,33);u32(c+16,crc);
  u32(c+20,data.length);u32(c+24,data.length);u16(c+28,name.length);bytes.set(name,c+46);
  u32(e,0x06054b50);u16(e+8,1);u16(e+10,1);u32(e+12,46+name.length);u32(e+16,c);
  return bytes;
}
