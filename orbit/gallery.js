import * as T from './vendor/three.module.min.js'
import {room,batch,touchGeometry} from './hardware.js'
import {lightStation,lens} from './optics.js'
import {rideInput} from './ride-input.js'
import {rideCamera} from './ride.js'
import {ease} from './actuators.js'
import {build} from './station.js'
import {atlas,cityUV} from './atlas.js'
import {exhibits,roverPose} from './exhibits.js'
import {displays,photos,metrics} from './displays.js'
import {navigator3d} from './walk.js'
import {flight} from './aisle.js'
import {musicPlayer} from './music.js'
import {partnerPreview} from './partner.js'
import {shots,starts,chapter,duration,entrance,viewAt} from './showcase.js'

const $=s=>document.querySelector(s)
const profile={...MiePreview.defaults,...MieProfile}
const due=MiePreview.midnight(profile.date)
const state=()=>MiePreview.getCountdown(due,Date.now())
const bpm=MiePreview.resolveBpm(profile,state().gestation)
const brand=profile.name+'的成长舱'
document.title=brand+' · 轨道展厅'
$('#brand').textContent=brand
const view=$('#view')
const rover=6
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)')
let reduced=motionPreference.matches
motionPreference.addEventListener('change',event=>{reduced=event.matches})
const compact=matchMedia('(max-aspect-ratio:6/5),(max-width:760px)')
let dayLabel
function update() {
  if(document.hidden)return
  const s=state()
  $('#countdown').innerHTML=s.finished?profile.date:s.groups.map((v,i)=>v+'<b>'+'天时分秒'[i]+'</b>').join('')
  const label=s.gestation.age+'-'+s.finished
  if(dayLabel===label)return
  dayLabel=label
  $('.age').hidden=s.finished
  $('.status').style.justifyContent=s.finished?'flex-end':''
  $('#weeks').innerHTML=s.gestation.age.replace(/周|天/g,x=>'<b>'+x+'</b>')
  $('#percent').style.width=s.gestation.progress+'%'
  $('#until').textContent=s.finished?profile.name+'的数字生命已诞生':'距离'+profile.name+'的数字生命诞生还有'
}
document.addEventListener('visibilitychange',update)
update()
setInterval(update,1000)
const vec=(...p)=>new T.Vector3(...p)
const load=name=>{
  const loader=new T.TextureLoader()
  return loader.loadAsync('./'+name+'.webp').catch(()=>loader.loadAsync('./'+name+'.png'))
}
// Let the browser paint a phase before the next synchronous WebGL job.
const painted=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
export async function start(report){
  // A previously cached entry page may predate the pilot controls.
  if(!$('#joystick')||!$('#driver')||!$('#armReadout')||!$('header #cruise')){
    const url=new URL(location.href)
    if(!url.searchParams.has('refresh')){
      url.searchParams.set('refresh',Date.now())
      location.replace(url)
      return
    }
    throw new Error('展厅页面与控制脚本版本不一致，请按 Ctrl + F5 重新加载')
  }
  musicPlayer(MiePreview.volumeLevel(profile.musicVolume))
  report(2,'连接舱内系统')
  await painted()
  const renderer=new T.WebGLRenderer({canvas:view,antialias:false,powerPreference:'high-performance'})
  const expose=lens(renderer)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42.8,1,.051,80)
  scene.background=new T.Color(0x030916)
  const assets=[load('earth'),load('memories'),atlas()]
  let received=0
  report(3,'载入舷窗、相册与地形 · 0/3')
  const [earth,images,terrain]=await Promise.all(assets.map(task=>task.then(asset=>{
    report(3,'载入舷窗、相册与地形 · '+(++received)+'/3')
    return asset
  })))
  report(4,'组装培养舱与舱内设备')
  await painted()
  earth.colorSpace=terrain.colorSpace=T.SRGBColorSpace
  earth.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  const clock={value:0,sky:{value:0}}
  const lighting=room(scene,clock,renderer)
  const panels=displays(images.image,$('video'))
  const {hall,devices,exhibits:subjects,animate,milk,patrolState}=build(scene,clock,profile,bpm,panels,earth,terrain,lighting)
  report(5,'校准机械臂与巡航路径')
  await painted()
  batch(hall)
  devices.forEach(batch)
  animate(0,view.height,0,-1,0,true,0)
  report(6,'计算玻璃反射与舱内光影')
  await painted()
  let releaseLighting=lightStation(renderer,scene,devices[0],devices[4])
  report(7,'绘制首帧画面')
  await painted()
  const orrery=10
  let current=location.hash==='#future'?orrery:-1,yaw=0,turn=0,pitch=0,photo=0,metric=0,city=0,dolly=1
  // No cabin companion in this build. The preview loads its own model on demand.
  const partner=partnerPreview(null,subjects[orrery][0].getObjectByName('companion-planet'),expose,motionPreference,cancelTouch)
  let ride=0,paused=false,optIn=false,cut=null
  const cruiseButton=$('#cruise'),walkHint=$('#walking span')
  const idleIcon=cruiseButton.querySelector('path').getAttribute('d'),idleHint=walkHint.textContent
  const walker=navigator3d(milk,active=>{
    cruiseButton.setAttribute('aria-pressed',active)
    cruiseButton.lastChild.textContent=active?'停止巡航':'自动巡航'
    cruiseButton.querySelector('path').setAttribute('d',active?'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M10 9v6m4-6v6':idleIcon)
    walkHint.textContent=active?'拖动环视或按移动键即可接管':idleHint
  })
  // Some mobile browsers omit the synthetic click immediately after a
  // canvas swipe. Accept a deliberate touch release once, even then.
  let cruiseTap=null,lastTouch=-Infinity
  cruiseButton.onpointerdown=e=>{
    if(e.isPrimary&&e.pointerType==='touch'){
      cruiseTap={id:e.pointerId,x:e.clientX,y:e.clientY}
      cruiseButton.setPointerCapture(e.pointerId)
    }
  }
  cruiseButton.onpointercancel=()=>{cruiseTap=null}
  cruiseButton.onpointerup=e=>{
    if(cruiseTap?.id!==e.pointerId)return
    const travel=Math.hypot(e.clientX-cruiseTap.x,e.clientY-cruiseTap.y)
    cruiseTap=null
    lastTouch=e.timeStamp
    if(travel<12&&walking&&!cut)walker.toggleCruise()
  }
  cruiseButton.onclick=e=>{
    if(e.detail&&e.timeStamp-lastTouch<700)return
    if(walking&&!cut)walker.toggleCruise()
  }
  let walking=false,resumeWalk=false,showing=false,showTime=0,frozen=false,part=null
  const chapters=$('#chapters')
  shots.forEach(([label],i)=>chapters.add(new Option(String(i+1).padStart(2,'0')+'  '+label,i)))
  const inputRide=rideInput(view,devices[2],patrolState,()=>progress===1&&(!cut||cut.lens),()=>{if(paused)pause()})
  const onboard=rideCamera(devices,patrolState,$('#subject'),inputRide)
  const shutter=$('#shutter')
  let desiredDolly=1
  function caption(index){
    const panel=$('#focus')
    panel.hidden=index<0
    if(panel.hidden)return
    const item=exhibits[index]
    $('#kind').textContent=item.code
    $('#caption h1').textContent=item.name
    $('#caption p').textContent=ride===1?'慢慢走，沿途都是你的故事。':item.description
  }
  function homeState(){
    $('#planet').hidden=true
    const closeUp=current>=0||!!ride
    caption(ride===2?2:ride?rover:current)
    $('#tour span').textContent=showing?'结束导览':'自动导览'
    $('#tour path').setAttribute('d',showing?'M6 6H18V18H6Z':'M6 4L20 12 6 20Z')
    $('#tour').classList.toggle('active',showing)
    $('#walking').hidden=!walking
    $('#walk').hidden=closeUp
    $('#tour').hidden=closeUp||walking
    cruiseButton.hidden=!walking
    $('#walk').setAttribute('aria-pressed',walking)
    $('#walk span').textContent=walking?'回到入口':'自由漫游'
    $('#walk').title=walking?'回到入口':'进入自由漫游'
    $('#back').hidden=!closeUp
    $('#back').lastChild.textContent=resumeWalk?(walker.cruising?'返回巡航':'返回漫游'):'返回全景'
    $('#overview').hidden=closeUp||walking||showing
    $('#chase').setAttribute('aria-pressed',ride===1&&!inputRide.firstPerson)
    $('#driver').setAttribute('aria-pressed',ride===1&&inputRide.firstPerson)
    $('#monitor').setAttribute('aria-pressed',ride===2)
    $('#hold').textContent=paused?'继续':'暂停'
  }
  const firstJar=subjects.length+1,firstDoor=firstJar+milk.jars.length
  const warmerIndex=firstDoor+milk.doors.length
  const hitGroups=[...subjects,[milk.slide],...milk.jars.map(o=>[o]),...milk.doors.map(o=>[o]),[milk.heater]]
  const targets=hitGroups.map(roots=>{
    const list=[]
    for(const root of roots)root.traverse(o=>{
      if(o.isMesh&&!o.userData.ignoreHit)list.push(o)
    })
    return list
  })
  homeState()
  let origin,parkedView
  const previous={pos:vec(),aim:vec(),offset:0,zoom:1}
  const aim=vec()
  let offset=0,elapsed=0,last,progress=1,trip=null
  const phase=()=>innerWidth/innerHeight
  let pendingSize=false,quality=1,slowTime=0,quietTime=0
  function resize(){
    pendingSize=false
    const budget=touchGeometry?1350000:2740000
    const dpr=Math.min(Math.max(devicePixelRatio,1.29),2,Math.sqrt(budget/(innerWidth*innerHeight)))
    const ratio=Math.min(dpr,Math.max(1.5,dpr*quality))
    // One backing store change, even if both DPR and orientation changed.
    if(view.width!==Math.floor(innerWidth*ratio)||view.height!==Math.floor(innerHeight*ratio)||renderer.getPixelRatio()!==ratio){
      renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio)
    }
    camera.aspect=phase()
    parkedView=null
    camera.updateProjectionMatrix()
  }
  function adapt(dt,moving){
    // Ignore isolated stalls. Hold a single lighter setting for the rest
    // of a slow traverse, then restore fine detail at the next long stop.
    if(!touchGeometry||dt<=0||dt>.25)return
    if(moving){
      quietTime=0
      slowTime=Math.max(0,slowTime+(dt>.04?dt:-2*dt))
      if(quality===1&&slowTime>1.35){
        quality=.875
        pendingSize=true
      }
    }else{
      slowTime=0
      quietTime+=dt
      if(quality<1&&quietTime>1.25){
        quality=1
        pendingSize=true
      }
    }
  }
  resize()
  addEventListener('resize',()=>{
    pendingSize=true
    slowTime=0
    cancelTouch()
  })
  function cameraPose(){
    const a=phase(),short=innerHeight<=520&&a>1
    if(current<0)return entrance(a,compact.matches)
    if(current===rover){
      // Keep the chosen eye position while the wheels finish braking.
      parkedView??=roverPose(devices[rover],a,short)
      parkedView.aim.copy(devices[rover].position).setY(.13)
      return parkedView
    }
    if(current!==0)return exhibits[current].pose(a,short)
    const dest=vec(0,1.18,0),distance=(2.39+.11*(1-T.MathUtils.smoothstep(a,.6,1)))*dolly
    const elevation=.104+pitch
    const eye=vec(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation)).multiplyScalar(distance).add(dest)
    const limit=Math.min(3.41,1.91+1.95*Math.max(0,Math.cos(yaw)))
    if(Math.abs(eye.x)>limit)eye.sub(dest).multiplyScalar(limit/Math.abs(eye.x)).add(dest)
    eye.y=T.MathUtils.clamp(eye.y,.46,2.68)
    return {pos:eye,aim:dest,offset:short?.034:.048,zoom:T.MathUtils.clamp(a*1.024,.39,short?.95:1.03)}
  }
  function captureCamera(){
    previous.pos.copy(camera.position)
    previous.aim.copy(aim)
    previous.offset=offset
    previous.zoom=camera.zoom
    progress=reduced?1:0
    trip=null
  }
  // Only sensor changes require the shutter. The tour uses the open aisle.
  function changeView(next,after,first=false){
    const lens=next===1&&ride===1
    if(next===ride&&!cut&&!after&&(!lens||first===inputRide.firstPerson))return
    if(lens&&!cut&&!paused&&!reduced&&!inputRide.inspecting&&patrolState.control==='manual'){
      inputRide.setLens(first,true)
      homeState()
      return
    }
    const apply=()=>{
      if(next&&walking){resumeWalk=true;walking=false;walker.clear()}
      if(next===1)inputRide.setLens(first)
      if(lens){homeState();return}
      if(!ride||!next){
        paused=!!next&&reduced
        optIn=false
      }
      inputRide.setMode(next)
      ride=next
      if(!next&&resumeWalk&&current<0){walking=true;resumeWalk=false}
      origin=null
      view.style.cursor='grab'
      homeState()
      after?.()
      progress=1
    }
    if(!reduced&&!cut&&!after&&((!ride&&next===1&&!first)||(ride===1&&!next&&!inputRide.firstPerson))){
      apply()
      captureCamera()
    }else if(reduced){
      cut=null
      shutter.hidden=true
      apply()
    }else{
      cut={t:0,apply,lens,opacity:shutter.hidden?0:Number(shutter.style.opacity)}
      shutter.hidden=false
      shutter.style.opacity=cut.opacity
    }
  }
  function transition(dt){
    if(!cut)return
    cut.t+=Math.min(dt,.075)*(cut.lens?1.5:1)
    if(cut.apply&&cut.t>=.29){
      const apply=cut.apply
      cut.apply=null
      apply()
      cut.t=.29
    }
    shutter.style.opacity=cut.t<.29?cut.opacity+(1-cut.opacity)*ease(cut.t,0,.29):1-ease(cut.t,.29,.72)
    if(cut.t>=.72){cut=null;shutter.hidden=true}
  }
  function pause(){
    paused=!paused
    if(paused)inputRide.interrupt()
    if(!paused&&reduced)optIn=true
    homeState()
  }
  motionPreference.addEventListener('change',()=>{
    optIn=false
    walker.stopCruise()
    if(ride){paused=reduced;homeState()}
  })
  $('#board').onclick=$('#chase').onclick=()=>changeView(1)
  $('#driver').onclick=()=>changeView(1,null,true)
  $('#monitor').onclick=()=>changeView(2)
  $('#hold').onclick=pause
  $('#exitRide').onclick=()=>changeView(0)
  function select(i){
    if(showing)leaveExhibit()
    if(ride||cut?.apply){
      changeView(0,i<0?null:()=>select(i))
      return
    }
    if(walking){
      resumeWalk=i>=0
      // Pause the pilot at this point on the route until the return flight ends.
      if(!resumeWalk||!walker.cruising)walker.clear()
      walking=false
    }else if(i<0&&resumeWalk){
      walk()
      return
    }
    if(i===current&&i>=0)return
    captureCamera()
    yaw=pitch=0
    dolly=desiredDolly=1
    view.style.cursor=i>0?'pointer':'grab'
    current=i
    parkedView=null
    homeState()
  }
  $('#back').onclick=()=>select(-1)
  function leaveExhibit(keepRoute=false){
    showing=walking=resumeWalk=frozen=false
    if(!keepRoute)walker.clear()
    part=null
    homeState()
  }
  function walk(){
    if(walking||ride||cut)return
    const resume=resumeWalk
    const here=(showing||current>=0)&&camera.position.z<3.05
    if(showing||current>=0){
      leaveExhibit(resume)
      current=-1
    }
    captureCamera()
    walking=true
    view.style.cursor='grab'
    if(!resume){
      if(here)walker.adopt(camera)
      else walker.reset()
    }
    homeState()
  }
  $('#walk').onclick=()=>walking?select(-1):walk()
  function seek(t){
    showTime=t
    const next=chapter(t)
    if(next.i!==part?.i)chapters.value=String(next.i)
    part=next
    $('#timeline').style.width=(100*t/duration)+'%'
  }
  function beginShow(){
    leaveExhibit()
    current=-1
    origin=null
    $('#freeze').textContent='暂停'
    showing=true
    seek(0)
    homeState()
  }
  $('#tour').onclick=()=>{
    if(showing)select(-1)
    else if(!cut)beginShow()
  }
  function jump(i){
    if(frozen){frozen=false;$('#freeze').textContent='暂停'}
    seek(starts[(i+shots.length)%shots.length])
  }
  $('#earlier').onclick=()=>jump(part.i-1)
  $('#later').onclick=()=>jump(part.i+1)
  chapters.onchange=()=>jump(+chapters.value)
  $('#freeze').onclick=()=>{
    frozen=!frozen
    $('#freeze').textContent=frozen?'继续':'暂停'
  }
  const full=$('#full')
  full.hidden=!document.fullscreenEnabled
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{
      full.hidden=!document.fullscreenEnabled
    }
  }
  document.onfullscreenchange=()=>{
    full.title=document.fullscreenElement?'退出全屏':'全屏'
    full.setAttribute('aria-label',full.title)
  }
  addEventListener('keydown',e=>{
    if(partner.opened){partner.key(e);return}
    if(['INPUT','SELECT'].includes(e.target.tagName)&&e.key!=='Escape')return
    if(e.key==='Escape'){
      if(walking&&walker.cruising)walker.stopCruise(true)
      else select(-1)
      return
    }
    if(showing){
      if(e.key==='ArrowRight')jump(part.i+1)
      if(e.key==='ArrowLeft')jump(part.i-1)
      if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();$('#freeze').click()}
      return
    }
    if(!ride&&current<0&&!cut&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^Key[WASDQE]$/.test(e.code)){
      walk();walker.press(e.code);return
    }
    if(ride){
      if(e.code==='KeyV'&&ride===1&&!cut&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)
        changeView(1,null,!inputRide.firstPerson)
      if(e.key==='ArrowLeft')changeView(1)
      if(e.key==='ArrowRight')changeView(2)
      if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)pause()}
      if(!/^[1-6]$/.test(e.key))return
    }
    if(e.key==='ArrowRight') select((current+1)%exhibits.length)
    if(e.key==='ArrowLeft') select(current<0?exhibits.length-1:(current+exhibits.length-1)%exhibits.length)
    if(/^[1-6]$/.test(e.key))select(+e.key-1)
  })
  const ray=new T.Raycaster()
  function aimRay(e) {
    ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
  }
  // The hover cursor only needs a broad phase. Clicks use the actual meshes.
  const boxes=hitGroups.map(()=>new T.Box3())
  function hit(e,hover=false){
    aimRay(e)
    if(hover){
      return hitGroups.findIndex((roots,i)=>{
        const box=boxes[i].makeEmpty()
        for(const root of roots)box.expandByObject(root)
        return ray.ray.intersectsBox(box)
      })
    }
    let best=Infinity,idx=-1
    targets.forEach((list,i)=>{
      const result=ray.intersectObjects(list,false).find(({object})=>{
        for(let o=object;o;o=o.parent)if(!o.visible)return false
        return true
      })
      // A portrait close-up fills almost the entire screen. The supply
      // lines and console can open it, but only the vessel keeps it open.
      if(current===0&&i===0&&result){
        const {x,y,z}=result.point
        if(y<.63||y>1.88||Math.hypot(x,z)>.86)return
      }
      // A bottle visible through the sliding glass takes click priority.
      if(i>=firstDoor&&idx>=firstJar&&idx<firstDoor)return
      if(result&&result.distance<best){best=result.distance;idx=i}
    })
    return idx
  }
  const touches=new Map()
  let pinch,ignoreTapUntil=0
  function cancelTouch(){
    origin=pinch=cruiseTap=null
    touches.clear()
    walker.cancelInput()
  }
  window.addEventListener('blur',cancelTouch)
  document.addEventListener('visibilitychange',cancelTouch)
  view.oncontextmenu=e=>e.preventDefault()
  function spread(){
    const [a,b]=touches.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  view.onpointerdown=e=>{
    if(cut||showing)return
    const touch=e.pointerType==='touch'
    if(touch){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
      if(touches.size>1){
        if(touches.size>2)pinch=null
        walker.endLook()
        origin=null
        view.setPointerCapture(e.pointerId)
        if(ride||current>0||touches.size!==2)return
        if(current<0){walk();walker.stopCruise()}
        pinch={start:spread(),distance:walking?walker.target:desiredDolly}
        return
      }
    }
    // The first finger may already be holding the movement pad.
    if((!e.isPrimary&&!(walking&&touch))||e.button!==0)return
    view.setPointerCapture(e.pointerId)
    aimRay(e)
    const spin=current===0&&!e.shiftKey&&ray.ray.distanceToPoint(vec(0,1.18,0))<.228
    origin={x:e.clientX,y:e.clientY,yaw,turn,pitch,spin,moved:false,id:e.pointerId,
      touch,time:e.timeStamp,tappable:!touch||(e.timeStamp>=ignoreTapUntil&&!(walking&&walker.moving))}
  }
  view.onpointermove=e=>{
    if(cut||showing)return
    if(ride){if(origin?.id===e.pointerId)dragTo(e);return}
    if(touches.has(e.pointerId)){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
      if(pinch&&touches.size===2){
        if(walking)walker.zoom(pinch.distance*spread()/pinch.start)
        else desiredDolly=T.MathUtils.clamp(pinch.distance*pinch.start/spread(),.62,1.36)
        return
      }
    }
    if(!origin||origin.id!==e.pointerId){
      if(!origin&&current<0&&e.pointerType==='mouse')view.style.cursor=hit(e,true)>=0?'pointer':'grab'
      return
    }
    // Coalesced samples retain short swipes that return near the start.
    if(origin.touch)for(const sample of e.getCoalescedEvents?.()??[])dragTo(sample)
    dragTo(e)
  }
  function dragTo(e){
    const dx=e.clientX-origin.x,dy=e.clientY-origin.y
    if(!origin.moved&&Math.hypot(dx,dy)<(origin.touch?4:6))return
    if(!dx&&!dy)return
    origin.moved=true
    if(ride)return
    const clamp=T.MathUtils.clamp
    if(current===0){
      if(origin.spin)turn=origin.turn+dx*5/innerWidth
      else{
        yaw=clamp(origin.yaw+dx*3.45/innerWidth,-1.36,1.36)
        pitch=clamp(origin.pitch+dy*1.48/innerHeight,-.19,.49)
      }
    }
    if(current===-1){
      walk()
      walker.look(dx,dy,origin.touch)
      origin.x=e.clientX;origin.y=e.clientY
    }
  }
  view.onpointerup=e=>{
    if(!origin||origin.id!==e.pointerId||cut||showing)return
    // A busy browser may deliver pointerup without a final pointermove.
    dragTo(e)
    walker.endLook()
    if(origin.touch&&origin.moved)ignoreTapUntil=e.timeStamp+170
    const tap=origin.tappable&&!origin.moved&&e.isPrimary&&(!origin.touch||
      (e.timeStamp-origin.time<=300&&!(walking&&walker.moving)))
    origin=null
    if(!tap)return
    const i=hit(e)
    if(current<0&&!ride){
      if(i===subjects.length||i>=firstJar)milk.start(i>=firstJar&&i<firstDoor?i-firstJar:-1,i===warmerIndex)
      else if(i>=0)select(i)
      return
    }
    // A short background tap returns to the saved viewpoint. Preserve a
    // drag, pinch or direct tap on the currently observed device.
    if(i!==(ride===2?2:ride?rover:current)){select(-1);return}
    if(i===rover&&!ride){
      current=-1
      changeView(1)
      return
    }
    if(i===1||i===4||i===5){
      const obj=ray.intersectObjects(targets[i],false).find(r=>r.object.name==='display')
      if(!obj?.uv)return
      if(i===1){
        photo=obj.uv.x>.81?Math.min(photos.length-1,Math.floor((1-obj.uv.y)*photos.length)):(photo+1)%photos.length
        panels.picture(photo)
      }else if(i===4)panels.graph(metric=(metric+1)%metrics.length)
      else{
        const d=cityUV.map(([x,y])=>Math.hypot((obj.uv.x-x)*1.78,1-obj.uv.y-y))
        city=d.indexOf(Math.min(...d))
      }
    }
  }
  cruiseButton.onwheel=view.onwheel=e=>{
    if(ride||cut||showing)return
    if(current<0){
      e.preventDefault()
      walk()
      walker.zoom(walker.target*Math.exp(-e.deltaY*(e.deltaMode?.049:.001)))
      return
    }
    if(current!==0)return
    e.preventDefault()
    desiredDolly=T.MathUtils.clamp(desiredDolly*Math.exp(e.deltaY*(e.deltaMode?.018:.0008)),.62,1.36)
  }
  view.onlostpointercapture=view.onpointercancel=e=>{
    if(pinch)ignoreTapUntil=e.timeStamp+200
    touches.delete(e.pointerId)
    if(touches.size<2)pinch=null
    if(origin?.id===e.pointerId){walker.endLook();origin=null}
  }
  if(renderer.getContext().isContextLost())throw Error('WebGL 初始化中断')
  let lost=false
  view.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    lost=true
    // Drop the old framebuffer handles while their own context is lost.
    // Deleting them after restore is invalid on ANGLE and mobile GPUs.
    releaseLighting()
    expose.releaseTargets()
    scene.children.find(o=>o.isReflector).getRenderTarget().dispose()
    cancelTouch()
    last=undefined
    const loading=$('#loading')
    loading.hidden=false
    loading.classList.remove('ready')
    loading.querySelector('h2').textContent='正在恢复培养舱'
    $('#retry').hidden=false
    report(5,'等待图形资源恢复')
  })
  view.addEventListener('webglcontextrestored',()=>{
    // Three restores programs and buffers, but render targets such as
    // the reflection probe and depth atlas need to be populated again.
    report(6,'恢复玻璃反射与舱内光影')
    releaseLighting=lightStation(renderer,scene,devices[0],devices[4])
    pendingSize=true
    lost=false
    last=undefined
    report(8,'已回到原来的视角')
    $('#loading').classList.add('ready')
    $('#loading').hidden=true
    $('#retry').hidden=true
  })
  function render(ms){
    requestAnimationFrame(render)
    if(lost||document.hidden||!innerWidth||!innerHeight){last=undefined;return}
    const moving=partner.opened||ride&&!paused||showing&&!frozen||cut||progress<1||origin||pinch||
      walking&&(walker.moving||walker.navigating)||Math.abs(dolly-desiredDolly)>.001
    const delta=last===undefined?0:Math.max(0,ms-last)
    if(last!==undefined&&!pendingSize){
      if(!moving&&(touchGeometry||(!walking&&current!==0&&current!==3))&&delta<(reduced?125:1000/36))return
      if(touchGeometry&&delta<15)return
    }
    const dt=delta/1000
    if(!pendingSize&&!partner.opened)adapt(dt,moving)
    if(pendingSize)resize()
    if(partner.opened){
      last=ms
      partner.draw(dt)
      return
    }
    // Don't fast-forward the camera or machinery after a long render stall.
    transition(dt)
    const still=reduced&&!showing&&!(ride&&optIn)&&!(walking&&walker.cruising)
    elapsed=still?0:elapsed+(paused||frozen?0:Math.min(dt,ride?.075:.18))
    last=ms
    if(showing&&!frozen&&!cut&&progress===1){
      // Allow extra time to cross the narrower horizontal field of a phone.
      const pace=(.76+.24*T.MathUtils.smoothstep(phase(),.5,1.25))*(reduced?.75:1)
      seek((showTime+Math.min(dt,.08)*pace)%duration)
    }
    clock.value=still?0:elapsed
    dolly=T.MathUtils.lerp(dolly,desiredDolly,reduced?1:1-Math.exp(-dt*11))
    inputRide.tick(dt,paused)
    const boarding=ride===1&&progress<1&&!reduced
    let shot=showing?viewAt(part,phase(),compact.matches):
      boarding?rideShot(0):walking?walker.tick(dt,phase(),!reduced,progress<1):cameraPose()
    let mix=1
    if(progress<1&&!reduced){
      trip??=flight(previous,shot)
      progress=Math.min(1,progress+Math.min(dt,.075)/trip.duration)
      mix=trip.apply(progress,shot,camera.position,aim)
    }else progress=1
    const inside=(progress<1?camera.position:shot.pos).z<2.86
    const subject=walking?walker.subject:showing&&showTime>=14.5&&showTime<21?'cot':null
    animate(clock.value,view.height,turn,current,0,still,city,ride,inputRide,inside,boarding,subject)
    if(ride&&!boarding)shot=rideShot(paused?0:Math.min(dt,.075))
    if(progress===1){
      trip=null
      camera.position.copy(shot.pos)
      aim.copy(shot.aim)
    }
    offset=T.MathUtils.lerp(previous.offset,shot.offset,mix)
    camera.zoom=T.MathUtils.lerp(previous.zoom,shot.zoom,mix)
    camera.near=ride===1?.022:walking||showing?.025:.051
    camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*offset,innerWidth,innerHeight)
    camera.lookAt(aim)
    camera.updateMatrixWorld()
    if(current===orrery)partner.locate(camera,progress===1&&!cut)
    expose(scene,camera)
  }
  function rideShot(dt){
    const shot=onboard(ride,phase(),dt)
    shot.zoom=Math.max(.71,shot.zoom*1.105,phase()*.454)
    return shot
  }
  render(performance.now())
  await painted()
  document.addEventListener('visibilitychange',()=>{
    last=undefined
  })
  return !lost
}
