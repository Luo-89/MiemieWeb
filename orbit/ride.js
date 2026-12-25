import {vehicleCamera} from './vehicle-camera.js'
import {ease} from './actuators.js'
import * as T from './vendor/three.module.min.js'

// Framing points, in the same world coordinates as the exhibit.
const stations={
  island:['中央操作台',0,1.12,.07,.64],
  desk:['数据工位',-2.55,1.46,-1.51,.84],
  rack:['冷藏柜',-1.56,1.36,-2.21,.66],
  map:['成长地图',1.81,1.63,-2.43,.81],
  cot:['睡眠摇篮',2.35,1.19,-.72,.695]
}
const subjects={manual:'手动云台',rover:'圆盘机器人',cradle:'摇篮托臂',bottle:'摇奶机械臂',warmer:'奶瓶加热器',bed:'睡眠摇篮',pod:'生命培养舱'}
const {atan2,sin,cos,hypot}=Math
export function railPosition(angle,pos=new T.Vector3()){
  // Move inward before passing the cot so we can keep a higher eye line.
  const u=Math.atan2(sin(angle),cos(angle))
  const low=ease(u,-.74,-.055)*(1-ease(u,.60,1.39))
  const r=1.94-.514*low
  return pos.set(r*cos(angle-.615),1.36-.642*low,r*sin(angle-.615))
}
export function rideCamera(devices,state,caption,input){
  const pan=devices[2].getObjectByName('surveillance-pan')
  const pitch=devices[2].getObjectByName('surveillance-pitch')
  const car=devices[6].position
  const pos=new T.Vector3(),aim=new T.Vector3()
  const vehicle=vehicleCamera(devices[6])
  let lastLens
  function label(text){
    if(caption.textContent!==text)caption.textContent=text
  }
  return (mode,aspect,dt=0)=>{
    if(mode===2){
      lastLens=undefined
      // Optical centre just beyond the two front elements. No visible
      // housing, simulated screen or independent "look at" animation.
      pitch.localToWorld(pos.set(0,0,.227))
      pitch.localToWorld(aim.set(0,0,1.227))
      label(subjects[pan.userData.subject]||'舱内巡视')
      return {pos,aim,zoom:Math.min(.86,aspect*.92),offset:0}
    }
    // A level horizon and an angular offset isolate the camera from
    // wheel rotation, braking and the varying curvature of the aisle.
    railPosition(atan2(car.z,car.x),pos)
    const dx=car.x-pos.x,dz=car.z-pos.z
    const baseYaw=atan2(dx,dz),basePitch=atan2(pos.y-.28,hypot(dx,dz))
    let yaw=baseYaw,down=basePitch
    const baseZoom=Math.min(.769,aspect*.99)
    let zoom=baseZoom
    const {shot,look,observe,attention,hand}=state
    let title='环舱巡航'
    if(shot&&(look>0||observe>0)){
      const key=shot.station,u=observe
      const [name,x,y,z,lens]=stations[key]
      // The transition between the traveling and stationary compositions
      // shares the same base ray. No change of aim on the braking frame.
      if(look>0){
        const open=shot.wide
        const along=key==='rack'||(shot.through&&u<1&&state.station==='desk')
        yaw+=look*(open?-.54:along?.27:.046)
        down+=look*((open?-.015:.07)-down)
        zoom*=1-(open?.16:.075)*look
        if(look>.32)title=open?'舱室环视':along?(attention>.35?'摇奶机械臂':'冷藏柜'):name
      }
      if(u>0){
        if(key==='map'){pos.x+=.86*u;pos.z+=.61*u}
        if(key==='cot')pos.y+=.499*u
        const weight=key==='desk'?.54*attention:key==='rack'?.44*attention:0
        const tx=x+shot.dx+weight*(hand.x-x)
        const ty=y+shot.dy+weight*(hand.y-y)
        const tz=z+weight*(hand.z-z)
        // Compute the final ray at the dolly endpoint. Recomputing it
        // from a moving eye would accelerate the pan near the map.
        const endX=pos.x+(key==='map'?.86*(1-u):0)
        const endZ=pos.z+(key==='map'?.61*(1-u):0)
        const endY=pos.y+(key==='cot'?.499*(1-u):0)
        const delta=atan2(tx-endX,tz-endZ)-baseYaw
        yaw+=u*atan2(sin(delta),cos(delta))
        down+=u*(atan2(endY-ty,hypot(tx-endX,tz-endZ))-basePitch)
        const widthLimit=key==='cot'?.665:key==='island'?.774:.87
        zoom+=u*(Math.min(lens*shot.lens,aspect*widthLimit)-baseZoom)
        if(u>.15)title=weight>.22?'摇奶机械臂':name
      }
    }
    if(input){
      const lens=input.lensVersion
      const pose=vehicle(pos,yaw,down,zoom,aspect,dt,!!state.control,input,lastLens!==lens)
      lastLens=lens
      yaw=pose.yaw;down=pose.down;zoom=pose.zoom
      if(input.firstPerson)title=state.station?'驻车观察':'环舱巡航'
      const head=input.orient(yaw,down,devices[6].rotation.y)
      yaw=head.yaw
      down=head.down
      if(state.control)title=state.control==='manual'?'手动驾驶':'正在回轨'
      if(head.manual)title='自由环视'
    }
    label(state.warming&&title==='摇奶机械臂'?'奶瓶加热器':title)
    aim.set(sin(yaw)*cos(down),-sin(down),cos(yaw)*cos(down)).add(pos)
    return {pos,aim,zoom,offset:0}
  }
}
