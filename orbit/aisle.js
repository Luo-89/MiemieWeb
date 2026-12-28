import {CatmullRomCurve3,Vector3,MathUtils} from './vendor/three.module.min.js'
import {clearance,clearLine,constrain,shell,smooth} from './avoidance.js'

// A continuous eye-level centreline through the aisles, inset further
// at the workstation and cot. Arc-length samples serve both directions.
const count=96
function centreline(bend){
  return new CatmullRomCurve3([
    [0,2.11],[1.06,1.92],[1.58,1.2],[1.42,.38],[1.16,-.45],
    ...bend,
    [-2.12,-.19],[-2.31,.84],[-1.84,1.74],[-.99,2.05]
  ].map(([x,z])=>new Vector3(x,1.43,z)),true).getSpacedPoints(count).slice(0,count)
}
const loop=centreline([[.97,-1.28],[.27,-1.74],[-.68,-1.62],[-1.47,-1.03]])
// Leave more viewing distance to the warming station on the slow circuit.
const circuit=centreline([[.92,-1.21],[.22,-1.42],[-.64,-1.22],[-1.51,-.92]])
const at=i=>loop[(i+count)%count]
const gap=p=>clearance(p.x,p.y,p.z)
const bearing=v=>Math.atan2(v.x,-v.z)
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

// Find a visible connection, favouring shallow slopes. At low or high
// eye levels it may be necessary to clear an overhang before changing height.
function join(p,route=loop){
  let best=Infinity,index=-1,via=[]
  const margin=Math.min(.045,Math.max(0,gap(p)))
  for(let i=0;i<count;i++){
    const q=route[i],d=p.distanceTo(q)
    if(d>=best)continue
    if(clearLine(p,q,margin)){
      best=d;index=i;via=[]
    }else{
      // The gap between the cot and the overhead head is clear at 1.66 m.
      for(const y of [p.y,q.y,1.66]){
        const a=p.clone().setY(y),b=q.clone().setY(y)
        const cost=p.distanceTo(a)+a.distanceTo(b)+b.distanceTo(q)+.25
        if(cost<best&&clearLine(p,a,margin)&&clearLine(a,b,margin)&&clearLine(b,q,margin)){
          best=cost;index=i;via=[a,b].filter(v=>v.distanceTo(p)>.001&&v.distanceTo(q)>.001)
        }
      }
    }
  }
  return {index,via}
}

// Only attach to the perimeter on an outward approach, or when the
// local planner can no longer make progress. Keep the chosen handedness.
export function approaching(p,dir){
  return p.x*dir.x+p.z*dir.z>.48&&shell(p.x+dir.x*1.14,p.z+dir.z*1.14)<.08
}
export function alongWall(p,dir,cruising=false){
  const route=cruising?circuit:loop
  const at=i=>route[(i+count)%count]
  const {index,via}=join(p,route)
  if(index<0)return null
  const tangent=new Vector3().subVectors(at(index+2),at(index-2)).normalize()
  const sign=dir.dot(tangent)<-.05?-1:1
  const path=[p.clone(),...via]
  for(let i=0;i<=12;i++)path.push(at(index+i*sign))
  const line=smooth(path,dir.x,dir.z)
  let cursor=0,next=index+12*sign
  return (pos,distance,out)=>{
    while(distance>1e-7){
      const q=line[cursor],len=Math.max(pos.distanceTo(q),3.2*Math.abs(q.y-pos.y))
      if(len>distance){pos.lerp(q,distance/len);break}
      pos.copy(q)
      distance-=len
      if(++cursor===line.length){
        next=(next+sign+count)%count
        line.length=0;line.push(at(next));cursor=0
      }
    }
    // Interpolate the preview point too, otherwise the lens steps from
    // sample to sample even though the eye moves continuously.
    let a=pos,remaining=.91
    for(let i=cursor;i<line.length+10;i++){
      const b=i<line.length?line[i]:at(next+sign*(i-line.length+1))
      const len=horizontal(a,b)
      if(len>=remaining)return out.lerpVectors(a,b,remaining/len).sub(pos).setY(0)
      remaining-=len;a=b
    }
    return out.subVectors(a,pos).setY(0)
  }
}

// Only the entrance shot and the widest equipment shots extend past
// the removable rear wall. Route the in-cabin segment around the glass.
function passage(from,to){
  if(Math.min(from.z,to.z)>=2.71)return [from,to]
  const gate=(p,q)=>p.z>2.73?p.clone().lerp(q,(p.z-2.73)/(p.z-q.z)):p
  const enter=gate(from,to),exit=gate(to,from)
  if(Math.abs(enter.x-from.x)<1.1&&Math.abs(exit.x-to.x)<1.1&&
     gap(enter)>=-1e-6&&clearLine(enter,exit,Math.max(0,Math.min(.04,gap(enter),gap(exit)))))return [from,to]
  const a=constrain(from.clone()),b=constrain(to.clone())
  if(from.z>2.73)a.y=1.43
  if(to.z>2.73)b.y=1.43
  const points=[a]
  if(!clearLine(a,b,Math.min(.045,gap(a),gap(b)))){
    const start=join(a),end=join(b)
    if(start.index>=0&&end.index>=0){
      points.push(...start.via)
      let n=end.index-start.index
      if(Math.abs(n)>count/2)n-=Math.sign(n)*count
      for(let j=0;j<=Math.abs(n);j++)points.push(at(start.index+j*Math.sign(n)))
      points.push(...end.via.reverse())
    }
  }
  points.push(b)
  const clean=points.filter((p,i)=>!i||p.distanceTo(points[i-1])>1e-5)
  const inner=clean.length<2?[a]:[a,...smooth(clean,0,0,1)]
  if(from.distanceTo(a)>1e-5)inner.unshift(from)
  if(to.distanceTo(b)>1e-5)inner.push(to)
  return inner.length<2?[from,to]:inner
}
function angles(pose){
  const d=pose.aim.clone().sub(pose.pos)
  return [bearing(d),Math.atan2(d.y,Math.hypot(d.x,d.z))]
}
// Accelerate and brake for a quarter of the trip each. A constant-speed
// middle keeps the peak speed lower than a quintic ease over the whole path.
function glide(t){
  const u=MathUtils.clamp(t,0,1)
  if(u>.75)return 1-glide(1-u)
  if(u>=.25)return (u-.125)/.75
  return (u-Math.sin(4*Math.PI*u)/(4*Math.PI))/1.5
}
// Round the remaining kinks, especially where the path leaves the doorway.
// Relax short segments without pushing a curve through a fixture.
function soften(points){
  if(points.length===2)return {path:points,lengths:[0,points[0].distanceTo(points[1])]}
  const path=[points[0]],lengths=[0]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],d=a.distanceTo(b),n=Math.ceil(d/.055)
    for(let j=1;j<=n;j++){
      path.push(a.clone().lerp(b,j/n))
      lengths.push(d/n)
    }
  }
  const q=new Vector3()
  for(let pass=0;pass<28;pass++){
    for(let i=1;i<path.length-1;i++){
      const p=path[i],a=path[i-1],b=path[i+1]
      q.lerpVectors(a,b,.5).lerp(p,.19)
      if(q.distanceToSquared(p)<1e-10)continue
      if(q.z>2.55||gap(q)>.035&&clearLine(a,q)&&clearLine(q,b))p.copy(q)
    }
  }
  // Keep the time allotted to each bend even when rounding shortens it.
  // This slows the camera at tight corners instead of whipping it around.
  const incoming=new Vector3(),outgoing=new Vector3()
  for(let i=1;i<path.length;i++){
    outgoing.subVectors(path[i],path[i-1])
    lengths[i]=Math.max(lengths[i],outgoing.length())
    if(i>1&&incoming.lengthSq()&&outgoing.lengthSq()){
      const bend=incoming.angleTo(outgoing)
      if(bend>.12){
        for(let j=Math.max(1,i-3);j<=Math.min(path.length-1,i+2);j++){
          lengths[j]+=.043*bend
        }
      }
    }
    incoming.copy(outgoing)
  }
  for(let i=1;i<path.length;i++)lengths[i]+=lengths[i-1]
  return {path,lengths}
}
export function flight(from,to){
  const {path,lengths}=soften(passage(from.pos,to.pos.clone()))
  const length=lengths.at(-1)
  const [yaw,pitch]=angles(from)
  const [target,up]=angles(to)
  const turn=wrap(target-yaw)
  const rotation=Math.max(Math.abs(turn),Math.abs(up-pitch))
  const moveTime=Math.max(1.18+length*.59,Math.abs(to.zoom-from.zoom)*1.25)
  const panTime=rotation*1.8
  // When looking back at the door, first turn inside the room. In the
  // reverse direction, defer the turn until the lens is through the portal.
  const outside=Math.max(0,from.pos.z-2.73,to.pos.z-2.73)
  const inside=Math.max(0,length-outside)
  const lead=outside&&rotation>.85?Math.max(0,panTime*.8-inside*.51):0
  const duration=Math.max(moveTime+lead,panTime)
  const exiting=to.pos.z>from.pos.z
  const panSpan=lead?panTime:duration
  const correction=new Vector3()
  return {duration,apply(t,shot,pos,aim){
    const time=t*duration
    const mix=glide((time-(exiting?lead:0))/(duration-lead)),d=length*mix
    let i=1
    while(i<path.length-1&&lengths[i]<d)i++
    pos.lerpVectors(path[i-1],path[i],(d-lengths[i-1])/Math.max(1e-8,lengths[i]-lengths[i-1]))
    // Keep small idle movements of the actual destination continuous.
    pos.addScaledVector(correction.subVectors(shot.pos,path.at(-1)),mix)
    const [end,tilt]=angles(shot)
    const u=glide((time-(exiting?0:duration-panSpan))/panSpan)
    const a=yaw+(turn+wrap(end-yaw-turn))*u,b=MathUtils.lerp(pitch,tilt,u)
    aim.set(Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b)).add(pos)
    return mix
  }}
}
