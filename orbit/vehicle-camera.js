import {ease,servo} from './actuators.js'
import {wrap} from './driving.js'
import * as T from './vendor/three.module.min.js'

const {min,max,sin,cos,hypot,atan2}=Math
// Clearances in metres. The camera can extend outside the driving envelope
// but the whole boom must stay on this side of the seat, desk and island.
function clearance(x,z){
  const r=hypot(x,z)
  return min(r-1.28,3.45-r,2.97-z,z+2.77,
    hypot(x+2.45,z+.84)-.399, // seat post; steer around the back below
    max(x+2.47,z+.34),
    max(z+2.17,x+1.04),
    (x+z)*.7071+2.47)
}
function avoidSeat(pos,soft=.12){
  const sx=pos.x+2.45,sz=pos.z+.84,r=hypot(sx,sz)
  const guard=.742-.168*ease(pos.y,1.18,1.36)
  // Round the shoulder without suddenly shortening the boom above the car.
  if(r>=guard+soft)return
  const gap=r-guard
  const shift=gap<=-soft?-gap:(soft-gap)**2/(4*soft)
  pos.x+=shift*sx/r
  pos.z+=shift*sz/r
}
// Signed distance to the cot in its local frame. Account for the extra
// headroom under the shell relative to the lower pivot and wall bracket.
const c=cos(.612),s=sin(.612)
function cotDistance(x,z,vertical=false){
  const dx=x-2.353,dz=z+.664
  const u=c*dx-s*dz,v=s*dx+c*dz
  const joint=hypot(min(0,u),v)-.278
  const hull=hypot(max(0,Math.abs(u)-.51),v)-.445
  if(vertical)return min(.455+max(0,joint)*.94,.62+max(0,hull)*1.08)
  return min(joint,hull+.15)
}
const ceiling=(x,z)=>cotDistance(x,z,true)

export function vehicleCamera(rover){
  const car=rover.position
  const last=new T.Vector3(),entry=new T.Vector3()
  const seat=servo(.86),lift=servo(.72),extension=servo(.56)
  let pitch=0,targetYaw,aligning=false
  let length,heading,offset=0,recover=0,free=false
  let driving=false,blend=1,entryZoom,lastZoom,lastYaw,lastDown,entryYaw,entryDown
  function rear(pos,dt,hold,snap){
    const yaw=rover.rotation.y
    if(snap){heading=yaw;free=false;recover=0}
    // A drag decouples the boom as well as the lens. Keep moving with the
    // chassis, without orbiting around it when the user steers under a pan.
    if(hold)free=true
    else{
      if(free){
        offset=wrap(heading-yaw)
        recover=.75+Math.abs(offset)*.62
        free=false
      }
      if(recover>0){
        recover=max(0,recover-dt)
        heading=yaw+offset*ease(recover/(.75+Math.abs(offset)*.62))
      }else heading=yaw
    }
    const fx=sin(heading),fz=cos(heading)
    // Lower the whole rig ahead of the cot. Use car position, not the
    // rotating eye, so a U-turn under the bracket cannot pump the camera.
    // The low plateau covers the full swept radius of the shortened boom.
    const room=ease(cotDistance(car.x,car.z),.96,2.38)
    const rise=lift(room,dt,snap)
    const aisle=ease(hypot(car.x+2.45,car.z+.84),.95,1.95)
    const boom=.865+(.325-.51*(1-aisle))*rise
    // Ease towards a padded boundary before the hard clearance limit.
    let reach=boom,limit=boom
    for(let i=0;i<=32;i++){
      const d=1.2*i/32
      const gap=clearance(car.x-fx*d,car.z-fz*d)
      reach=min(reach,d+2*max(0,gap-.125))
      limit=min(limit,d+2.6*max(0,gap-.075))
    }
    length=max(.12,min(limit,extension(reach,dt,snap)))
    const height=.448+.597*rise
    pos.set(car.x-fx*length,height,car.z-fz*length)
    avoidSeat(pos)
    length=hypot(pos.x-car.x,pos.z-car.z)
  }
  return (pos,yaw,down,zoom,aspect,dt,manual,input,reset)=>{
    const front=rover.rotation.y
    const first=input.firstPerson
    if(reset){
      aligning=false
      blend=1
      driving=manual
    }else if(driving!==manual){
      driving=manual
      entry.copy(last)
      entryZoom=lastZoom
      targetYaw=entryYaw=lastYaw
      entryDown=lastDown
      blend=0
    }
    if(manual){
      rear(pos,dt,input.looking,reset||blend===0)
      yaw=heading
      const tilt=max(.094,atan2(pos.y-.226*rover.scale.y,length)-.193)
      const step=min(.91*dt,Math.abs(tilt-pitch)*(1-Math.exp(-dt*11)))
      pitch=reset||blend===0?tilt:pitch+Math.sign(tilt-pitch)*step
      down=pitch
      zoom=min(.677,aspect*.886)
    }
    if(blend<1){
      // Move in polar coordinates so the handoff never cuts through the hub.
      const nearCot=1-ease(cotDistance(car.x,car.z),.96,1.8)
      blend=min(1,blend+dt/((manual?1.12:1.55)+.68*nearCot))
      const t=ease(blend),a=atan2(entry.z,entry.x)
      const angle=a+wrap(atan2(pos.z,pos.x)-a)*t
      const r=hypot(entry.x,entry.z)*(1-t)+hypot(pos.x,pos.z)*t
      // Descend before crossing the bed edge and lift after clearing it.
      const h=t+nearCot*(manual?1:-1)*t*(1-t)
      pos.set(r*cos(angle),entry.y*(1-h)+pos.y*h,r*sin(angle))
      // The station arc passes above the seat while the driving camera
      // passes beside it. Round its back instead of cutting the corner.
      avoidSeat(pos,.48*t*(1-t))
      pos.y=min(pos.y,ceiling(pos.x,pos.z))
      zoom=entryZoom+(zoom-entryZoom)*t
      // Unwrap across the lap seam. Restore the rail's actual viewing
      // direction, which may already be looking ahead at a station.
      targetYaw+=wrap(yaw-targetYaw)
      yaw=entryYaw+(targetYaw-entryYaw)*t
      aligning=true
      down=entryDown+(down-entryDown)*t
    }
    if(aligning){
      const delta=wrap(yaw-lastYaw)
      if(Math.abs(delta)>1.64*dt)yaw=lastYaw+Math.sign(delta)*1.64*dt
      else if(blend===1)aligning=false
    }
    last.copy(pos)
    lastZoom=zoom;lastYaw=yaw;lastDown=down
    // The two driving views share a forward axis. Travel along the tested
    // boom, easing through the change in height without entering the roof.
    const u=seat(first?1:0,dt,reset)
    if(u){
      pos.x+=(car.x-pos.x)*u
      pos.z+=(car.z-pos.z)*u
      pos.y=min(ceiling(pos.x,pos.z),pos.y+(car.y+.364*rover.scale.y-pos.y)*u)
      yaw+=wrap(front-yaw)*u
      down+=(.018-down)*u
      zoom+=(min(.638,aspect*.88)-zoom)*u
    }
    return {yaw,down,zoom}
  }
}
