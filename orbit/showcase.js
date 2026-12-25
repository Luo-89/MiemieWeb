import * as T from './vendor/three.module.min.js'

// Positions in metres and vertical fields of view in degrees. The same
// shots are used for the live chapters and the high-resolution export.
export const shots=[
  ['展厅全景',4,[0,1.684,5.96],[0,1.09,0],33],
  ['环舱 · 生命保障区',6,[-.88,1.46,2.46],null,41,-1,[13,40,-.051]],
  ['环舱 · 观景区',7,[.06,1.43,1.48],null,42,-1,[75,108,-.07]],
  ['环舱 · 气密舱门',7,[0,1.26,1.17],null,43,-1,[163,197,-.067]],
  ['环舱 · 全息花园',6,[-.12,1.4,1.52],null,42,-1,[235,261,-.07]],
  ['环舱 · 摇篮区',7,[.89,1.43,2.47],null,41,-1,[302,333,-.068]],
  ['生命培养舱',4,[.59,1.41,2.83],[0,1.31,0],32],
  ['中央操作台',4,[.38,1.44,2.77],[0,.62,.62],34],
  ['舷窗数据工位',4,[-.97,1.74,.59],[-2.68,1.33,-1.38],40],
  ['营养液供给',3,[-1.51,1.83,-.96],[-1.74,1.84,-2.34],38],
  ['冷藏与温奶机械臂',4,[-1.46,1.37,-.82],[-1.72,1.19,-2.21],40],
  ['成长地图',3,[1.72,1.55,-.72],[1.91,1.61,-2.49],37],
  ['双目监控云台',3,[1.24,1.93,1.23],[1.25,2.11,-.51],34,-1,null,'head'],
  ['摇篮与承托双臂',6,[1.36,1.79,1.73],[2.39,1.27,-.71],38,3],
  ['圆盘巡航机器人',3],
  ['01 号气密舱门',3,[1.68,1.44,.14],[0,1.38,3.19],40],
  ['供电与存储阵列',3,[1.86,1.953,1.77],[2.304,1.86,3.025],39],
  ['弧形观景舷窗',3,[-1.17,1.53,1.16],[-3.11,1.61,2.52],40],
  ['窗台星球仪',3,[-2.54,1.383,1.39],[-3.53,1.30,1.81],32],
  ['咩咩舱徽',3,[-2.43,1.56,.49],[-3.66,1.568,.539],34],
  ['全息银杏与物资柜',4,[.54,1.32,1.09],[3.05,1.207,2.44],43],
]
export const starts=[]
export const duration=shots.reduce((t,shot)=>{starts.push(t);return t+shot[1]},0)
const v=(...p)=>new T.Vector3(...p)
const {sin,cos,PI}=Math
export function chapter(t){
  const i=starts.findLastIndex(s=>s<=t)
  const [label,length,,,,focus=-1]=shots[i]
  return {i,label,length,focus,f:(t-starts[i])/length}
}
export function viewAt({i,f},aspect,devices){
  const [, ,eye,target,lens,,pan,track]=shots[i]
  // Integrate a raised-cosine speed ramp. Coast through the middle of
  // each shot, coming to a complete rest on both sides of every cut.
  const r=.21
  const ramp=t=>(t-r/PI*sin(PI*t/r))*.5/(1-r)
  const u=f<r?ramp(f):f>1-r?1-ramp(1-f):(f-r*.5)/(1-r),k=u-.5
  let pos,aim,fov
  if(pan){
    const [from,to,slope]=pan
    const a=(from+(to-from)*u)*PI/180
    pos=v(...eye)
    aim=v(-sin(a),slope,-cos(a)).add(pos)
    fov=lens
  }else if(!eye){
    const car=devices[6].position
    const a=Math.atan2(car.z,car.x)
    aim=v(car.x,.136,car.z)
    pos=v(1.48*cos(a-.78),.69,1.48*sin(a-.78))
    fov=31
  }else{
    pos=v(...eye);aim=v(...target)
    if(track==='head')aim.copy(devices[2].getObjectByName('surveillance-pitch').getWorldPosition(v())).lerp(aim,.19)
    const slide=i===0?0:.128
    pos.addScaledVector(v(aim.z-pos.z,0,pos.x-aim.x).normalize(),slide*k)
    pos.lerp(aim,k*(i===0?.048:.056))
    fov=lens
  }
  const zoom=Math.tan(42.8*PI/360)/Math.tan(fov*PI/360)
  return {pos,aim,zoom:zoom*Math.max(.64,Math.min(1,aspect/1.47)),offset:0}
}




