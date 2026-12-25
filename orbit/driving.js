// The disc is modelled at full size. Keep its collision radius, lighting,
// wheel travel and ground contact in the scaled vehicle's coordinate frame.
export const roverScale=.9
const radius=.405*roverScale
// Radial clearance envelope for the centre of the scaled disc.
// Each spoke includes the automatic rail. The narrow section clears the
// pilot's seat and cabinet feet. A radial return stays within the envelope.
const tau=Math.PI*2
const edges=[
  [0,2.74],[.84,2.68],[1.56,2.52],[2.58,2.64],[2.92,2.46],
  [3.12,1.96],[3.31,1.855],[3.43,1.825],[3.55,1.825],[3.66,1.855],[3.86,1.92],[4.33,2.02],
  [4.58,2.11],[4.99,2.12],[5.22,2.16],[5.56,2.44],[5.89,2.69],[tau,2.74]
]
export const minRadius=1.32+radius
export const seatLane=1.754
export function outerRadius(angle){
  const a=(angle%tau+tau)%tau
  for(let i=1;i<edges.length;i++){
    const [u,r]=edges[i]
    if(u>=a){
      const [v,s]=edges[i-1]
      return s+(r-s)*(a-v)/(u-v)
    }
  }
}
export function insideAisle(x,z){
  const r=Math.hypot(x,z)
  return r>=minRadius&&r<=outerRadius(Math.atan2(z,x))
}

export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const approach=(x,target,step)=>x+Math.max(-step,Math.min(step,target-x))
// Assist only a near-tangential approach to the pilot seat. Steer the
// differential drive, never slide the car sideways or bypass braking.
function seatAssist(p,yaw,speed,throttle,steer){
  if(!throttle||Math.abs(steer)>=.32)return 0
  const a=Math.atan2(p.z,p.x),span=Math.abs(wrap(a-3.49))
  if(span>=.77)return 0
  const along=Math.cos(yaw+a)
  if(Math.abs(along)<.32)return 0
  const r=Math.hypot(p.x,p.z)
  const tangent=-a+(along<0?Math.PI:0)
  // At the outer edge the aisle narrows faster than the centreline bends.
  // Aim inside the approaching boundary, even if the brake has engaged.
  const dir=Math.sign(along*throttle)
  const margin=outerRadius(a+dir*.09)-r-.026
  const slope=Math.min((seatLane-r)*2.8,margin/(.09*r))
  const bias=dir*Math.atan(Math.max(-1.75,slope))
  const target=wrap(tangent+bias-yaw)*3.1-speed*along/r
  const weight=Math.min(1,(.77-span)/.29,(Math.abs(along)-.32)/.25)
  return weight*(1-Math.abs(steer)/.32)*approach(0,target,.83)
}
export function pilot(rover,wheels){
  let speed=0,rate=0,idle=0,mode='',destination=null,reverse=1
  const p=rover.position
  function roll(d,dy){
    const a=rover.rotation.y+dy/2
    const x=p.x+Math.sin(a)*d,z=p.z+Math.cos(a)*d
    if(d!==0&&!insideAisle(x,z)){d=0;speed=0}
    else{p.x=x;p.z=z}
    rover.rotation.y+=dy
    for(const wheel of wheels)wheel.rotation.x+=(d/rover.scale.x-dy*wheel.position.x)/.064
  }
  function advance(dt,throttle,steer){
    // Check the stopping distance in front of the chassis before applying
    // throttle. Keep steering available even when a route is blocked.
    const a=rover.rotation.y,dx=Math.sin(a),dz=Math.cos(a),brake=.91
    let desired=throttle*.49
    const sign=Math.sign(desired)
    for(let i=1;i<=16&&sign;i++){
      const d=sign*i*.01
      if(!insideAisle(p.x+dx*d,p.z+dz*d)){
        desired=sign*Math.min(Math.abs(desired),Math.sqrt(2*brake*.01*(i-1)))
        break
      }
    }
    const v=approach(speed,desired,(Math.abs(desired)<Math.abs(speed)?brake:.71)*dt)
    const w=approach(rate,-steer*1.27+seatAssist(p,a,v,throttle,steer),3.75*dt)
    roll((speed+v)*.5*dt,(rate+w)*.5*dt)
    speed=v
    rate=w
  }
  function align(angle,dt){
    const d=wrap(angle-rover.rotation.y)
    const target=Math.sign(d)*Math.min(1.18,Math.sqrt(5.6*Math.abs(d)))
    rate=approach(rate,target,3.2*dt)
    if(Math.abs(d)<.0003||Math.abs(rate*dt)>=Math.abs(d)){
      roll(0,d)
      rate=0
      return true
    }
    roll(0,rate*dt)
    return false
  }
  function returnStep(dt,project){
    if(mode==='brake'){
      advance(dt,0,0)
      if(speed||rate)return
      destination=project(p)
      const dx=destination.x-p.x,dz=destination.z-p.z
      const toward=Math.atan2(dx,dz)
      const cost=a=>Math.abs(wrap(a-rover.rotation.y))+Math.abs(wrap(destination.yaw-a))
      reverse=cost(toward+Math.PI)<cost(toward)?-1:1
      destination.heading=toward+(reverse<0?Math.PI:0)
      mode=Math.hypot(dx,dz)>.003?'turn':'align'
    }else if(mode==='turn'){
      if(align(destination.heading,dt))mode='merge'
    }else if(mode==='merge'){
      const d=Math.hypot(destination.x-p.x,destination.z-p.z)
      const target=reverse*Math.min(.354,Math.sqrt(1.08*d))
      speed=approach(speed,target,.65*dt)
      if(Math.abs(speed*dt)>=d||d<.0003){
        roll(reverse*d,0)
        speed=0
        mode='align'
      }else roll(speed*dt,0)
    }else if(mode==='align'&&align(destination.yaw,dt)){
      mode=''
    }
  }
  return {
    get mode(){return mode},
    get destination(){return destination},
    begin(v,w){
      if(!mode){speed=v;rate=w}
      mode='manual'
      idle=0
    },
    reset(){mode='';speed=rate=idle=0},
    step(dt,command,project){
      const {throttle=0,steer=0,recall=false}=command
      if(throttle||steer){mode='manual';idle=0}
      else idle+=dt
      if(mode==='manual'&&(recall||idle>=6))mode='brake'
      const slices=Math.ceil(dt*100)
      for(let i=0;i<slices&&mode;i++){
        if(mode==='manual')advance(dt/slices,throttle,steer)
        else returnStep(dt/slices,project)
      }
    }
  }
}
