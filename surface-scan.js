// Measurements are in metres in the WebXR local reference space.
function gridForBoundary(polygon) {
  if (polygon.length < 3) return [];
  const lines = [];
  const segment = (a, b) => lines.push(a.x, .004, a.z, b.x, .004, b.z);
  for (let i = 0; i < polygon.length; i++) segment(polygon[i], polygon[(i + 1) % polygon.length]);
  for (const axis of ['x', 'z']) {
    const other = axis === 'x' ? 'z' : 'x';
    const values = polygon.map(p => p[axis]);
    const low = Math.min(...values), high = Math.max(...values);
    const step = Math.max(.1, Math.ceil((high - low) / 80 * 10) / 10);
    for (let k = Math.ceil(low / step); k * step < high; k++) {
      const at = k * step, cuts = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i], b = polygon[(i + 1) % polygon.length];
        if ((a[axis] > at) === (b[axis] > at)) continue;
        const t = (at - a[axis]) / (b[axis] - a[axis]);
        cuts.push(a[other] + t * (b[other] - a[other]));
      }
      cuts.sort((a, b) => a - b);
      for (let j = 1; j < cuts.length; j += 2) {
        segment({[axis]:at, [other]:cuts[j-1]}, {[axis]:at, [other]:cuts[j]});
      }
    }
  }
  return lines;
}

function scanRay(view, rect, x, y) {
  const clip = {x: 2 * (x - rect.left) / rect.width - 1, y: 1 - 2 * (y - rect.top) / rect.height, z: -1, w: 1};
  const eye = new DOMMatrix(view.projectionMatrix).inverse().transformPoint(clip);
  const v = new DOMMatrix(view.transform.matrix).transformPoint({x:eye.x / eye.w, y:eye.y / eye.w, z:eye.z / eye.w, w:0});
  const length = Math.hypot(v.x, v.y, v.z);
  return new XRRay(view.transform.position, {x:v.x/length, y:v.y/length, z:v.z/length, w:0});
}

function horizontalHit(frame, source, local) {
  // Take the nearest physical intersection. A wall must not select a floor behind it.
  const hit = frame.getHitTestResults(source)[0]?.getPose(local);
  if (!hit || hit.transform.matrix[5] < .97) return null;
  const {x,y,z} = hit.transform.position;
  return {x,y,z};
}

function surfaceScanner(session, local, report) {
  let serial = 0, request = null;
  function cancel() {
    serial++;
    request?.source?.cancel();
    request = null;
  }
  async function pick(ray) {
    cancel();
    const token = serial;
    const job = {source:null, deadline:performance.now()+2400, first:null, count:0};
    request = job;
    report(null, '正在掃描你點的位置…');
    try {
      const source = await session.requestHitTestSource({space:local, offsetRay:ray, entityTypes:['plane']});
      if (serial !== token) { source.cancel(); return; }
      job.source = source;
    } catch {
      if (serial === token) {cancel();report(null,'此點無法掃描。請移動手機，再點一次。');}
    }
  }
  function tick(frame, time, eye) {
    if (!request) return;
    if (time > request.deadline) {
      cancel();report(null,'這一點還沒辨識到穩定的水平面。換個角度再點，或點另一處。');return;
    }
    if (!request.source) return;
    const p = horizontalHit(frame, request.source, local);
    if (!p) {request.count=0;request.first=null;return;}
    const last = request.first;
    if (!last || Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)>.035) {
      request.first=p;request.count=1;return;
    }
    if (++request.count < 3) return;
    cancel();
    const drop=Math.round((eye.y-p.y)*100);
    const height=drop>=0?'低於鏡頭約 '+drop+' cm':'高於鏡頭約 '+Math.abs(drop)+' cm';
    report(p,'黃圈是所選位置（'+height+'）。確認高度後放置，或點別處重選。');
  }
  return {pick,tick,cancel};
}

const sampleMark=gridForBoundary([{x:-.035,z:-.035},{x:.035,z:-.035},{x:.035,z:.035},{x:-.035,z:.035}]);
const selectedMark=[];
for(let i=0;i<40;i++){
  for(const radius of [.075,.082]){
    const a=i*Math.PI/20,b=(i+1)*Math.PI/20;
    selectedMark.push(radius*Math.cos(a),.009,radius*Math.sin(a),radius*Math.cos(b),.009,radius*Math.sin(b));
  }
}

function surfaceMap() {
  let cache = new WeakMap();
  const samples = new Map();
  const identity = poseMatrix({x:0,y:0,z:0},0);
  function update(frame, local, source, time) {
    const layers = [];
    let planes;
    try { planes = frame.detectedPlanes; } catch { /* optional module */ }
    for (const plane of planes || []) {
      if (plane.orientation === 'vertical') continue;
      const pose = frame.getPose(plane.planeSpace, local);
      if (!pose || pose.transform.matrix[5]<.97) continue;
      let entry=cache.get(plane);
      if (!entry || entry.time!==plane.lastChangedTime) {
        entry={time:plane.lastChangedTime, lines:new Float32Array(gridForBoundary(plane.polygon))};
        cache.set(plane,entry);
      }
      if(entry.lines.length)layers.push({model:pose.transform.matrix,lines:entry.lines});
    }
    if(layers.length) return layers;
    const p=horizontalHit(frame,source,local);
    if(p){
      const key=[p.x,p.y,p.z].map(n=>Math.round(n/.07)).join(',');
      samples.delete(key);samples.set(key,{p,time});
    }
    const lines=[];
    for(const [key,s] of samples){
      if(time-s.time>5500 || samples.size>96){samples.delete(key);continue;}
      for(let i=0;i<sampleMark.length;i+=3)lines.push(sampleMark[i]+s.p.x,sampleMark[i+1]+s.p.y,sampleMark[i+2]+s.p.z);
    }
    return lines.length?[{model:identity,lines:new Float32Array(lines)}]:[];
  }
  return {update,clear(){samples.clear();cache=new WeakMap();}};
}

// The drag stays on the original horizontal plane, including when the camera sees a tabletop.
function slideOnPlane(ray, height) {
  if (Math.abs(ray.direction.y)<.015) return null;
  const distance=(height-ray.origin.y)/ray.direction.y;
  if (!(distance>0 && distance<100)) return null;
  return {x:ray.origin.x+distance*ray.direction.x, y:height, z:ray.origin.z+distance*ray.direction.z};
}
