function createRenderer(gl, boxes) {
  const vert='attribute vec3 pos;attribute vec3 col;uniform mat4 proj,view,model;varying vec3 tint;void main(){tint=col;gl_Position=proj*view*model*vec4(pos,1.0);}';
  const frag='precision mediump float;varying vec3 tint;uniform float ghost;void main(){gl_FragColor=vec4(mix(tint,vec3(0.98,0.78,0.33),ghost),1.0);}';
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('shader');
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('program');
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  let count=0;
  function setGeometry(boxes){
    const data=[];
    for(const box of boxes){
      const pts=vertices(box),rgb=box.gold?[1,.76,.28]:[.14,.87,.62];
      faces.forEach((face,i)=>{const shade=[.68,.84,.55,1,.72,.9][i];
        for(const j of [0,1,2,0,2,3])data.push(...pts[face[j]],...rgb.map(v=>v*shade));});
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
    count=data.length/6;
  }
  setGeometry(boxes);
  const pos=gl.getAttribLocation(program,'pos'),col=gl.getAttribLocation(program,'col');
  const lineBuffer=gl.createBuffer();
  gl.enableVertexAttribArray(pos);
  const loc=name=>gl.getUniformLocation(program,name), P=loc('proj'),V=loc('view'),M=loc('model'),G=loc('ghost');
  gl.enable(gl.DEPTH_TEST);
  function matrices(view, model, highlight){
    gl.uniformMatrix4fv(P,false,view.projectionMatrix);
    gl.uniformMatrix4fv(V,false,view.transform.inverse.matrix);
    gl.uniformMatrix4fv(M,false,model);gl.uniform1f(G,highlight);
  }
  return {setGeometry, lines(view,model,points,selected=false){
    matrices(view,model,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffer);gl.bufferData(gl.ARRAY_BUFFER,points,gl.STREAM_DRAW);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,12,0);
    gl.disableVertexAttribArray(col);
    if(selected)gl.vertexAttrib3f(col,1,.78,.14);else gl.vertexAttrib3f(col,.26,.98,.79);
    gl.drawArrays(gl.LINES,0,points.length/3);
  }, draw(view, model, highlight){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
    gl.enableVertexAttribArray(col);gl.vertexAttribPointer(col,3,gl.FLOAT,false,24,12);

    matrices(view,model,highlight);gl.drawArrays(gl.TRIANGLES,0,count);
  }};
}
function poseMatrix(p,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,p.x,p.y,p.z,1]);
}
const editFields=['editW','editD','editH'].map(el);
let active=false;

function openEditor(adapter, close){
  const events=new AbortController();
  const listen=(node,event,fn)=>node.addEventListener(event,fn,{signal:events.signal});
  const state={phase:'aim',target:null,placed:null,yaw:0,editing:false};
  let backup=null, pointer=null, lastHint='';
  const manual=adapter.manual;
  function refresh(){
    const aim=state.phase==='aim', selected=state.phase==='selected', empty=state.phase==='empty';
    el('aim').hidden=manual || !aim || !!state.target || state.editing;
    el('aim').classList.toggle('ready',!!state.target);
    el('place').hidden=!aim;
    el('place').disabled=!state.target;
    el('resize').hidden=!aim && !selected;
    el('move').hidden=el('remove').hidden=!selected;
    el('cancelMove').hidden=!backup || !aim;
    el('add').hidden=!empty;
    el('actions').hidden=state.editing;
    el('sizeEditor').hidden=!state.editing;
    el('xrSize').hidden=empty || state.editing;
    el('xrSize').textContent='寬 '+fields[0].value+' × 深 '+fields[1].value+' × 高 '+fields[2].value+' mm';
    const hint=state.editing?'調整商品外徑':empty?'物件已刪除。':selected?'拖曳外框可移動；在空白處左右滑動可旋轉。':!aim?'已放置。按住外框拖曳可移動，點一下可編輯。':
      adapter.demo?'點一下網格選位置，再按「放在這裡」。':manual?'點畫面選擇底部位置，左右滑動旋轉。':state.scanHint || '慢慢移動手機找綠色網格，再點想試放的位置。';
    if(lastHint!==hint){el('xrHint').textContent=hint;lastHint=hint;}
    adapter.redraw?.();
  }
  function setTarget(p, hint=''){
    const changed=!!p!==!!state.target || hint!==state.scanHint;
    state.target=p;state.scanHint=hint;
    if(changed)refresh();
  }
  function beginAim(){
    adapter.cancel?.();state.scanHint='';
    state.phase='aim';state.placed=null;state.target=adapter.initialTarget?.()??null;
    refresh();
  }
  listen(el('place'),'click',()=>{
    if(!state.target || state.phase!=='aim')return;
    state.placed={...state.target};state.phase='placed';backup=null;refresh();
  });
  listen(el('resize'),'click',()=>{
    editFields.forEach((input,i)=>input.value=fields[i].value);
    el('sizeError').textContent='';state.editing=true;refresh();
  });
  listen(el('sizeEditor'),'submit',e=>{
    e.preventDefault();
    if(!editFields.every(f=>Number.isFinite(f.valueAsNumber) && f.valueAsNumber>=.1 && f.valueAsNumber<=100000)){
      el('sizeError').textContent='寬、深、高皆須介於 0.1 和 100,000 mm 之間。';return;
    }
    editFields.forEach((input,i)=>fields[i].value=input.value);
    update();adapter.resize?.();state.editing=false;refresh();
  });
  listen(el('cancelSize'),'click',()=>{state.editing=false;refresh();});
  listen(el('move'),'click',()=>{
    backup={p:state.placed,yaw:state.yaw};beginAim();
  });
  listen(el('cancelMove'),'click',()=>{
    if(!backup)return;
    adapter.cancel?.();
    state.placed=backup.p;state.yaw=backup.yaw;state.phase='selected';backup=null;refresh();
  });
  listen(el('remove'),'click',()=>{
    state.phase='empty';state.placed=state.target=backup=null;refresh();
  });
  listen(el('add'),'click',()=>{state.yaw=0;beginAim();});
  listen(el('exit'),'click',close);
  listen(el('overlay'),'beforexrselect',e=>e.preventDefault());
  const surface=el('gesture');
  listen(surface,'pointerdown',e=>{
    if(pointer || state.editing || state.phase==='empty')return;
    surface.setPointerCapture(e.pointerId);
    const onObject=state.placed && adapter.hit(e.clientX,e.clientY);
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:state.yaw,drag:false,
      origin:onObject ? {...state.placed} : null,
      move:onObject ? adapter.startDrag(state.placed,e.clientX,e.clientY) : null,
      rotate:!onObject && (state.phase==='aim' || state.phase==='selected')};
  });
  function drag(e){
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(Math.hypot(dx,dy)>7)pointer.drag=true;
    if(!pointer.drag)return;
    if(pointer.move){
      const position=pointer.move(e.clientX,e.clientY);
      if(position){state.phase='selected';state.placed=position;}
    }else if(pointer.rotate)state.yaw=pointer.yaw+dx*.012;
    refresh();
  }
  listen(surface,'pointermove',e=>{if(pointer?.id===e.pointerId)drag(e);});
  listen(surface,'pointerup',e=>{
    if(pointer?.id!==e.pointerId)return;
    drag(e);
    const tap=!pointer.drag;
    pointer=null;
    if(!tap)return;
    if(state.phase==='aim'){
      if(manual)state.target=adapter.point(e.clientX,e.clientY);
      else adapter.pick(e.clientX,e.clientY);
    }
    if(state.placed)state.phase=adapter.hit(e.clientX,e.clientY)?'selected':'placed';
    refresh();
  });
  function cancelGesture(){
    if(pointer?.drag){
      if(pointer.origin)state.placed=pointer.origin;
      state.yaw=pointer.yaw;
    }
    pointer=null;
    refresh();
  }
  for(const name of ['pointercancel','lostpointercapture']){
    listen(surface,name,e=>{if(pointer?.id===e.pointerId)cancelGesture();});
  }
  el('modeName').textContent=adapter.demo?'網頁試操作 · 模擬平面':manual?'相機構圖 · 比例示意':'AR 實際尺寸';
  document.body.classList.add('xr');
  beginAim();
  return {state,setTarget,cancelGesture,reset(){backup=null;state.editing=false;if(state.phase!=='empty')beginAim();},
    end(){events.abort();document.body.classList.remove('xr');active=false;update();}};
}

// Test the screen ray against the solid envelope, including the open middle of the frame.
function touchesEnvelope(inverse,x,y){
  if(!inverse)return false;
  const r=el('gesture').getBoundingClientRect();
  const nx=2*(x-r.left)/r.width-1,ny=1-2*(y-r.top)/r.height;
  const point=z=>{
    const p=inverse.transformPoint({x:nx,y:ny,z,w:1});
    return [p.x/p.w,p.y/p.w,p.z/p.w];
  };
  const a=point(-1),b=point(1);
  const [w,d,h]=dimensions,lo=[-w/2,0,-d/2],hi=[w/2,h,d/2];
  let near=0,far=1;
  for(let i=0;i<3;i++){
    const v=b[i]-a[i];
    if(Math.abs(v)<1e-9){if(a[i]<lo[i] || a[i]>hi[i])return false;continue;}
    const t1=(lo[i]-a[i])/v,t2=(hi[i]-a[i])/v;
    near=Math.max(near,Math.min(t1,t2));far=Math.min(far,Math.max(t1,t2));
  }
  return near<=far;
}

async function startXR(){
  let session,hitSource,scanner,editor,gl,ended=false;
  try{
    session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test','dom-overlay'],optionalFeatures:['plane-detection'],domOverlay:{root:el('overlay')}});
    session.addEventListener('end',()=>{
      ended=true;scanner?.cancel();hitSource?.cancel();editor?.end();active=false;launch.disabled=false;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },{once:true});
    gl=document.createElement('canvas').getContext('webgl',{alpha:true,xrCompatible:true});
    if(!gl)throw Error('webgl');
    const layer=new XRWebGLLayer(session,gl);session.updateRenderState({baseLayer:layer});
    const local=await session.requestReferenceSpace('local'),viewer=await session.requestReferenceSpace('viewer');
    hitSource=await session.requestHitTestSource({space:viewer});
    if(ended)return;
    const renderer=createRenderer(gl,geometry);
    let inverse=null,initialYaw=null,lastView=null,tracking=false;
    const map=surfaceMap(),ring=new Float32Array(selectedMark);
    scanner=surfaceScanner(session,local,(p,hint)=>editor.setTarget(p,hint));
    function pick(x,y){
      if(!lastView)return;
      scanner.pick(scanRay(lastView,el('gesture').getBoundingClientRect(),x,y));
    }
    function startDrag(base, x, y){
      if(!lastView)return null;
      const rect=el('gesture').getBoundingClientRect();
      const camera=new DOMMatrix(lastView.transform.inverse.matrix);
      const clip=new DOMMatrix(lastView.projectionMatrix).multiply(camera).transformPoint({...base,w:1});
      if(clip.w<=0)return null;
      // Grab anywhere on the frame. Offset the ray to its foot so the first move never snaps.
      const offsetX=rect.left+(1+clip.x/clip.w)*rect.width/2-x;
      const offsetY=rect.top+(1-clip.y/clip.w)*rect.height/2-y;
      return (px,py)=>{
        if(!lastView)return null;
        const ray=scanRay(lastView,el('gesture').getBoundingClientRect(),px+offsetX,py+offsetY);
        return slideOnPlane(ray,base.y);
      };
    }
    editor=openEditor({hit:(x,y)=>touchesEnvelope(inverse,x,y),pick,startDrag,cancel:scanner.cancel,
      resize:()=>renderer.setGeometry(geometry)},()=>session.end());
    function loseTracking(){
      lastView=null;inverse=null;tracking=false;scanner.cancel();map.clear();editor.cancelGesture();
      if(editor.state.phase==='aim')editor.setTarget(null,'追蹤暫停。慢慢移動手機，恢復後再點選位置。');
    }
    session.addEventListener('visibilitychange',()=>{if(session.visibilityState!=='visible')loseTracking();});
    local.addEventListener('reset',()=>{loseTracking();initialYaw=null;editor.reset();});
    function frameLoop(time,frame){
      session.requestAnimationFrame(frameLoop);
      const pose=frame.getViewerPose(local),state=editor.state;
      inverse=null;
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(!pose || !pose.views.length || pose.emulatedPosition || session.visibilityState!=='visible'){if(tracking)loseTracking();return;}
      if(!tracking && state.phase==='aim')editor.setTarget(null);
      tracking=true;
      const firstView=pose.views[0];
      lastView={projectionMatrix:firstView.projectionMatrix,transform:firstView.transform};
      let layers=[];
      if(state.phase==='aim'){
        layers=map.update(frame,local,hitSource,time);
        scanner.tick(frame,time,pose.transform.position);
        if(state.target && initialYaw===null)initialYaw=Math.atan2(pose.transform.position.x-state.target.x,pose.transform.position.z-state.target.z);
      }
      const p=state.placed || state.target;
      const model=p && poseMatrix(p,(initialYaw??0)+state.yaw);
      for(const view of pose.views){
        const vp=layer.getViewport(view);gl.viewport(vp.x,vp.y,vp.width,vp.height);
        for(const surface of layers)renderer.lines(view,surface.model,surface.lines);
        if(!model || state.phase==='empty')continue;
        if(state.phase==='aim')renderer.lines(view,model,ring,true);
        renderer.draw(view,model,state.phase==='aim'?.85:state.phase==='selected'?.42:0);
        if(state.placed && !inverse)inverse=new DOMMatrix(view.projectionMatrix).multiply(new DOMMatrix(view.transform.inverse.matrix)).multiply(new DOMMatrix(model)).inverse();
      }
    }
    session.requestAnimationFrame(frameLoop);
  }catch(error){
    if(session && !ended)await session.end().catch(()=>{});
    active=false;launch.disabled=false;
    el('hint').textContent=error.name==='NotAllowedError'?'請允許 AR 相機權限後再試。':'這台裝置無法啟動地面追蹤，可選「開啟相機構圖」或使用照片比對。';
  }
}

async function startCamera(demo=false){
  const video=el('cameraVideo'),canvas=el('cameraFrame'),ctx=canvas.getContext('2d');
  let stream,editor,observer,hitFaces=[];
  function close(){
    el('overlay').classList.remove('simulated');observer?.disconnect();window.removeEventListener('pagehide',close);
    stream?.getTracks().forEach(track=>track.stop());video.srcObject=null;
    canvas.hidden=video.hidden=true;editor?.end();active=false;el('manual').disabled=false;
  }
  try{
    if(!demo){
      stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});
      video.srcObject=stream;await video.play();video.hidden=false;
    }
    el('overlay').classList.toggle('simulated',demo);
    canvas.hidden=false;
    const pixelsPerMeter=Math.min(innerWidth*.58/Math.max(dimensions[0],dimensions[1]),innerHeight*.38/dimensions[2]);
    const point=(x,y)=>{
      const r=canvas.getBoundingClientRect();
      return {x:(x-r.left)/r.width,y:(y-r.top)/r.height};
    };
    function draw(){
      if(!editor)return;
      const {state}=editor,rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
      const ratio=Math.min(devicePixelRatio||1,2);
      if(canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)){
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      }
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);hitFaces=[];
      const p=state.placed || state.target;
      if(!p || state.phase==='empty')return;
      const s=Math.sin(state.yaw+.35),c=Math.cos(state.yaw+.35),k=pixelsPerMeter;
      function project([x,y,z]){
        const depth=-s*x+c*z;
        return [p.x*w+(c*x+s*z)*k,p.y*h+(.23*depth-.973*y)*k,depth*.973+y*.23];
      }
      const polys=[];
      for(const box of geometry){
        const pts=vertices(box).map(project);
        for(const f of faces){
          const corners=f.map(i=>pts[i]);
          polys.push({corners,z:corners.reduce((n,v)=>n+v[2],0),gold:box.gold});
        }
      }
      function path(points){
        const shape=new Path2D();shape.moveTo(points[0][0],points[0][1]);
        for(const v of points.slice(1))shape.lineTo(v[0],v[1]);shape.closePath();return shape;
      }
      for(const poly of polys.sort((a,b)=>a.z-b.z)){
        ctx.fillStyle=poly.gold || state.phase==='aim'?'#ffce60':state.phase==='selected'?'#b1ffe2':'#50dcb3';
        const shape=path(poly.corners);ctx.fill(shape);ctx.strokeStyle='#274337';ctx.lineWidth=.65;ctx.stroke(shape);
      }
      const [width,depth,height]=dimensions;
      const bounds=vertices({lo:[-width/2,0,-depth/2],hi:[width/2,height,depth/2]}).map(project);
      hitFaces=faces.map(f=>path(f.map(i=>bounds[i])));
    }
    editor=openEditor({manual:true,demo,point,startDrag(base,x,y){
      const grab=point(x,y);
      return (px,py)=>{
        const now=point(px,py);
        const clamp=n=>Math.max(0,Math.min(1,n));
        return {x:clamp(base.x+now.x-grab.x),y:clamp(base.y+now.y-grab.y)};
      };
    },initialTarget:()=>({x:.5,y:.60}),redraw:draw,
      hit:(x,y)=>{const r=canvas.getBoundingClientRect();ctx.save();ctx.resetTransform();
        const hit=hitFaces.some(shape=>ctx.isPointInPath(shape,x-r.left,y-r.top));ctx.restore();return hit;}
    },close);
    observer=new ResizeObserver(draw);observer.observe(canvas);draw();
    window.addEventListener('pagehide',close);
    stream?.getVideoTracks()[0]?.addEventListener('ended',close,{once:true});
  }catch(error){close();if(demo){el('hint').textContent='無法載入模擬畫面，請重新整理後再試。';return;}el('hint').textContent=error.name==='NotAllowedError'?'未取得相機權限。請在瀏覽器允許相機，或使用下方的照片比對。':'無法讀取相機。可使用下方的照片比對尺寸。';el('photo').open=true;}
}
const mobile=/Android|iPhone|iPad/i.test(navigator.userAgent) || useQuickLook;
function startDemo(){
  if(active || !dimensions)return;
  active=true;startCamera(true);
}
el('demo').onclick=startDemo;

if(navigator.mediaDevices?.getUserMedia){
  el('manual').hidden=false;
  el('manual').onclick=()=>{
    if(active || !dimensions)return;
    active=true;el('manual').disabled=true;startCamera();
  };
}
if(useQuickLook){
  apple.lastChild.textContent='開啟 AR 相機（Apple AR）';
  el('hint').textContent='Apple AR 可查看實際比例。若要在相機內編輯寬、深、高，請選相機構圖；外框會固定在畫面上，比例僅供示意。';
}else if(!mobile && location.protocol==='https:'){
  try {makePhoneQR(el('phoneQR'),location.origin+location.pathname);}catch{
    el('phoneQR').hidden=true;
    el('phoneHint').textContent='在手機瀏覽器開啟這個網址：'+location.origin+location.pathname;
  }
  el('qrbox').hidden=false;launch.textContent='用手機掃碼開啟 AR 相機';
  el('hint').textContent='請用手機掃描下方 QR Code，在手機瀏覽器開啟本頁，再按「開啟 AR 相機」。';
  launch.onclick=()=>el('qrbox').scrollIntoView({block:'nearest'});
}else{
  launch.onclick=()=>{
    if(active || !dimensions)return;
    if(!navigator.xr){el('hint').textContent='此瀏覽器未提供地面追蹤，可改用相機構圖（比例示意）或照片比對。';return;}
    active=true;launch.disabled=true;startXR();
  };
}
