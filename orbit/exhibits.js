import {Vector3,MathUtils} from './vendor/three.module.min.js'
import {clearLine,clearance} from './avoidance.js'

// The first seven slots follow the station's actuator order. Every fixed
// close-up has a subject, landscape eye, portrait eye and lens scale.
export const exhibits=[
  ['数字生命培养舱','LIFE CORE','还没见面，先听见了你的心跳。'],
  ['时光影像档案','MEMORY ARCHIVE','轻触一帧光，回到那一天。',
    [-2.405,1.545,-1.10],[-1.31,1.65,.10],[-1.36,1.64,.89],1.24,.56],
  ['双目巡检云台','STEREO VISION','替你望遍星海，也守着你入睡。',
    [1.26,2.20,-.52],[1.17,1.93,1.05],[1.09,1.89,1.42],1.16,.88],
  ['智能托护摇篮','CRADLE SYSTEM','双臂轻轻合拢，托住你的第一个梦。',
    [2.36,1.39,-.73],[2.77,2.09,1.52],[2.36,1.93,2.26],1.03,.64],
  ['生长遥测终端','GROWTH TELEMETRY','曲线悄悄抬头，你又长大了一点。',
    [-2.33,1.545,-1.17],[-1.23,1.65,.04],[-1.24,1.64,.86],1.24,.56],
  ['地球记忆航图','EARTH ATLAS','三座城的灯火，连成回家的路。',
    [1.89,1.61,-2.44],[1.18,1.71,-.49],[2.04,1.62,.39],1.04,.53],
  ['环舱巡航单元','ORBITAL ROVER','再轻点一下，载你去舱里兜风。'],
  ['地平线观测窗','HORIZON  ·  PORT 01','晨光正沿着地球的弧线奔来。',
    [-3.25,1.955,-2.32],[-1.52,1.93,-.43],[-1.07,1.83,.44],1.08,.65],
  ['环幕观景窗','PANORAMA  ·  PORT 02','星河再远，那颗蓝色的星球是家。',
    [-3.36,1.79,2.83],[-1.31,1.59,1.10],[-1.08,1.59,.63],1,.67],
  ['咩咩数字舱徽','MIEMIE  ·  DIGITAL LIFE','星光一笔一画，写下你的名字。',
    [-3.65,1.568,.539],[-2.41,1.56,.55],[-2.12,1.56,.58],1.25,.80],
  ['微型轨道仪','ORBITAL MODEL','小小的你，牵动了整个宇宙。',
    [-3.535,1.295,1.814],[-2.62,1.4,1.39],[-2.48,1.39,1.21],1.5,.91],
  ['全息银杏','HOLOGRAPHIC GINKGO','一片银杏叶，落成了满地星光。',
    [3.05,1.25,2.44],[.51,1.36,1.19],[.21,1.39,1.61],.94,.66]
].map(([name,code,description,point,wide,narrow,zoom,portrait])=>({
  name,code,description,point:point&&new Vector3(...point),
  pose(aspect){
    const t=MathUtils.smoothstep(aspect,.44,1.42)
    const pos=new Vector3(...narrow).lerp(new Vector3(...wide),t)
    return {pos,aim:this.point,offset:.052,zoom:MathUtils.lerp(portrait,zoom,t)}
  }
}))

// Park at the live patrol position. Look for a low, clear line to the
// chassis from the aisle, including when the rover is under the cradle.
export function roverPose(car,aspect){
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
  return {pos,aim,offset:.055,zoom:MathUtils.clamp(aspect*1.12,.53,1.49)}
}
