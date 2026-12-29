import {Vector3,MathUtils} from './vendor/three.module.min.js'

// Chapter markers only. The camera follows one unbroken curve, including the way home.
export const shots=[
  ['入口全景',7],['生命培养舱',9],['摇篮与承托双臂',8],
  ['全息银杏',12],['01 号气密舱门',5],['弧形观景舷窗',5],
  ['咩咩舱徽',9],['舷窗与工作台',7],['回到全景',8]
]
export const starts=[]
export const duration=shots.reduce((t,[,length])=>{starts.push(t);return t+length},0)
export function chapter(t){
  const i=starts.findLastIndex(s=>s<=t)
  const [label,length]=shots[i]
  return {i,label,length,f:(t-starts[i])/length}
}
const rad=Math.PI/180, lens=Math.tan(42.8*rad/2)
const {smoothstep,smootherstep,lerp,clamp}=MathUtils
export function entrance(aspect,compact=aspect<=1.2){
  const distance=compact?6.84:clamp(10.49/aspect,5.91,6.54)
  return {pos:new Vector3(0,1.684,distance),aim:new Vector3(0,1.087,0),offset:0,zoom:compact?1.08:1.31}
}

function spline(keys){
  // Solve the nonuniform natural cubic, sharing position, velocity
  // and acceleration at every key, including the pan and optical zoom.
  const t=keys.map(k=>k[0]),n=t.length
  const channels=keys[0].slice(1).map((_,j)=>{
    const y=keys.map(k=>k[j+1]),m=t.map(()=>0),a=m.slice()
    for(let i=1;i<n-1;i++){
      const h=t[i]-t[i-1],k=t[i+1]-t[i],d=2*(h+k)-h*a[i-1]
      a[i]=k/d
      m[i]=(6*((y[i+1]-y[i])/k-(y[i]-y[i-1])/h)-h*m[i-1])/d
    }
    for(let i=n-2;i>0;i--)m[i]-=a[i]*m[i+1]
    return {y,m}
  })
  return time=>{
    let i=0
    while(i+2<n&&time>t[i+1])i++
    const h=t[i+1]-t[i],v=(time-t[i])/h,u=1-v
    return channels.map(({y,m})=>u*y[i]+v*y[i+1]+((u*u*u-u)*m[i]+(v*v*v-v)*m[i+1])*h*h/6)
  }
}

// Seconds, eye XYZ in metres, unwrapped heading, pitch and vertical FOV in degrees.
// Keep heading continuous through north to avoid an extra turn on return.
const film=spline([
  [0,0,1.684,5.91,0,-5.768,33.31],
  [1,0,1.683,5.89,0,-5.77,33.36],
  [3,0,1.66,5.32,0,-5.8,34.85],
  [6,-0.049,1.52,3.44,0.79,-5.44,39.38],
  [8,-0.11,1.392,2.26,2.84,-5.06,38.75],
  [10,-0.064,1.292,1.84,1.95,-3.67,32.42],
  [12,0.057,1.237,1.73,-1.94,-2.3,30.7],
  [14,0.145,1.254,1.785,-3.8,-2.41,33.5],
  [15.9,0.364,1.4,2.114,2.08,-4.41,42.84],
  [18,0.806,1.556,2.186,18.68,-8.2,47.55],
  [20,1.145,1.572,1.835,40.53,-9.67,48.51],
  [22,1.124,1.484,1.508,63.7,-7.8,51.72],
  [24,0.951,1.378,1.19,87.05,-3,53.74],
  [26,0.839,1.293,1.036,109.33,0.11,52.4],
  [28,0.933,1.29,1.102,121.83,0.17,51.89],
  [30,1.161,1.404,1.319,120.99,2.99,45.56],
  [32,1.405,1.526,1.512,119.43,4.6,42.65],
  [33.35,1.413,1.523,1.503,120.38,4.48,42.72],
  [35,1.063,1.46,1.31,131.69,2.34,50.42],
  [37,0.367,1.415,1.145,155.4,-0.42,55.3],
  [39,-0.205,1.383,1.112,178.33,-1.22,55.75],
  [41,-0.759,1.42,1.099,199.5,0.86,54.4],
  [43,-1.222,1.473,0.989,222.38,2.34,51.94],
  [45,-1.587,1.562,0.785,244.55,1.1,48.2],
  [47,-2.045,1.604,0.602,263.22,-1.06,43.09],
  [49,-2.345,1.59,0.523,269.26,-0.98,35.5],
  [51,-2.505,1.56,0.551,270.58,0.4,32.67],
  [52,-2.525,1.556,0.556,270.86,0.59,32.5],
  [53.3,-2.496,1.562,0.568,271.83,0.32,33.34],
  [55,-2.237,1.616,0.641,281.87,0.27,39.69],
  [57,-1.885,1.695,0.692,301.35,1.51,43.92],
  [59,-1.591,1.706,0.892,319.67,0.53,44.86],
  [61,-1.175,1.644,1.446,337.96,-2.11,45.24],
  [63,-0.637,1.577,2.145,353.33,-5.14,44.25],
  [65,-0.138,1.579,2.986,362.16,-6.13,42.81],
  [67,0,1.665,4.35,360,-5.87,37.53],
  [69,0,1.684,5.667,360,-5.77,33.91],
  [70,0,1.684,5.91,360,-5.768,33.31]
])

// Base corrections in metres and vertical degrees for the mobile aisle.
const mobile=spline([
  [0,0,0,40],[3,0,.11,52],[6,0,.27,68],
  [8,0,.58,77],[10,0,.47,72],[12,0,.34,64],[14,0,.38,66],
  [16,0,.19,72],[19,0,0,77],[24,0,0,79],[28,-.08,0,78],
  [32,-.48,-.29,75],[35,-.13,-.08,77],[37,0,0,79],
  [41,0,0,79],[45,.12,0,76],[47,.22,0,70],
  [49,.34,0,60],[52,.39,0,57],[54,.35,0,61],
  [57,.05,0,71],[59,0,0,73],[63,0,.25,78],
  [65,0,.31,73],[67,0,.18,61],[69,0,.05,44],[70,0,0,40]
])
const portraitAspect=9/16
function hold(t,start,inPlace,leave,end){
  return smootherstep(t,start,inPlace)*(1-smootherstep(t,leave,end))
}
export function viewAt({i,f},aspect,compact=aspect<=1.2){
  const t=starts[i]+f*shots[i][1]
  const edge=Math.min(t,duration-t)
  const home=entrance(aspect,compact)
  if(edge<=0)return home
  // Use the recorded 9:16 path on tall phones. Blend back to the existing
  // framing on wider displays, leaving the landscape path untouched.
  const a=1-smoothstep(Math.max(aspect,portraitAspect),.46,1.45)
  const [dx,dz,vertical]=mobile(t)
  const [x,y,z,yaw,pitch,fov]=film(t)
  const blend=smoothstep(edge,0,1.15)
  const pos=new Vector3(x+dx*a,y,z+dz*a+(home.pos.z-5.91)*smoothstep(z,2.86,5.91))
  const wide=Math.atan(Math.tan(vertical*rad/2))
  const lensAngle=lerp(fov*rad/2,wide,a)
  let zoom=lerp(lens/Math.tan(lensAngle),home.zoom,smoothstep(z,compact?3.6:5.45,5.91))
  const homeTilt=Math.atan2(home.aim.y-home.pos.y,home.pos.z)
  // In portrait, retain the projector foot as the camera moves into the canopy.
  const garden=smoothstep(t,27,32)*(1-smoothstep(t,33,36))
  let tilt=lerp((pitch-7.8*a*garden)*rad,homeTilt,smoothstep(z,4,5.91))
  if(blend<1){
    tilt=lerp(homeTilt,tilt,blend)
    zoom=lerp(home.zoom,zoom,blend)
    pos.lerp(home.pos,1-blend)
  }
  let angle=(t<duration/2?yaw:yaw-360)*rad*blend
  if(aspect<1){
    const weight=1-smoothstep(aspect,portraitAspect,1)
    const cot=weight*hold(t,16,18.8,19.5,22)
    const tree=weight*hold(t,24,28,33,36.5)
    const badge=weight*hold(t,46,51,53,57)
    pos.x-=.157*badge+.076*tree
    pos.z-=.036*tree
    angle-=2.25*rad*cot
    tilt-=3.3*rad*tree
    // Widen the field as the camera approaches the glass to preserve
    // horizontal coverage on tall phones without changing the entrance.
    const fit=lerp(1,clamp(aspect/portraitAspect,.72,1),hold(t,5.5,11,60,66))
    zoom*=fit*(1+.094*badge-.028*tree+.049*cot)
  }
  const aim=new Vector3(Math.sin(angle),Math.tan(tilt),-Math.cos(angle)).add(pos)
  return {pos,aim,zoom,offset:0}
}

