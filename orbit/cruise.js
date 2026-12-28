import {Vector3} from './vendor/three.module.min.js'
import {alongWall,wrap} from './aisle.js'
import {ease,servo,trackingAxis} from './actuators.js'
import {range} from './rhythm.js'

const bearing=v=>Math.atan2(v.x,-v.z)
const level=-.075
// Frame the work area. Reject sight lines obscured by the central glass.
const subjects=[
  ['cot',2.26,1.42,-.80],
  ['rack',-1.72,1.34,-2.31],
  ['desk',-2.61,1.42,-1.27],
  ['map',1.91,1.61,-2.48],
  ['tree',3.05,1.39,2.44],
  ['port',-3.02,1.45,2.56],
  ['pod',0,1.21,0]
].map(([id,x,y,z])=>({id,point:new Vector3(x,y,z)}))

export function cruise(pos,yaw,pitch,milk,reduced,zoom){
  const ahead=new Vector3(Math.sin(yaw),0,-Math.cos(yaw))
  const move=alongWall(pos,ahead,true)
  if(!move)return null
  const random=range(),speed=servo(1.38)
  const limit=(reduced?.24:.425)/Math.max(1,zoom)
  const pan=trackingAxis(yaw,limit,4,limit),tilt=trackingAxis(pitch,.19,4,.19)
  const offset=new Vector3(),target=new Vector3(),tool=new Vector3(),last=new Vector3()
  const revisit=new Map()
  let focus=null,elapsed=0,duration=0,distance=0,departed=-2,age=0,pace=0
  function choose(){
    let best=null,score=-Infinity
    for(const subject of subjects){
      const {id,point}=subject
      const active=id==='rack'&&milk.working
      const featured=active||id==='cot'
      if(distance<(revisit.get(id)??0)||distance-departed<(featured?.35:1.28))continue
      // On the reverse lap the map and cradle share an approach. Reserve
      // the wider shot for the two arms before the rail hides the palms.
      if(id==='map'&&pos.x<.6&&ahead.x>0)continue
      offset.subVectors(point,pos).setY(0)
      const d=offset.length()
      const reach=id==='cot'?2.68:id==='rack'?1.78:id==='tree'?2.58:id==='pod'?2.32:2.08
      if(d<1.04||d>reach)continue
      const turn=Math.abs(wrap(bearing(offset)-bearing(ahead)))
      if(turn>(featured||id==='pod'?1.23:.96)||Math.abs(wrap(bearing(offset)-yaw))>1.24)continue
      if(id==='pod'&&(pos.z<1.5||distance<3))continue
      if(id!=='pod'){
        const u=Math.max(0,Math.min(1,-pos.dot(offset)/(d*d)))
        if(Math.hypot(pos.x+offset.x*u,pos.z+offset.z*u)<1.03)continue
      }
      const priority=(active?5:id==='cot'?3:0)-turn-.2*d
      if(priority>score){best=subject;score=priority}
    }
    if(!best)return
    focus=best
    // Occasionally pass a secondary stop on the next lap. One draw per
    // visit keeps the choice independent of frame rate.
    const primary=best.id==='cot'||best.id==='rack'
    revisit.set(best.id,distance+(!primary&&random()<.47?18:8))
    elapsed=0
    target.copy(best.point)
    // Budget the pan separately so a wider turn never consumes the dwell.
    const panTime=Math.abs(wrap(bearing(offset.subVectors(target,pos))-yaw))/limit
    duration=panTime+random(3.55,4.2)
    if(best.id==='cot')duration=Math.max(8.2,duration)
  }
  function tick(dt,braking){
    age+=dt
    last.copy(pos)
    move(pos,pace*dt,ahead)
    distance+=pos.distanceTo(last)
    const road=bearing(ahead)
    if(!braking&&!focus&&age>1.25&&Math.abs(pos.y-1.43)<.23)choose()
    let turn=wrap(road-yaw),slope=level,attention=0
    if(focus){
      elapsed+=dt
      const working=focus.id==='rack'&&milk.working
      if(working&&elapsed<duration-1.55)duration=Math.max(duration,8.4)
      if(working){
        milk.tracked.getWorldPosition(tool)
        // Suppress rapid shaking while following a transfer to the heater.
        tool.lerp(focus.point,.42)
        target.lerp(tool,1-Math.exp(-dt*1.55))
      }
      attention=ease(elapsed,0,1.35)*(1-ease(elapsed,duration-1.55,duration))
      offset.subVectors(target,pos)
      turn+=wrap(bearing(offset)-road)*attention
      const angle=Math.atan2(offset.y,Math.hypot(offset.x,offset.z))
      slope+=(angle-level)*attention
      if(elapsed>=duration){focus=null;departed=distance}
    }
    // Keep the travel tangent independent from the viewing direction.
    // On tight corners give the lens time to catch up before accelerating.
    const bend=1-.72*ease(Math.abs(turn),.15,1.06)
    const drift=focus?.id==='cot'||focus?.id==='rack'?0:.115
    pace=speed(braking?0:(reduced?.21:.355)*bend*(1-attention*(1-drift)),dt)
    yaw=pan(braking?yaw:yaw+turn,dt,false,true)
    pitch=tilt(braking?pitch:slope,dt,false,true)
    return {yaw,pitch,stopped:braking&&pace<.006}
  }
  return {tick,get subject(){return focus?.id}}
}
