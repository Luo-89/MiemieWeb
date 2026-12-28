import {pilot,wrap,seatLane as inner} from './driving.js'
import {range,wander} from './rhythm.js'

// C2 ramps with zero endpoint velocity and acceleration.
export function ease(t,a=0,b=1){
  const x=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return x*x*x*(10+x*(6*x-15))
}

// Integrate the critically damped approach exactly over dt. Keep velocity
// across retargeting, including a selection reversed halfway through a move.
export function servo(duration){
  let x=0,v=0
  const omega=6.6/duration
  return (target,dt,instant)=>{
    if(instant){x=target;v=0;return x}
    const d=x-target,k=v+omega*d,fall=Math.exp(-omega*dt)
    x=target+(d+k*dt)*fall
    v=(v-omega*k*dt)*fall
    if(Math.abs(v)+Math.abs(x-target)<.0001){x=target;v=0}
    return x
  }
}

// Shared physical stops in radians and metres, including the sliding link.
export const probeLimits={pan:3.07,up:-.48,down:1.397,swing:[-.22,.46],reach:[-.155,.43]}

// A damped joint with bounded slew rate. Integration in short steps keeps
// angular velocity continuous when changing subjects or crossing a stop.
export function trackingAxis(home,limit,omega,feedLimit){
  let x=home,v=0
  return (goal,dt,instant,monitor,manual)=>{
    if(instant){x=goal;v=0;return x}
    const n=Math.ceil(dt*100),h=dt/Math.max(n,1)
    for(let i=0;i<n;i++){
      if(monitor){
        // Ease into the slew limit, then brake before crossing the subject.
        // Do not inherit the higher idle speed when the feed goes live.
        const max=feedLimit*(manual?2.45:1)
        v=Math.max(-max,Math.min(max,v))
        const desired=max*Math.tanh((manual?4.6:1.76)*(goal-x)/max)
        const dv=(desired-v)*(1-Math.exp(-(manual?16:6.6)*h))
        const cap=max*(manual?4.8:1.46)*h
        v+=Math.max(-cap,Math.min(cap,dv))
      }else{
        const desired=Math.max(-limit,Math.min(limit,(goal-x)*omega/2))
        v+=(desired-v)*(1-Math.exp(-2*omega*h))
      }
      x+=h*v
    }
    return x
  }
}

// Polar centreline with a narrow waist on the seat side. Both the radius
// and its derivatives match across the lap seam. Integrate arc length once.
const turn=2*Math.PI,steps=1024
const origin=Math.atan2(.064,2.343)
const width=Math.hypot(.064,2.343)-inner
function point(u){
  const angle=u+origin,w=(1+Math.cos(u))*.5
  const r=inner+width*w*w*w,dr=-1.5*width*w*w*Math.sin(u)
  return {x:r*Math.cos(angle),z:r*Math.sin(angle),yaw:Math.atan2(dr,r)-angle}
}
const distances=new Float64Array(steps+1)
for(let i=1;i<=steps;i++){
  const a=point(turn*(i-1)/steps),b=point(turn*i/steps)
  distances[i]=distances[i-1]+Math.hypot(a.x-b.x,a.z-b.z)
}
export const lapLength=distances[steps]
export function routePose(distance){
  const laps=Math.floor(distance/lapLength),s=distance-laps*lapLength
  let lo=0,hi=steps
  while(hi-lo>1){
    const m=(lo+hi)>>1
    if(distances[m]<s)lo=m
    else hi=m
  }
  const p=point(turn*(lo+(s-distances[lo])/(distances[hi]-distances[lo]))/steps)
  p.yaw-=turn*laps
  return p
}

// Inverse of routePose for rejoining on the same clear radial spoke.
// Preserve the lap across the branch cut, including while reversing.
function project(p,previous){
  const angle=Math.atan2(p.z,p.x)-origin
  const u=((angle/turn+1)%1)*steps
  const i=Math.floor(u)
  const s=distances[i]+(distances[i+1]-distances[i])*(u-i)
  const distance=s+Math.round((previous-s)/lapLength)*lapLength
  return {...routePose(distance),distance}
}

// Integral of the quintic velocity ramp, with a constant-speed middle.
function ramp(t,span){
  const x=t/span
  return span*x*x*x*x*(2.5+x*(-3+x))
}
// A short acceleration and braking phase around a slower, even sweep.
// At rest the camera is still for a distinct interval at each exhibit.
function sweep(t,duration){
  const x=Math.max(0,Math.min(1,t/duration)),k=.30
  if(x<k)return ramp(x,k)/(1-k)
  if(x>1-k)return 1-ramp(1-x,k)/(1-k)
  return (x-k/2)/(1-k)
}
const moves={island:4.1,desk:2.83,rack:3.27,map:3.63,cot:2.93}
const bays=[['island',2.21],['desk',3.048],['rack',3.998],['map',5.065],['cot',5.849]]
// Find the next station with enough runway left for the braking ramp.
function nextStop(distance){
  const base=Math.floor(distance/lapLength)*lapLength
  for(const [station,u] of bays){
    const end=base+distances[Math.round(u*steps/turn)]
    if(end>distance)return {station,end}
  }
  return {station:bays[0][0],end:base+lapLength+distances[Math.round(bays[0][1]*steps/turn)]}
}
export function patrol(rover,lamp,schedule){
  const speed=servo(1.53),pick=range()
  const drives=rover.getObjectsByProperty('name','drive-wheel')
  const state={station:'',distance:0,moving:false,observe:0}
  const driver=pilot(rover,drives),bias=drives.map(()=>0)
  const scale=rover.scale.x
  const wheelAngle=(distance,yaw,wheel)=>(distance/scale-(yaw+origin)*wheel.position.x)/.064
  function updateLamp(){
    lamp.set(0,.088,.395).multiplyScalar(scale).applyQuaternion(rover.quaternion).add(rover.position)
  }
  let velocity=0,yawRate=0,yawBias=0
  const frame=range()
  let guided=false,shot=null
  function compose(station){
    const duration=moves[station]
    // A single draw per approach. Hold the framing through the stop,
    // including when the user pauses or switches the camera source.
    const wide=station==='island'&&frame()<.83
    const early=station==='desk'&&frame()<.4
    const lead=wide?frame(.74,.98):early?frame(.48,.74):0
    shot={station,lead,wide,dx:frame(-.109,.109),dy:frame(-.052,.091),
      through:0,lens:frame(.946,1.042),arrival:0,turn:duration*frame(.97,1.12),
      back:duration*frame(1.03,1.17),hold:frame(2.12,4.07)}
  }
  const service=range()
  function rest(){
    if(!guided)return state.station==='cot'?service(5.3,8.1):pick(2.25,5.25)
    if(!shot)compose(state.station)
    const arm=shot.station==='rack'&&shot.arrival>.25
    shot.turn=Math.max(2.7,shot.turn*(1-.47*shot.arrival))
    if(arm)shot.hold+=.85
    shot.total=shot.turn+shot.back+shot.hold+.41
    return shot.total
  }
  let wait=pick(1,2.1),lap=0,leg=null,lastMask=0
  const stops=[]
  function plan(){
    // Draw two or three stations, then visit them in physical order.
    let mask
    do{
      mask=0
      const count=pick()<.57?2:3
      const available=bays.map((_,i)=>i)
      for(let i=0;i<count;i++)mask|=1<<available.splice(Math.floor(pick(0,available.length)),1)[0]
    }while(mask===lastMask)
    lastMask=mask
    bays.forEach(([station,u],i)=>{
      if(mask&(1<<i))stops.push({station,end:lap*lapLength+distances[Math.round(u*steps/turn)]+pick(-.095,.095)})
    })
    lap++
  }
  // A request can extend a running leg or shorten its cruise section,
  // but never reverse the wheels or interrupt a braking ramp.
  let called=false
  function requestCot(){
    const base=Math.floor(state.distance/lapLength)*lapLength
    const local=state.distance-base
    const dwell=service(5.6,8.4)
    if(!leg&&(local<.32||local>lapLength-1.21)){
      state.station='cot'
      wait=Math.max(wait,dwell)
      return
    }
    if(leg?.station==='cot')return
    const stop={station:'cot',end:base+lapLength-service(.07,.33)}
    if(leg){
      const {start,v,span,t,duration}=leg
      const runway=start+Math.max(span,t+span*.5)*v+.018
      // Brake on the far edge of the apron if the near edge is already
      // behind us. Once past it, approach on the next lap without reversing.
      if(runway>stop.end)stop.end=runway<=base+lapLength+.39?runway:stop.end+lapLength
      if(t<duration-span&&runway<=stop.end){
        Object.assign(leg,stop,{duration:(stop.end-start)/v+span})
        stops.length=0
        lap=Math.floor(stop.end/lapLength)
        return
      }
      if(stop.end-leg.end<.46)return
    }
    stops.length=0
    stops.push(stop)
    lap=Math.floor(stop.end/lapLength)
    if(!leg)wait=Math.min(wait,service(.25,.82))
  }
  function depart(){
    const start=state.distance
    if(!guided){
      while(!stops.length){
        plan()
        while(stops.length&&stops[0].end<start+.45)stops.shift()
      }
    }
    const {station,end}=guided?nextStop(start+.35):stops.shift()
    const v=pick(.358,.457),span=Math.min(pick(1.26,1.68),(end-start)/v)
    leg={start,station,end,v,span,duration:(end-start)/v+span,t:0}
    if(guided){
      const bridge=shot?.through||0
      compose(station)
      if(bridge&&station==='rack'){
        shot.arrival=bridge
        shot.linked=true
      }
    }
    state.station=''
    state.moving=true
  }
  const scan=wander(4.2,true),inspect=servo(1.42)
  let bearing=0
  return (dt,park,instant,ride=false,working=false,command={},close=false,time=0,callCot=false)=>{
    // Keep the inspection sweep out of the route's odometry and manual
    // heading. The two wheels counter-rotate about the stationary axle.
    const previousDistance=state.distance,previousYaw=rover.rotation.y-bearing
    state.approach=''
    state.eta=Infinity
    const weight=inspect(close?1:0,dt,instant)
    bearing=instant?0:.298*weight*scan(time)
    if(instant){
      driver.reset()
      bias.fill(0)
      velocity=yawRate=yawBias=0
      state.control=''
    }else if(command.throttle||command.steer){
      driver.begin(velocity,yawRate)
      state.control='manual'
    }
    if(driver.mode){
      called=false
      leg=shot=null
      stops.length=0
      state.station=''
      state.look=state.observe=0
      state.shot=null
      driver.step(dt,command,p=>project(p,state.distance))
      state.control=driver.mode
      state.distance=project(rover.position,state.distance).distance
      if(!driver.mode){
        const at=driver.destination
        state.distance=at.distance
        rover.position.set(at.x,.04*scale,at.z)
        yawBias=turn*Math.round((rover.rotation.y-at.yaw)/turn)
        drives.forEach((wheel,i)=>{
          bias[i]=wheel.rotation.x-wheelAngle(at.distance,at.yaw,wheel)
        })
        lap=Math.floor(at.distance/lapLength)
        wait=.38
        velocity=yawRate=0
      }
      updateLamp()
      return state
    }
    if(ride!==guided){
      guided=ride
      stops.length=0
      lap=Math.floor(state.distance/lapLength)
      if(guided&&leg){
        const {start,v,span}=leg
        const stop=nextStop(Math.max(start+span*v,state.distance+span*v*.5+.035))
        if(stop.end<leg.end-.15){
          Object.assign(leg,stop,{duration:(stop.end-start)/v+span})
        }
      }
      shot=null
      if(guided&&leg)compose(leg.station)
      if(state.station)wait=rest()
    }
    const requested=callCot&&!guided&&!instant&&!park
    if(requested&&!called)requestCot()
    called=requested
    const step=dt*speed(park?0:1,close?dt*3:dt,instant)
    if(instant){
      state.station=''
      shot=null
      state.distance=0
      state.moving=false
      stops.length=0
      lap=0
      leg=null
      wait=1.45
    }else if(step>0){
      if(!leg&&!park&&(wait-=step)<=0&&schedule.claim(1.18))depart()
      if(leg){
        const {duration,span,start,end,v}=leg
        const t=leg.t=Math.min(duration,leg.t+step)
        state.distance=t<span?start+v*ramp(t,span):
          t>duration-span?end-v*ramp(duration-t,span):start+v*(t-.5*span)
        if(shot){
          const left=duration-t
          // Raise the view only in open stretches. If the bottle arm is
          // busy, look up along the aisle while the car is slowing down.
          if(!shot.linked&&shot.station==='rack'&&working&&left>=2.55&&left<5.6)shot.lead=.83
          const rise=shot.wide?5.4:3.85
          if(shot.lead&&!shot.start&&left<=rise){
            // A late boarding must not squeeze a full lift into a short turn.
            shot.start=left
            if(left<2.5)shot.lead=0
            else if(left<rise-.18)shot.lead*=left/rise
          }
          if(shot.start)shot.arrival=shot.lead*sweep(shot.start-left,shot.start)
        }
        if(t===duration){
          state.distance=end
          state.station=leg.station
          state.moving=false
          wait=rest()
          leg=null
        }
      }
    }
    if(leg){
      state.approach=leg.station
      state.eta=leg.duration-leg.t
    }
    state.shot=shot
    state.observe=0
    state.look=shot?.arrival||0
    if(shot&&state.station){
      const inward=sweep(shot.total-wait-.18,shot.turn)
      const outward=sweep(wait-.23,shot.back)
      // A working arm beside the desk can draw the eye along the next
      // leg. Decide before pulling back, then preserve the same horizon
      // and yaw bias on both sides of the station boundary.
      if(state.station==='desk'&&inward===1&&outward===1&&working)shot.through=.89
      state.look=shot.arrival*(1-inward)+shot.through*(1-outward)
      state.observe=inward*outward
    }
    const {x,z,yaw}=routePose(state.distance)
    rover.position.set(x,.04*scale,z)
    rover.rotation.y=yaw+yawBias+bearing
    if(dt>0&&!instant){
      velocity=(state.distance-previousDistance)/dt
      yawRate=wrap(rover.rotation.y-bearing-previousYaw)/dt
    }
    // Integrate left/right wheel travel separately around the bends.
    drives.forEach((wheel,i)=>wheel.rotation.x=bias[i]+wheelAngle(state.distance,yaw+bearing,wheel))
    updateLamp()
    return state
  }
}
