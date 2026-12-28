import * as T from './vendor/three.module.min.js'
import {avoidance,constrain} from './avoidance.js'

const {sin,cos}=Math
const {clamp}=T.MathUtils
const scaleFor=aspect=>Math.max(.825,1.065*aspect/1.86,Math.min(1.065,aspect))
export function navigator3d(){
  const pos=new T.Vector3(),aim=new T.Vector3(),velocity=new T.Vector3()
  const steering=avoidance()
  const pressed=new Set(),pad=document.querySelector('#walkPad')
  const axes=new T.Vector3(),wish=new T.Vector3(),next=new T.Vector3()
  let target=1,yaw=0,pitch=0,zoom=1,stick=null,entrance=true
  let wantedYaw=0,wantedPitch=0
  function clear(){
    steering.reset()
    pressed.clear();axes.setScalar(0);velocity.setScalar(0)
    wantedYaw=yaw;wantedPitch=pitch
    stick=null;pad.firstElementChild.style.translate='0 0'
  }
  function moveStick(e){
    if(e.pointerId!==stick)return
    const b=pad.getBoundingClientRect()
    axes.set((e.clientX-b.left-b.width/2)/32,0,(e.clientY-b.top-b.height/2)/32).clampLength(0,1)
    // Ignore resting-thumb drift, with continuous speed outside the centre.
    axes.setLength(Math.max(0,(axes.length()-.12)/.88))
    pad.firstElementChild.style.translate=axes.x*30+'px '+axes.z*30+'px'
  }
  pad.onpointerdown=e=>{
    if(stick!==null)return
    stick=e.pointerId;pad.setPointerCapture(stick);moveStick(e)
  }
  pad.onpointermove=moveStick
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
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
      const {x,y,z}=velocity
      next.set(x*cos(yaw)-z*sin(yaw),y*.73,x*sin(yaw)+z*cos(yaw)).multiplyScalar(d)
      steering.move(pos,next,step)
      zoom+=(target-zoom)*(1-Math.exp(-step*14))
      aim.set(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)).add(pos)
      return {pos,aim,zoom:zoom*scaleFor(aspect),offset:0}
    }
  }
}
