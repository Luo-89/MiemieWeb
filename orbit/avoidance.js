import {Vector3} from './vendor/three.module.min.js'

// Camera clearances in metres. A rotated rectangle uses its local X/Z
// half extents, bottom and top. The seat back ends at 1.19 m; the cot's
// lower support extends below the mattress.
const boxes=[
  [-2.68,-1.39,.74,1.19,.54,.31,1.78],
  [-1.72,-2.54,0,.57,.54,0,2.53],
  [2.42,-.68,.612,1.06,.57,.61,1.56],
  [2.9,-1.62,.612,.78,.27,1.25,2.53],
  [1.87,-2.56,-.36,.87,.43,1.05,2.18],
  [3.06,2.45,0,.39,.38,0,.43]
].map(([x,z,a,w,d,lo,hi])=>({x,z,c:Math.cos(a),s:Math.sin(a),w,d,lo,hi}))
const circles=[
  [-2.32,-.84,.53,0,1.30],       // chair
  [1.32,-.64,.59,1.78,3],       // surveillance head
  [0,0,1.34,0,1.16],            // instrument island
  [0,0,.98,1.16,2.1],           // outer glass
  [0,0,.64,2.1,3]               // service hoses
]
const walls=[[-1,-1,4.48],[1,-1,4.39],[-1,1,5.09],[1,1,4.84]]
const left=-3.12,right=3.06,front=-2.23,rear=2.73
export function shell(x,z){
  let gap=Math.min(x-left,right-x,z-front,rear-z)
  for(const [a,b,d] of walls)gap=Math.min(gap,(d-a*x-b*z)*Math.SQRT1_2)
  return gap
}

// Signed horizontal free space at the eye height. The same shapes are
// used for finding a route, checking the curves and the final hard stop.
export function clearance(x,y,z){
  let gap=shell(x,z)
  for(const b of boxes){
    if(y<b.lo||y>b.hi)continue
    const dx=x-b.x,dz=z-b.z
    gap=Math.min(gap,Math.max(Math.abs(b.c*dx-b.s*dz)-b.w,Math.abs(b.s*dx+b.c*dz)-b.d))
  }
  for(const [cx,cz,r,lo,hi] of circles){
    if(y<lo||y>hi)continue
    gap=Math.min(gap,Math.sqrt((x-cx)**2+(z-cz)**2)-r)
  }
  return gap
}

export function constrain(p){
  p.y=Math.max(.39,Math.min(2.55,p.y))
  // Resolve overlapping envelopes when entering from an equipment camera.
  for(let pass=0;pass<5;pass++){
    p.x=Math.max(left,Math.min(right,p.x))
    p.z=Math.max(front,Math.min(rear,p.z))
    for(const [nx,nz,edge] of walls){
      const over=(nx*p.x+nz*p.z-edge)/2
      if(over>0){p.x-=nx*over;p.z-=nz*over}
    }
    for(const b of boxes){
      if(p.y<b.lo||p.y>b.hi)continue
      const u=b.c*(p.x-b.x)-b.s*(p.z-b.z),v=b.s*(p.x-b.x)+b.c*(p.z-b.z)
      if(Math.abs(u)>=b.w||Math.abs(v)>=b.d)continue
      const du=(u<0?-b.w:b.w)-u,dv=(v<0?-b.d:b.d)-v
      if(Math.abs(du)<Math.abs(dv)){p.x+=b.c*du;p.z-=b.s*du}
      else {p.x+=b.s*dv;p.z+=b.c*dv}
    }
    for(const [x,z,r,lo,hi] of circles){
      if(p.y<lo||p.y>hi)continue
      const dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz)
      if(d<r){p.x=x+dx*r/(d||1);p.z=z+(d?dz*r/d:r)}
    }
    if(clearance(p.x,p.y,p.z)>-1e-6)return p
  }
  // An inspection lens may start in overlapping exclusion volumes.
  // Alternating projections can bounce between the same two faces.
  for(let r=.04;r<=1.6;r+=.04){
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a)
      if(clearance(x,p.y,z)>.015)return p.set(x,p.y,z)
    }
  }
  return p
}

const cell=.12,side=16,width=side*2+1,rows=39
const length=width*rows
const gapAt=p=>clearance(p.x,p.y,p.z)
const point=new Vector3()
// Clip each obstacle to the part of the segment within its height band.
// Fixed-distance probes can miss the lip of a desk or the island when
// the aisle planner changes height next to a corner.
export function clearLine(a,b,margin=0){
  const pad=margin-1e-6
  if(shell(a.x,a.z)<pad||shell(b.x,b.z)<pad)return false
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  let enter,exit
  function clip(p,d,lo,hi){
    if(Math.abs(d)<1e-12)return p>=lo&&p<=hi
    const u=(lo-p)/d,v=(hi-p)/d
    enter=Math.max(enter,Math.min(u,v))
    exit=Math.min(exit,Math.max(u,v))
    return enter<=exit
  }
  for(const box of boxes){
    enter=0;exit=1
    if(!clip(a.y,dy,box.lo,box.hi))continue
    const x=a.x-box.x,z=a.z-box.z,{c,s}=box
    if(clip(c*x-s*z,c*dx-s*dz,-box.w-pad,box.w+pad)&&
       clip(s*x+c*z,s*dx+c*dz,-box.d-pad,box.d+pad))return false
  }
  const lenSq=dx*dx+dz*dz
  for(const [x,z,r,lo,hi] of circles){
    enter=0;exit=1
    if(!clip(a.y,dy,lo,hi))continue
    const t=lenSq?Math.max(enter,Math.min(exit,((x-a.x)*dx+(z-a.z)*dz)/lenSq)):enter
    if((a.x+dx*t-x)**2+(a.z+dz*t-z)**2<(r+pad)**2)return false
  }
  return true
}

// A short strip aligned with the user's direction. Walk each row forward,
// then sweep left and right. No backward edges, even for a head-on hit.
// Costs favour a clear aisle and rejoining the original line after a detour.
function search(pos,dx,dz,height,preferred,sideBias){
  const base=new Vector3(pos.x,height,pos.z)
  if(!clearLine(pos,base))return null
  const cost=new Float32Array(length).fill(Infinity)
  const parent=new Int16Array(length).fill(-1)
  const gap=new Float32Array(width)
  const startGap=Math.max(0,gapAt(base))
  let best=-1,score=0
  const lift=Math.abs(height-pos.y)+.4*Math.abs(height-preferred)
  const locate=(i,p)=>p.set(pos.x+cell*(dx*Math.floor(i/width)-dz*(i%width-side)),
      height,pos.z+cell*(dz*Math.floor(i/width)+dx*(i%width-side)))
  function link(i,j,from,distance){
    if(gap[j]<0||cost[from]===Infinity)return
    const penalty=Math.max(0,.22-gap[j])
    const next=cost[from]+distance*(1+penalty*2.6+.055*Math.abs(j-side)*cell)
    if(next<cost[i]){cost[i]=next;parent[i]=from}
  }
  for(let row=0;row<rows;row++){
    const start=row*width
    for(let j=0;j<width;j++){
      const i=start+j
      const free=gapAt(locate(i,point))
      // A camera already touching a flat face must be able to slide
      // along it first. Grow the safety margin with forward progress.
      const pad=Math.min(.103,startGap+.03*row)
      gap[j]=free+1e-6>=pad?free+1e-6:-1
      if(row===0){
        if(j===side)cost[i]=0
        continue
      }
      link(i,j,i-width,cell)
      if(j>0)link(i,j,i-width-1,cell*Math.SQRT2)
      if(j<width-1)link(i,j,i-width+1,cell*Math.SQRT2)
    }
    for(let j=1;j<width;j++)link(start+j,j,start+j-1,cell)
    for(let j=width-2;j>=0;j--)link(start+j,j,start+j+1,cell)
    let reachable=false
    for(let j=0;j<width;j++){
      if(!isFinite(cost[start+j]))continue
      reachable=true
      const offset=(j-side)*cell
      const value=row*cell*3.6-cost[start+j]-.95*Math.abs(offset)-2.05*lift
        +Math.min(.2,gap[j])*.5+(Math.sign(offset)===sideBias?.025:0)
      if(row>=2&&value>score){best=start+j;score=value}
    }
    if(!reachable)break
  }
  if(best<0)return null
  const path=[]
  for(let i=best;i>=0;i=parent[i])path.push(locate(i,new Vector3()))
  path.reverse()
  if(lift>0&&height!==pos.y)path.unshift(pos.clone())
  // Return to the user's eye level as soon as the remaining path permits.
  if(height!==preferred){
    for(let i=path.length-1;i>0;i--){
      const down=path[i].clone().setY(preferred)
      if(!clearLine(path[i],down))break
      path[i]=down
    }
  }
  return {path,score}
}

// String-pull across visible waypoints, then round each corner without
// crossing a collider. Slopes are limited to avoid a sudden vertical bob.
export function smooth(path,dx,dz,maxSlope=.43){
  const turns=[path[0]]
  for(let i=0;i<path.length-1;){
    let j=path.length-1
    const a=path[i]
    for(;j>i+1;j--){
      const b=path[j]
      if(Math.abs(b.y-a.y)>maxSlope*a.distanceTo(b))continue
      if(clearLine(a,b,Math.min(.09,gapAt(a),gapAt(b))))break
    }
    turns.push(path[j])
    i=j
  }
  const route=[]
  // Ease into a bypass instead of snapping from forward to diagonal.
  // If the user is already against the obstacle, go straight to the tangent.
  const first=turns[0],second=turns[1]
  const reach=Math.min(.55,.5*first.distanceTo(second))
  if(reach>.12&&(dx||dz)){
    const mid=first.clone().lerp(second,reach/first.distanceTo(second))
    const lead=Math.min(reach*.54,(mid.x-first.x)*dx+(mid.z-first.z)*dz)
    const control=first.clone().add(new Vector3(dx*lead,0,dz*lead))
    const entry=[first]
    for(let j=1;j<=10;j++){
      const t=j/10
      const q=first.clone().lerp(control,t).lerp(point.lerpVectors(control,mid,t),t)
      if(!clearLine(entry.at(-1),q,.025))break
      entry.push(q)
    }
    if(entry.length===11)route.push(...entry.slice(1))
  }
  for(let i=1;i<turns.length-1;i++){
    const a=turns[i-1],b=turns[i],c=turns[i+1]
    const reach=Math.min(.39,.47*a.distanceTo(b),.47*b.distanceTo(c))
    if(reach<.02){route.push(b);continue}
    const l=b.clone().lerp(a,reach/a.distanceTo(b)),r=b.clone().lerp(c,reach/b.distanceTo(c))
    const arc=[l]
    for(let j=1;j<=8;j++){
      const t=j/8
      const q=l.clone().lerp(b,t).lerp(point.lerpVectors(b,r,t),t)
      if(!clearLine(arc.at(-1),q,.015))break
      arc.push(q)
    }
    if(arc.length===9)route.push(...arc)
    else route.push(b)
  }
  route.push(turns.at(-1))
  return route
}

export function avoidance(){
  let route=[],index=0,forwardX=0,forwardZ=0,preferred=null,sideBias=0,cooldown=0
  const trial=new Vector3()
  function reset(){
    route=[];index=0;preferred=null;sideBias=0;cooldown=0
  }
  function plan(pos,dx,dz){
    forwardX=dx;forwardZ=dz;index=0
    const levels=new Set([pos.y,preferred])
    // Only try a small rise or dip if it actually clears an obstruction.
    for(const h of [1.39,1.66,1.23,.5]){
      if(Math.abs(h-preferred)>.36||Math.abs(h-pos.y)>.38)continue
      if(clearance(pos.x,h,pos.z)<0)continue
      levels.add(h)
    }
    let best=null
    for(const h of levels){
      const candidate=search(pos,dx,dz,h,preferred,sideBias)
      if(candidate&&(!best||candidate.score>best.score))best=candidate
    }
    if(!best){route=[];return}
    route=smooth(best.path,dx,dz)
    const turn=route.find(p=>Math.abs((p.z-pos.z)*dx-(p.x-pos.x)*dz)>.12)
    if(turn)sideBias=Math.sign((turn.z-pos.z)*dx-(turn.x-pos.x)*dz)
  }
  function move(pos,delta,dt){
    const distance=Math.hypot(delta.x,delta.z)
    if(preferred===null)preferred=pos.y
    if(Math.abs(delta.y)>.00001){
      // Manual height input takes priority. Never eject the camera sideways.
      const h=Math.max(.39,Math.min(2.55,pos.y+delta.y))
      if(clearance(pos.x,h,pos.z)>=-1e-6)pos.y=h
      reset()
      preferred=pos.y
    }
    if(distance<.00001){route=[];index=0;cooldown=0;sideBias=0;return}
    const dx=delta.x/distance,dz=delta.z/distance
    const alignment=dx*forwardX+dz*forwardZ
    if(alignment<.979){route=[];index=0;cooldown=0}
    cooldown-=dt
    if(index>=route.length&&cooldown<=0&&Math.abs(delta.y)<=.00001){
      // A clear path requires only a few cheap probes, no grid search.
      for(let i=1;i<=10;i++){
        const x=pos.x+dx*i*.105,z=pos.z+dz*i*.105
        if(shell(x,z)<0)break
        if(clearance(x,pos.y,z)<.085){
          plan(pos,dx,dz)
          cooldown=.22
          break
        }
      }
    }
    if(index<route.length){
      let left=distance
      while(index<route.length&&left>1e-7){
        const target=route[index]
        const len=Math.max(pos.distanceTo(target),2.4*Math.abs(pos.y-target.y))
        const f=len<=left?1:left/len
        trial.lerpVectors(pos,target,f)
        if(gapAt(trial)<-1e-6){route=[];index=0;cooldown=0;return}
        pos.copy(trial)
        left-=len
        if(f===1)index++
      }
      return
    }
    trial.copy(pos).add(delta)
    trial.y=pos.y
    if(Math.abs(preferred-pos.y)>.0001){
      const restore=pos.y+Math.sign(preferred-pos.y)*Math.min(distance*.32,Math.abs(preferred-pos.y))
      if(clearance(trial.x,restore,trial.z)>.06)trial.y=restore
    }
    // Slow down only when closing in on a wall, never on departure.
    const gap=shell(pos.x,pos.z)
    if(shell(trial.x,trial.z)<gap-1e-6)trial.lerp(pos,Math.max(0,.88-gap*2.8))
    constrain(trial)
    if(trial.distanceTo(pos)<=distance*1.1&&gapAt(trial)>=-1e-6)pos.copy(trial)
  }
  function preview(eye,out){
    for(let i=index;i<route.length;i++){
      out.subVectors(route[i],eye).setY(0)
      if(out.lengthSq()>.25)return true
    }
    return index<route.length&&out.lengthSq()>.015
  }
  return {move,reset,preview}
}
