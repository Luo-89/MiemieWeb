import * as T from './vendor/three.module.min.js'

const {sin,cos,hypot}=Math
const {clamp,smoothstep}=T.MathUtils
const scaleFor=aspect=>Math.max(.825,1.065*aspect/1.86,Math.min(1.065,aspect))
// Local clearances around solid furniture. The camera can pass above the
// seat or below the bassinet, and slides along a face on a glancing approach.
const furniture=[
  [-2.68,-1.39,.74,1.19,.54,.31,1.78],
  [-1.72,-2.54,0,.57,.54,0,2.53],
  [2.49,-.71,.612,1.04,.57,.72,1.53],
  [2.9,-1.62,.612,.78,.27,1.25,2.53],
  [1.87,-2.56,-.36,.8,.16,1.05,2.18],
  [3.06,2.45,0,.39,.38,0,.43]
]
export function constrain(p){
  p.y=clamp(p.y,.39,2.55)
  p.x=clamp(p.x,-3.38,3.31)
  p.z=clamp(p.z,-2.57,2.79)
  const clip=(nx,nz,edge)=>{
    const over=(nx*p.x+nz*p.z-edge)/2
    if(over>0){p.x-=nx*over;p.z-=nz*over}
  }
  clip(-1,-1,4.67);clip(1,-1,4.58)
  clip(-1,1,5.28);clip(1,1,5.03)
  const repel=(x,z,r)=>{
    const dx=p.x-x,dz=p.z-z,d=hypot(dx,dz)
    if(d<r){p.x=x+dx*r/(d||1);p.z=z+(d?dz/d:1)*r}
  }
  for(const [x,z,a,w,d,lo,hi] of furniture){
    if(p.y<lo||p.y>hi)continue
    const c=cos(a),s=sin(a)
    const u=c*(p.x-x)-s*(p.z-z),v=s*(p.x-x)+c*(p.z-z)
    if(Math.abs(u)>w||Math.abs(v)>d)continue
    const du=(u<0?-w:w)-u,dv=(v<0?-d:d)-v
    if(Math.abs(du)<Math.abs(dv)){p.x+=c*du;p.z-=s*du}
    else {p.x+=s*dv;p.z+=c*dv}
  }
  if(p.y<1.71)repel(-2.32,-.84,.48)
  if(p.y>1.78)repel(1.32,-.64,.59)
  repel(0,0,p.y<1.16?1.34:p.y<2.1?.98:.64)
  return p
}

// The aisle follows the circular island. Only assist tangential motion
// near the seat, preserving speed and allowing a deliberate turn away.
export function guideAisle(pos,step){
  const {x,y,z}=pos
  const speed=hypot(step.x,step.z)
  if(speed<1e-6||x>-.34||y>1.85)return step
  const radius=hypot(x,z),angle=Math.atan2(-z,-x)
  const along=(x*step.z-z*step.x)/(radius*speed)
  const nearSeat=smoothstep(angle,-.55,.07)*(1-smoothstep(angle,.74,1.42))
  const weight=nearSeat*smoothstep(Math.abs(along),.28,.72)*
    (1-smoothstep(radius,2.12,2.51))*(1-smoothstep(y,1.53,1.85))
  if(!weight)return step
  const inward=clamp((radius-1.64)*2.6,-.86,.86)
  const alongArc=Math.sign(along)*Math.sqrt(1-inward*inward)
  const dx=(-z*alongArc-x*inward)/radius
  const dz=( x*alongArc-z*inward)/radius
  step.x+=(dx*speed-step.x)*weight
  step.z+=(dz*speed-step.z)*weight
  return step
}

export function navigator3d(){
  const pos=new T.Vector3(),aim=new T.Vector3(),velocity=new T.Vector3()
  const pressed=new Set(),pad=document.querySelector('#walkPad')
  const axes=new T.Vector3(),wish=new T.Vector3(),next=new T.Vector3()
  let target=1,yaw=0,pitch=0,zoom=1,stick=null,entrance=true
  let wantedYaw=0,wantedPitch=0
  function clear(){
    pressed.clear();axes.setScalar(0);velocity.setScalar(0)
    wantedYaw=yaw;wantedPitch=pitch
    stick=null;pad.firstElementChild.style.translate='0 0'
  }
  function moveStick(e){
    if(e.pointerId!==stick)return
    const b=pad.getBoundingClientRect()
    axes.set((e.clientX-b.left-b.width/2)/32,0,(e.clientY-b.top-b.height/2)/32).clampLength(0,1)
    pad.firstElementChild.style.translate=axes.x*30+'px '+axes.z*30+'px'
  }
  pad.onpointerdown=e=>{
    if(stick!==null)return
    stick=e.pointerId;pad.setPointerCapture(stick);moveStick(e)
  }
  pad.onpointermove=moveStick
  pad.onlostpointercapture=e=>{
    if(e.pointerId!==stick)return
    stick=null
    axes.setScalar(0)
    pad.firstElementChild.style.translate='0 0'
  }
  for(const b of document.querySelectorAll('[data-rise]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);pressed.add(b.dataset.rise)}
    b.onlostpointercapture=()=>pressed.delete(b.dataset.rise)
  }
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',clear)
  window.addEventListener('keyup',e=>pressed.delete(e.code))
  function translate(x,y,z){
    next.set(x*cos(yaw)-z*sin(yaw),y,x*sin(yaw)+z*cos(yaw))
    guideAisle(pos,next).add(pos)
    // Reject vertical entry into a solid instead of teleporting sideways.
    if(y){
      const {x,z}=next
      constrain(next)
      if(hypot(next.x-x,next.z-z)>.035)next.set(x,pos.y,z)
    }
    pos.copy(constrain(next))
  }
  return {
    reset(){
      clear();pos.set(0,1.43,2.70);yaw=wantedYaw=0;pitch=wantedPitch=-.09;zoom=target=1;entrance=true
    },
    adopt(camera){
      clear()
      entrance=false
      constrain(pos.copy(camera.position))
      const dir=camera.getWorldDirection(new T.Vector3())
      yaw=wantedYaw=Math.atan2(dir.x,-dir.z)
      pitch=wantedPitch=Math.asin(clamp(dir.y,-.9999,.9999))
      zoom=target=clamp(camera.zoom/scaleFor(camera.aspect),.86,2.42)
    },
    clear,
    press(code){pressed.add(code)},
    get target(){return target},
    get moving(){return stick!==null||pressed.size>0||velocity.lengthSq()>.005||
      Math.abs(wantedYaw-yaw)+Math.abs(wantedPitch-pitch)>.007||Math.abs(zoom-target)>.015},
    zoom(n){target=clamp(n,.86,2.42)},
    look(dx,dy,touch=false){
      wantedYaw+=dx*(touch?1.94:2.45)/Math.max(500,innerWidth)/zoom
      wantedPitch=clamp(wantedPitch-dy*1.56/Math.max(420,innerHeight)/zoom,-1.558,1.558)
      if(!touch){yaw=wantedYaw;pitch=wantedPitch}
    },
    tick(dt,aspect){
      const step=Math.min(dt,.075)
      const follow=1-Math.exp(-step*22)
      yaw+=(wantedYaw-yaw)*follow
      pitch+=(wantedPitch-pitch)*follow
      const key=c=>+pressed.has('Key'+c)
      wish.set(key('D')-key('A'),key('E')-key('Q'),key('S')-key('W')).add(axes).clampLength(0,1)
      // Give the entrance panorama some distance from the rear door.
      // After the first translation always turn about the chosen eye point.
      if(wish.lengthSq())entrance=false
      if(entrance)pos.set(-.695*sin(yaw),1.43,2.005+.695*cos(yaw))
      velocity.lerp(wish,1-Math.exp(-step*13))
      const d=step*.84
      translate(velocity.x*d,velocity.y*d*.73,velocity.z*d)
      zoom+=(target-zoom)*(1-Math.exp(-step*14))
      aim.set(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)).add(pos)
      return {pos,aim,zoom:zoom*scaleFor(aspect),offset:0}
    }
  }
}
