import * as T from './vendor/three.module.min.js'
import {avoidance,clearance,clearLine,constrain} from './avoidance.js'
import {alongWall,approaching,wrap} from './aisle.js'
import {cruise} from './cruise.js'

const {sin,cos}=Math
const {clamp}=T.MathUtils
const scaleFor=aspect=>Math.max(.825,1.065*aspect/1.86,Math.min(1.065,aspect))
export function navigator3d(milk,onCruise){
  const pos=new T.Vector3(),aim=new T.Vector3(),velocity=new T.Vector3()
  const steering=avoidance()
  const pressed=new Set(),pad=document.querySelector('#walkPad')
  const axes=new T.Vector3(),wish=new T.Vector3(),next=new T.Vector3()
  let target=1,yaw=0,pitch=0,zoom=1,stick=null,direct=false
  let wantedYaw=0,wantedPitch=0
  const before=new T.Vector3(),travel=new T.Vector3(),ahead=new T.Vector3()
  let course=null,stickAngle=null,heading=0,turnRate=0,lookHold=0,stalled=0,pace=1
  let cruising=false,pilot=null
  function stopCruise(brake=false){
    if(!brake)pilot=null
    if(!cruising)return
    cruising=false
    onCruise(false)
  }
  function toggleCruise(){
    if(cruising){stopCruise(true);return}
    if(stick!==null||pressed.size||lookHold===Infinity)return
    clear()
    cruising=true
    onCruise(true)
  }
  function releaseCourse(){
    steering.reset()
    course=null;stickAngle=null;stalled=0;turnRate=0;pace=1
  }
  function clear(){
    stopCruise()
    cancelInput()
  }
  function cancelInput(){
    if(cruising)return
    pilot=null
    releaseCourse();lookHold=0;direct=false
    pressed.clear();axes.setScalar(0);velocity.setScalar(0)
    wantedYaw=yaw;wantedPitch=pitch
    stick=null;pad.firstElementChild.style.translate='0 0'
  }
  // Backing up and strafing are translations in the camera's horizontal
  // frame. Only shorten the requested segment, never redirect it onto a
  // different aisle or change the eye height to get around a blocker.
  function translate(step,speed,lift){
    if(lift)steering.move(pos,next.set(0,lift,0),step)
    if(speed<.012)return
    const c=cos(yaw),s=sin(yaw)
    const dx=(c*velocity.x-s*velocity.z)/speed
    const dz=(s*velocity.x+c*velocity.z)/speed
    let distance=.84*speed*step
    const margin=clamp(clearance(pos.x,pos.y,pos.z),0,.012)
    // Test the whole braking distance and refine only near a contact.
    const free=d=>clearLine(pos,next.set(pos.x+d*dx,pos.y,pos.z+d*dz),margin)
    let lo=0,hi=.135
    if(!free(hi)){
      for(let i=0;i<11;i++){
        const m=(lo+hi)*.5
        if(free(m))lo=m
        else hi=m
      }
      distance=Math.min(distance,lo*(1-Math.exp(-step*12)))
    }
    pos.x+=distance*dx
    pos.z+=distance*dz
  }
  function advance(step,assist){
    const speed=Math.hypot(velocity.x,velocity.z)
    const distance=step*.84*speed*pace
    const lift=velocity.y*.61*step
    if(direct)return translate(step,speed,lift)
    if(speed<.012){
      if(stickAngle!==null)releaseCourse()
      if(lift)steering.move(pos,next.set(0,lift,0),step)
      return
    }
    // A held stick describes one world-space course. Feeding the turning
    // camera back into the planner would amplify each small avoidance turn.
    const angle=Math.atan2(velocity.x,-velocity.z)
    if(stickAngle===null||Math.abs(wrap(angle-stickAngle))>.18||Math.abs(lift)>.00001){
      heading=yaw+angle;stickAngle=angle
      course=null;stalled=0;steering.reset()
      travel.set(sin(heading),0,-cos(heading))
    }
    next.set(sin(heading),0,-cos(heading))
    if(!course&&assist&&Math.abs(lift)<.00001&&(approaching(pos,next)||stalled>.16)){
      course=alongWall(pos,travel)
      stalled=0
    }
    before.copy(pos)
    if(course)course(pos,distance,ahead)
    else{
      steering.move(pos,next.multiplyScalar(distance).setY(lift),step)
      if(!steering.preview(pos,ahead))ahead.subVectors(pos,before).setY(0)
    }
    before.subVectors(pos,before).setY(0)
    if(before.length()<distance*.12)stalled+=step
    else{
      stalled=0
      travel.lerp(before.normalize(),1-Math.exp(-step*6)).normalize()
    }
    const follow=assist&&!lookHold&&wish.lengthSq()>.001&&ahead.lengthSq()>1e-10
    const error=follow?wrap(Math.atan2(ahead.x,-ahead.z)-stickAngle-yaw):0
    const limit=.64/Math.max(1,zoom)
    const rate=clamp(error*3.7,-limit,limit)
    turnRate+=clamp(rate-turnRate,-step*1.45,step*1.45)
    if(follow){
      yaw+=turnRate*step
      wantedYaw=yaw
    }else turnRate=0
    const targetPace=(course?.78:1)*(1-.57*Math.min(1,Math.abs(error)))
    pace+=(targetPace-pace)*(1-Math.exp(-step*4))
  }
  let centerX,centerY
  function moveStick(e){
    if(e.pointerId!==stick)return
    axes.set((e.clientX-centerX)/32,0,(e.clientY-centerY)/32).clampLength(0,1)
    // A small lateral thumb offset should still back straight up.
    if(Math.abs(axes.x)<.095*Math.abs(axes.z))axes.x=0
    else if(Math.abs(axes.z)<.095*Math.abs(axes.x))axes.z=0
    // Ignore resting-thumb drift, with continuous speed outside the centre.
    axes.setLength(Math.max(0,(axes.length()-.12)/.88))
    pad.firstElementChild.style.translate=axes.x*30+'px '+axes.z*30+'px'
  }
  pad.onpointerdown=e=>{
    if(stick!==null||e.button!==0)return
    stopCruise()
    const b=pad.getBoundingClientRect()
    centerX=b.left+b.width/2
    centerY=b.top+b.height/2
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
    b.onpointerdown=e=>{stopCruise();b.setPointerCapture(e.pointerId);pressed.add(b.dataset.rise)}
    b.onlostpointercapture=()=>pressed.delete(b.dataset.rise)
  }
  window.addEventListener('blur',cancelInput)
  document.addEventListener('visibilitychange',cancelInput)
  window.addEventListener('keyup',e=>pressed.delete(e.code))
  return {
    reset(){
      // Leave room for an immediate reverse step before the hatch.
      clear();pos.set(0,1.43,2.30);yaw=wantedYaw=0;pitch=wantedPitch=-.09;zoom=target=1
    },
    adopt(camera){
      clear()
      constrain(pos.copy(camera.position))
      const dir=camera.getWorldDirection(new T.Vector3())
      yaw=wantedYaw=Math.atan2(dir.x,-dir.z)
      pitch=wantedPitch=Math.asin(clamp(dir.y,-.9999,.9999))
      zoom=target=clamp(camera.zoom/scaleFor(camera.aspect),.86,2.42)
    },
    clear,cancelInput,toggleCruise,stopCruise,
    get cruising(){return cruising},
    get subject(){return cruising?pilot?.subject:null},
    press(code){stopCruise();pressed.add(code)},
    get target(){return target},
    get navigating(){return !!pilot||cruising},
    get moving(){return stick!==null||pressed.size>0||velocity.lengthSq()>.005||
      Math.abs(wantedYaw-yaw)+Math.abs(wantedPitch-pitch)>.007||Math.abs(zoom-target)>.015},
    zoom(n){stopCruise();target=clamp(n,.86,2.42)},
    endLook(){if(lookHold===Infinity)lookHold=2.2},
    look(dx,dy,touch=false){
      stopCruise()
      lookHold=Infinity;turnRate=0
      wantedYaw+=dx*(touch?1.94:2.45)/Math.max(500,innerWidth)/zoom
      wantedPitch=clamp(wantedPitch-dy*1.56/Math.max(420,innerHeight)/zoom,-1.558,1.558)
      if(!touch){yaw=wantedYaw;pitch=wantedPitch}
    },
    tick(dt,aspect,assist=true,arriving=false){
      const step=Math.min(dt,.075)
      lookHold=Math.max(0,lookHold-step)
      const follow=1-Math.exp(-step*22)
      yaw+=(wantedYaw-yaw)*follow
      pitch+=(wantedPitch-pitch)*follow
      const key=c=>+pressed.has('Key'+c)
      wish.set(key('D')-key('A'),key('E')-key('Q'),key('S')-key('W')).add(axes).clampLength(0,1)
      if(!arriving&&cruising&&!pilot){
        pilot=cruise(pos,yaw,pitch,milk,!assist,zoom)
        if(!pilot)stopCruise()
      }
      if(!arriving&&pilot){
        const frame=pilot.tick(step,!cruising)
        yaw=wantedYaw=frame.yaw
        pitch=wantedPitch=frame.pitch
        if(frame.stopped)pilot=null
      }else if(!arriving){
        // Choose intent before smoothing. A reversing stick must cancel
        // the old route immediately, even if velocity still points forward.
        // Hysteresis keeps a thumb near the forward cone from toggling it.
        if(wish.lengthSq()>0){
          const manual=wish.y!==0||-wish.z<=Math.abs(wish.x)*(direct?2:1.4)
          const changed=manual!==direct
          if(changed){
            releaseCourse()
            direct=manual
          }
          // Keep only momentum along the requested translation. Releasing
          // A while backing diagonally must not leave a sideways drift.
          if(direct||changed){
            const lengthSq=wish.x*wish.x+wish.z*wish.z
            const carry=lengthSq?Math.max(0,(velocity.x*wish.x+velocity.z*wish.z)/lengthSq):0
            velocity.set(wish.x*carry,velocity.y,wish.z*carry)
          }
        }
        velocity.lerp(wish,1-Math.exp(-step*13))
        advance(step,assist)
      }
      zoom+=(target-zoom)*(1-Math.exp(-step*14))
      aim.set(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)).add(pos)
      return {pos,aim,zoom:zoom*scaleFor(aspect),offset:0}
    }
  }
}
