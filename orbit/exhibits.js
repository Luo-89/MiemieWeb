import {Vector3,MathUtils} from './vendor/three.module.min.js'
import {clearLine,clearance} from './avoidance.js'

// The first seven slots follow the station's actuator order. Every fixed
// close-up has a subject, landscape eye, portrait eye and lens scale.
// Optional framing overrides reserve room for controls and the caption.
export const exhibits=[
  ['数字生命培养舱','LIFE CORE','还没见面，先听见了你的心跳。'],
  ['时光影像档案','MEMORY ARCHIVE','轻触一帧光，回到那一天。',
    [-2.405,1.545,-1.10],[-1.31,1.65,.10],[-1.125,1.65,.46],1.24,.521,{shortScale:.93}],
  ['双目巡检云台','STEREO VISION','替你望遍星海，也守着你入睡。',
    [1.26,2.20,-.52],[1.17,1.93,1.05],[1.46,1.99,1.30],1.16,.936,{target:[1.229,2.11,-.52],shortY:-.105}],
  ['智能托护摇篮','CRADLE SYSTEM','双臂轻轻合拢，托住你的第一个梦。',
    // Reserve the aisle below the arms for the visiting rover. Keep the
    // shot fixed throughout arrival, with the car clear of the caption.
    [1.925,.935,-.63],[.96,1.92,2.36],[1.32,2.09,1.97],.91,.56,{target:[2.32,1.31,-.66],shortScale:.956}],
  ['生长遥测终端','GROWTH TELEMETRY','曲线悄悄抬头，你又长大了一点。',
    [-2.33,1.545,-1.17],[-1.23,1.65,.04],[-1.013,1.65,.364],1.24,.521,{shortScale:.93}],
  ['地球记忆航图','EARTH ATLAS','三座城的灯火，连成回家的路。',
    [1.89,1.61,-2.44],[1.18,1.71,-.49],[1.47,1.70,.314],1.04,.497,{shortScale:.98}],
  ['环舱巡航单元','ORBITAL ROVER','再轻点一下，载你去舱里兜风。'],
  ['地平线观测窗','HORIZON  ·  PORT 01','晨光正沿着地球的弧线奔来。',
    [-3.25,1.955,-2.32],[-1.52,1.675,-.43],[-1.042,1.59,.152],1.08,.576,{target:[-3.30,1.955,-2.23],shortScale:.98}],
  ['环幕观景窗','PANORAMA  ·  PORT 02','星河再远，那颗蓝色的星球是家。',
    [-3.36,1.79,2.83],[-1.31,1.59,1.10],[-.75,1.44,.965],1,.606,{target:[-3.39,1.735,2.40],shortScale:.94}],
  ['咩咩数字舱徽','MIEMIE  ·  DIGITAL LIFE','星光一笔一画，写下你的名字。',
    [-3.65,1.568,.539],[-2.41,1.56,.55],[-2.12,1.56,.58],1.25,.777,{shortScale:.9}],
  ['未来计划','微型轨道仪  ·  FUTURE PLANS','星光里，藏着咩咩的未来。点击星球查看计划。',
    [-3.535,1.295,1.814],[-2.62,1.4,1.39],[-2.48,1.39,1.21],1.32,.91,{shortScale:.8,shortY:-.014}],
  ['全息银杏','HOLOGRAPHIC GINKGO','一片银杏叶，落成了满地星光。',
    [3.05,1.25,2.44],[.51,1.36,1.19],[.36,1.51,1.52],.94,.515,{target:[3.05,1.32,2.44],shortScale:.84}]
].map(([name,code,description,point,wide,narrow,zoom,portrait,{target=point,shortScale=1,shortY=0}={}])=>({
  name,code,description,point:point&&new Vector3(...point),
  pose(aspect,short=false){
    // Match the horizontal field on phones, then ease into a height-limited
    // composition for tablets. Short landscape displays need caption space.
    const t=MathUtils.smoothstep(aspect,.54,1.43)
    const pos=new Vector3(...narrow).lerp(new Vector3(...wide),t)
    const aim=new Vector3(...target).lerp(this.point,t)
    if(short)aim.y+=shortY
    const widthScale=MathUtils.clamp(aspect/.462,.82,1.42)
    const lens=MathUtils.lerp(portrait*widthScale,zoom,t)
    return {pos,aim,offset:short?.037:.052,zoom:short?lens*shortScale:lens}
  }
}))

// Park at the live patrol position. Look for a low, clear line to the
// chassis from the aisle, including when the rover is under the cradle.
export function roverPose(car,aspect,short=false){
  const aim=car.position.clone().setY(.13)
  const axis=Math.atan2(aim.z,aim.x)
  let pos,score=-Infinity
  for(const height of [.69,.48])for(let j=0;j<32;j++){
    const angle=axis+j*Math.PI/16
    const eye=new Vector3(aim.x+1.09*Math.cos(angle),height,aim.z+1.09*Math.sin(angle))
    const gap=clearance(eye.x,height,eye.z)
    if(gap<.025||!clearLine(eye,aim))continue
    const value=Math.min(gap,.28)+height*.45+.25*Math.sin(angle-axis)-.21*Math.cos(angle-axis)
    if(value>score){pos=eye;score=value}
  }
  if(!pos)pos=aim.clone().multiplyScalar(.91).setY(.56)
  return {pos,aim,offset:short?.04:.055,zoom:MathUtils.clamp(aspect*1.055,.41,short?1.39:1.49)}
}
