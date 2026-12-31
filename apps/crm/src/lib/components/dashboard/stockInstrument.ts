import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, DynamicDrawUsage, Color, Group, DirectionalLight, InstancedMesh, Sphere, Vector3,
  Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, Raycaster, Scene,
  Shape, Path, ExtrudeGeometry, TorusGeometry, Vector2, WebGLRenderer
} from 'three';

export interface WheelData {
  values:number[];
  active:number;
  byState:boolean;
}

// The same four calibrated segments as the accessible stock legend. Angles
// represent actual shares. Depth and light are reserved for the active segment.
const start = 1.25*Math.PI;
const span = 1.5*Math.PI;
const graphite = [0xe3e6e9,0x939599,0x55585e,0xf01024];
const status = [0xe3e6e9,0xdfa055,0xfa2937,0x242529];
const material = (color:number, metalness=.36, roughness=.35) =>
  new MeshStandardMaterial({ color, metalness, roughness });

function segment(r:number,outer:number,from:number,angle:number,depth:number,bevel:number) {
  const shape = new Shape();
  const to = from - angle;
  shape.absarc(0,0,outer,from,to,true);
  shape.lineTo(r*Math.cos(to),r*Math.sin(to));
  shape.absarc(0,0,r,to,from,false);
  shape.closePath();
  const rim=Math.min(bevel,angle*.09);
  return new ExtrudeGeometry(shape, {
    depth, curveSegments:Math.max(3, Math.ceil(27*angle)),
    bevelEnabled:rim>0,bevelThickness:rim,bevelSize:rim,bevelSegments:2,
  });
}
/** A bevelled ribbon with a fixed set of faces. Only the polar coordinates
 * change during a sweep. This also keeps ray picking on the visible arc. */
function makeSweep() {
  const count=96;
  // radius, height, radial and axial components of the surface normal
  const profile=[
    [.726,0,-1,0],[.726,.093,-1,0],[.73,.107,-.707,.707],[.744,.112,0,1],
    [.95,.112,0,1],[.964,.107,.707,.707],[.968,.093,1,0],[.968,0,1,0]
  ] as const;
  const stride=profile.length;
  const caps=(count+1)*stride;
  const mesh=new BufferGeometry();
  const geometry=new BufferAttribute(new Float32Array((caps+8)*3),3).setUsage(DynamicDrawUsage);
  const normals=new BufferAttribute(new Float32Array((caps+8)*3),3).setUsage(DynamicDrawUsage);
  mesh.setAttribute('position',geometry);
  mesh.setAttribute('normal',normals);
  mesh.boundingSphere=new Sphere(new Vector3(),1.1);
  const triangles:number[]=[];
  for(let i=0;i<count;i++)for(let j=0;j<stride-1;j++){
    const a=i*stride+j,b=a+stride;
    triangles.push(a,b,a+1,b,b+1,a+1);
  }
  triangles.push(caps,caps+1,caps+2,caps+1,caps+3,caps+2,
                 caps+4,caps+6,caps+5,caps+5,caps+6,caps+7);
  mesh.setIndex(triangles);
  let startAt=Number.NaN, extent=0;
  function sweep(from:number,angle:number) {
    if(from===startAt&&angle===extent)return;
    startAt=from;extent=angle;
    for(let i=0;i<=count;i++){
      const theta=from-angle*i/count;
      const x=Math.cos(theta),y=Math.sin(theta);
      for(let j=0;j<stride;j++){
        const [radius,z,n,vertical]=profile[j]!;
        geometry.setXYZ(i*stride+j,x*radius,y*radius,z);
        normals.setXYZ(i*stride+j,x*n,y*n,vertical);
      }
      if(i===0||i===count){
        const edge=i===0?caps:caps+4, sign=i===0?1:-1;
        for(let j=0;j<4;j++){
          const radius=j<2?.726:.968;
          geometry.setXYZ(edge+j,x*radius,y*radius,(j%2)*.107);
          normals.setXYZ(edge+j,-sign*y,sign*x,0);
        }
      }
    }
    geometry.needsUpdate=normals.needsUpdate=true;
  }
  return {mesh,sweep};
}
function hub(){
  const shape=new Shape();
  shape.absarc(0,0,1.04,0,Math.PI*2,false);
  const hole=new Path();
  hole.absarc(0,0,.60,0,Math.PI*2,true);
  shape.holes.push(hole);
  return new ExtrudeGeometry(shape,{depth:.078,curveSegments:84,bevelThickness:.018,bevelSize:.014,bevelSegments:3});
}

export function createInstrument(canvas:HTMLCanvasElement,
  context:WebGL2RenderingContext, initial:WheelData,
  onInspect:(value?:number)=>void,onPick:(index:number)=>void,
) {
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  const scene=new Scene();
  const wheel=new Group();
  const camera = new OrthographicCamera(-1.22,1.22,1.13,-1.13,.1,14);
  camera.position.z=5;
  camera.updateMatrixWorld();
  scene.add(wheel,new AmbientLight(0xfff9f8,1.3));
  const key=new DirectionalLight(0xfffaf7,2.4);
  key.position.set(-2,3,4);
  const rim=new DirectionalLight(0xd3ddd8,2.6);
  rim.position.set(1,-2,.75);
  const edge=new DirectionalLight(0xff3146,1.65);
  edge.position.set(-4,-2,-1);
  scene.add(key,rim,edge);
  const base = new Mesh(hub(),material(0x28292e,.49,.32));
  base.position.z=-.106;
  wheel.add(base);
  for (const [radius,thickness,color] of [[1.05,.011,0x808590],[.603,.008,0x777881],[.656,.007,0x4e5056]] as const) {
    const ring = new Mesh(new TorusGeometry(radius,thickness,8,152),material(color,.62,.22));
    wheel.add(ring);
  }
  const graduations = new InstancedMesh(new BoxGeometry(1,1,1),material(0xd2d3d9,.25,.32),61);
  const tick = new Object3D();
  for(let i=0;i<61;i++){
    const angle=start-span*i/60;
    const major=i%5===0;
    tick.position.set(1.116*Math.cos(angle),1.116*Math.sin(angle),0);
    tick.rotation.z=angle;
    tick.scale.set(major ? .083 : .036,major ? .014 : .009,.009);
    tick.updateMatrix();
    graduations.setMatrixAt(i,tick.matrix);
    graduations.setColorAt(i,new Color(major?0xfefeff:0x64666a));
  }
  wheel.add(graduations);
  const track=new Mesh(segment(.724,.97,start,span,.012,.008),material(0x18181a));
  wheel.add(track);
  const sweeps=graphite.map(()=>({ ...makeSweep(),length:0,goal:0,brightness:1 }));
  const parts=graphite.map((tone,i)=>{
    const mesh=new Mesh(sweeps[i]!.mesh,material(tone,.24,.31));
    mesh.material.emissiveIntensity=.04;
    mesh.userData.index=i;
    wheel.add(mesh);
    return mesh;
  });
  const pointer = new Vector2();
  const ray = new Raycaster();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let data=initial, inView=false, last=0, frame=0, progress=0;
  let x=0,y=0;
  function paint(time:number) {
    frame=0;
    if(document.hidden||!inView)return;
    const dt=last?Math.min(50,time-last):16;
    last=time;
    const ease=reduce.matches?1:1-Math.exp(-dt/92);
    let moving=false;
    function toward(from:number,to:number){
      if(Math.abs(from-to)<.0006||reduce.matches)return to;
      moving=true;
      return from+(to-from)*ease;
    }
    progress=toward(progress,1);
    wheel.rotation.y=toward(wheel.rotation.y,x*.11);
    wheel.rotation.x=toward(wheel.rotation.x,-.32-y*.08);
    wheel.rotation.z=(progress-1)*.21;
    wheel.scale.setScalar(.91+.09*progress);
    key.position.x=toward(key.position.x,-1.15+x*3.1);
    rim.position.x=toward(rim.position.x,2+x*2);
    let from=start;
    parts.forEach((part,i)=>{
      const band=sweeps[i]!;
      band.length=toward(band.length,band.goal);
      const gap=Math.min(.042,band.length*.13);
      part.visible=band.length>0;
      if(part.visible)band.sweep(from-gap/2,band.length-gap);
      from-=band.length;
      const active=i===data.active;
      const dim=data.active>=0&&!active;
      part.position.z=toward(part.position.z,.009+.088*(active?1:0)+progress*.03);
      part.material.emissiveIntensity=toward(part.material.emissiveIntensity,active ? .34 : .04);
      band.brightness=toward(band.brightness,dim?.25:.92);
      part.material.color.copy(part.material.emissive).multiplyScalar(band.brightness);
    });
    renderer.render(scene,camera);
    if(!canvas.hasAttribute('data-rendered') && !context.isContextLost())canvas.setAttribute('data-rendered','');
    if(moving)schedule();
  }
  function schedule() {
    if(!frame&&inView&&!document.hidden) frame=requestAnimationFrame(paint);
  }
  function update(next:WheelData){
    data=next;
    const sum=data.values.reduce((total,x)=>total+x,0);
    parts.forEach((part,i)=>{
      sweeps[i]!.goal=sum?(data.values[i]??0)*span/sum:0;
      part.material.emissive.setHex((data.byState?status:graphite)[i]!);
    });
    schedule();
  }
  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const width=Math.round(canvas.clientWidth*dpr);
    const height=Math.round(canvas.clientHeight*dpr);
    if (width && height && (width!==canvas.width || height!==canvas.height)) renderer.setSize(width,height,false);
    schedule();
  }
  function pick(e:MouseEvent){
    const rect=canvas.getBoundingClientRect();
    pointer.set((e.clientX-rect.x)*2/rect.width-1,1-(e.clientY-rect.y)*2/rect.height);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(parts.filter((p,i)=>p.visible && sweeps[i]!.goal>0),false)[0];
    return hit?.object.userData.index as number|undefined;
  }
  function move(e:PointerEvent){
    if(e.pointerType!=='mouse')return;
    const i=pick(e);
    canvas.style.cursor=i==null?'':'pointer';
    onInspect(i);
    if(!reduce.matches){
      x=pointer.x;
      y=pointer.y;
      schedule();
    }
  }
  function reset(){
    x=y=0;
    onInspect();
    schedule();
  }
  function click(e:MouseEvent){
    const i=pick(e);
    if(i!=null)onPick(i);
  }
  const observer=new ResizeObserver(resize);
  const visibility=new IntersectionObserver(([entry])=>{
    inView=!!entry?.isIntersecting;
    if(inView)schedule();
  });
  observer.observe(canvas);
  visibility.observe(canvas);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerleave',reset);
  canvas.addEventListener('click',click);
  reduce.addEventListener('change',reset);
  document.addEventListener('visibilitychange',schedule);
  update(initial);
  return {
    update,
    dispose(){
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      canvas.removeEventListener('pointermove',move);
      canvas.removeEventListener('pointerleave',reset);
      canvas.removeEventListener('click',click);
      reduce.removeEventListener('change',reset);
      document.removeEventListener('visibilitychange',schedule);
      scene.traverse(item=>{
        if(item instanceof Mesh){
          item.geometry.dispose();
          item.material.dispose();
        }
      });
      graduations.dispose();
      renderer.dispose();
    },
  };
}
