import {probeLimits as limits} from './actuators.js'
import {wrap} from './driving.js'

const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value))
const el=id=>document.getElementById(id)
const keys=['KeyW','KeyA','KeyS','KeyD']

// Steering and looking use separate pointer captures. On a touch screen
// one thumb can drive while the other pans the camera.
export function rideInput(view,rig,state,active,resume){
  const pad=el('joystick'),knob=el('knob'),reset=el('rejoin'),bearing=el('bearing')
  const armReadout=el('armReadout')
  const pan=rig.getObjectByName('surveillance-pan')
  const pitch=rig.getObjectByName('surveillance-pitch')
  const pressed=new Set()
  let forward=0,turn=0
  function takeHead(){
    if(!look)look={yaw:pan.rotation.y,down:pitch.rotation.x,
      swing:pan.userData.swing,reach:pan.userData.reach}
    timer=4
  }
  const command={throttle:0,steer:0,recall:false}
  let mode=0,stick=null,drag=null,look=null,timer=0,dt=0
  let yaw=0,down=0,returning=false,firstPerson=false,lensVersion=0
  let lastYaw,lastPitch,settling=0
  function releaseStick(){
    pressed.clear()
    stick=null
    knob.style.transform=''
    forward=turn=command.throttle=command.steer=0
  }
  function interrupt(){
    releaseStick()
    drag=null
  }
  function steer(x,y,fine=false){
    const size=Math.max(1,Math.hypot(x,y))
    const gain=fine?.33:1
    turn=x*gain
    forward=-y*gain
    if(mode===1){
      if(x||y)command.recall=false
      // W+D keeps forward torque. Ease the yaw rate when rolling fast.
      command.steer=turn*(1-.24*Math.abs(forward))
      command.throttle=forward
      if(x||y)resume()
    }else if(mode===2&&(x||y))takeHead()
    knob.style.transform='translate('+x/size*pad.clientWidth*.32+'px,'+y/size*pad.clientWidth*.32+'px)'
  }
  function onStick(e){
    if(e.pointerId!==stick)return
    const box=pad.getBoundingClientRect(),r=box.width*.5
    const x=(e.clientX-box.left-r)/(.66*r),y=(e.clientY-box.top-r)/(.66*r)
    // A progressive dead zone avoids the old step from zero to 10%.
    const curve=v=>{
      const t=clamp((Math.abs(v)-.095)/.905,0,1)
      return Math.sign(v)*t*(.47+.53*t)
    }
    steer(curve(x),curve(y))
  }
  pad.onpointerdown=e=>{
    if(!mode||!active()||stick!==null||e.button!==0)return
    e.preventDefault()
    stick=e.pointerId
    pad.setPointerCapture(stick)
    onStick(e)
  }
  pad.onpointermove=onStick
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
    if(e.pointerId===stick)releaseStick()
  }
  function key(e){
    if(!mode||stick!==null)return
    const shift=e.code==='ShiftLeft'||e.code==='ShiftRight'
    if(!keys.includes(e.code)&&!shift)return
    if(e.type==='keydown'){
      if(e.repeat||!active()||e.altKey||e.ctrlKey||e.metaKey)return
      pressed.add(e.code)
    }else pressed.delete(e.code)
    if(!shift)e.preventDefault()
    steer(pressed.has('KeyD')-pressed.has('KeyA'),pressed.has('KeyS')-pressed.has('KeyW'),
      pressed.has('ShiftLeft')||pressed.has('ShiftRight'))
  }
  window.addEventListener('keydown',key)
  window.addEventListener('keyup',key)
  window.addEventListener('blur',interrupt)
  document.addEventListener('visibilitychange',interrupt)

  view.addEventListener('pointerdown',e=>{
    if(!mode||!active()||drag||e.button!==0)return
    view.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  })
  view.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!dx&&!dy)return
    if(mode===2)takeHead()
    else if(!look||returning)look={yaw,down}
    returning=false
    // The rover looks along local +Z. A screen-right turn decreases yaw,
    // while pitching down increases the camera's down angle.
    const gain=(mode===1?-2.56:1.68)/Math.max(320,Math.min(innerWidth,innerHeight))
    look.yaw+=gain*dx
    look.down-=gain*dy
    if(mode===2){
      look.yaw=clamp(look.yaw,-limits.pan,limits.pan)
      look.down=clamp(look.down,limits.up,limits.down)
    }else{
      look.yaw=clamp(look.yaw,yaw-1.32,yaw+1.32)
      look.down=clamp(look.down,-1.3,1.34)
    }
    drag.x=e.clientX
    drag.y=e.clientY
    timer=mode===1?3:4
  })
  function releaseView(e){
    if(drag?.id===e.pointerId)drag=null
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,releaseView)
  reset.onclick=()=>{
    if(mode===2)releaseStick()
    if(mode===1&&state.control){
      releaseStick()
      command.recall=true
      resume()
    }
    drag=null
    timer=0
  }
  return {
    command,interrupt,
    get firstPerson(){return firstPerson},
    get lensVersion(){return lensVersion},
    get looking(){return !!look&&!returning},
    get inspecting(){return !!look},
    setLens(first,travel=false){
      // Maintain throttle, steering
      // and joystick capture throughout, including when V is held down.
      firstPerson=first
      if(travel)return
      lensVersion++
      drag=look=null
      timer=settling=0
      returning=false
      lastYaw=undefined
    },
    get gimbal(){return mode===2&&look?{...look,dt}:null},
    setMode(next){
      interrupt()
      if(mode===1&&next!==1)command.recall=true
      mode=next
      look=null
      returning=false
      lensVersion++
      lastYaw=undefined
      armReadout.hidden=mode!==2
      bearing.hidden=true
      el('pilot').hidden=!mode
      el('gear').textContent=mode===2?'移臂':'遥控'
      pad.setAttribute('aria-label',mode===2?'探头机械臂，上下伸缩，左右横摆':'小车遥控摇杆，上下前进倒车，左右转向')
      el('dragHint').textContent=mode===1?'拖动环视':'摇杆移臂 · 拖动转头'
    },
    tick(seconds,paused){
      dt=Math.min(.075,seconds)
      if(mode===2){
        const info='臂长 '+Math.round(pan.userData.length*100)+' cm'
        if(armReadout.textContent!==info)armReadout.textContent=info
      }
      if(mode===2&&look&&(forward||turn)){
        // Swing right with D. Counter-rotate the head to keep the horizon
        // and sight direction steady while the boom moves sideways.
        const next=clamp(look.swing-turn*dt*.207,...limits.swing)
        look.yaw=clamp(look.yaw+look.swing-next,-limits.pan,limits.pan)
        look.swing=next
        look.reach=clamp(look.reach+forward*dt*.226,...limits.reach)
        timer=4
      }else if(mode&&look&&!drag&&(!paused||timer===0)){
        timer=Math.max(0,timer-dt)
        if(timer===0){
          if(mode===2)look=null
          else returning=true
        }
      }
      const steering=mode===1&&!!state.control
      reset.hidden=!(steering||look)
      const label=steering?'回到轨迹':mode===2?'自动巡视':'恢复跟随'
      if(reset.textContent!==label)reset.textContent=label
      reset.disabled=steering?state.control!=='manual':returning
    },
    // Keep a world-space heading while observing. Recover along the short
    // arc towards the current automatic aim, even across +/- pi.
    orient(autoYaw,autoPitch,carYaw){
      if(!returning)settling=0
      if(returning&&lastYaw!==undefined){
        // Match the moving base as we settle. Otherwise a continuously
        // turning vehicle always stays a few degrees ahead of the lens.
        settling+=dt
        const warm=Math.min(1,settling/.86)
        const carry=warm*warm*(3-2*warm)
        yaw+=wrap(autoYaw-lastYaw)*carry
        down+=(autoPitch-lastPitch)*carry
      }
      lastYaw=autoYaw
      lastPitch=autoPitch
      if(!look){
        yaw=autoYaw;down=autoPitch
      }else{
        const x=wrap((returning?autoYaw:look.yaw)-yaw)
        const y=(returning?autoPitch:look.down)-down
        const r=Math.hypot(x,y)
        const rate=returning?Math.min(.625,settling*1.4):1.96
        const amount=Math.min(1-Math.exp(-dt*(returning?2.85:17)),dt*rate/Math.max(r,.00001))
        yaw+=x*amount
        down+=y*amount
        if(returning&&r<.0015){look=null;returning=false}
      }
      bearing.hidden=!state.control
      if(state.control)bearing.style.transform='rotate('+(yaw-carYaw)+'rad)'
      return {yaw,down,manual:!!look&&!returning}
    }
  }
}
