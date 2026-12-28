import {Vector3,MathUtils} from './vendor/three.module.min.js'
import {clearLine,clearance} from './avoidance.js'

// The first seven slots follow the station's actuator order. Every fixed
// close-up has a subject, landscape eye, portrait eye and lens scale.
export const exhibits=[
  ['数字生命培养舱','LIFE CORE','蓝色粒子勾勒出咩咩的轮廓。胸前的微光随心跳明灭，一次脉动，一帧成长记录。'],
  ['时光影像档案','MEMORY ARCHIVE','左屏从记忆库调出一帧帧家庭影像。轻触照片，翻到咩咩的下一段时光。',
    [-2.405,1.545,-1.10],[-1.31,1.65,.10],[-1.36,1.64,.89],1.24,.56],
  ['双目巡检云台','STEREO VISION','双目探头沿伸缩臂探出，追踪巡航车与机械臂的动作。巡视间隙，视线回到培养舱。',
    [1.26,2.20,-.52],[1.17,1.93,1.05],[1.09,1.89,1.42],1.16,.88],
  ['智能托护摇篮','CRADLE SYSTEM','两条机械臂从舱壁展开，分别承托头颈与身体。交接完成后，双臂折回舱壁。',
    [2.36,1.39,-.73],[2.77,2.09,1.52],[2.36,1.93,2.26],1.03,.64],
  ['生长遥测终端','GROWTH TELEMETRY','右屏把每月的生长记录绘成时间曲线。轻触屏幕，切换身长与体重示例数据。',
    [-2.33,1.545,-1.17],[-1.23,1.65,.04],[-1.24,1.64,.86],1.24,.56],
  ['地球记忆航图','EARTH ATLAS','光路串联北京、遵义与深圳。轻触城市光点，将定位环移到那一处地球坐标。',
    [1.89,1.61,-2.44],[1.18,1.71,-.49],[2.04,1.62,.39],1.04,.53],
  ['环舱巡航单元','ORBITAL ROVER','圆盘机器人沿环形通道巡检，在设备前减速驻留。再次轻触车身，切入随车视角。'],
  ['地平线观测窗','HORIZON  ·  PORT 01','工作台上方，地球的蓝色边缘掠过加压玻璃。云带向前推移，记录空间站的轨道航程。',
    [-3.25,1.955,-2.32],[-1.52,1.93,-.43],[-1.07,1.83,.44],1.08,.65],
  ['环幕观景窗','PANORAMA  ·  PORT 02','弧形舷窗把同一片地球云海延伸到舱尾。沿着大气辉光，可以望见远处的行星。',
    [-3.36,1.79,2.83],[-1.31,1.59,1.10],[-1.08,1.59,.63],1,.67],
  ['咩咩数字舱徽','MIEMIE  ·  DIGITAL LIFE','小羊是咩咩的数字身份标记。光沿着轨道刻度巡回，名字随呼吸的节奏亮起。',
    [-3.65,1.568,.539],[-2.41,1.56,.55],[-2.12,1.56,.58],1.25,.80],
  ['微型轨道仪','ORBITAL MODEL','星球沿倾斜的轴线缓缓自转。三颗卫星各循一条轨道，在窗台上演示不同的公转周期。',
    [-3.535,1.295,1.814],[-2.62,1.4,1.39],[-2.48,1.39,1.21],1.5,.91],
  ['全息银杏','HOLOGRAPHIC GINKGO','投影阵列在舱角育出一株银杏。偶尔有叶片飘落，触及底座时化作一簇微光。',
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
