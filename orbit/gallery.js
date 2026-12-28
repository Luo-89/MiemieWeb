import * as T from './vendor/three.module.min.js'
import {room,batch} from './hardware.js'
import {lightStation,lens} from './optics.js'
import {rideInput} from './ride-input.js'
import {rideCamera} from './ride.js'
import {ease} from './actuators.js'
import {build} from './station.js'
import {atlas,places,cityUV} from './atlas.js'
import {displays,photos,metrics} from './displays.js'
import {navigator3d} from './walk.js'
import {flight} from './aisle.js'
import {musicPlayer} from './music.js'
import {shots,starts,chapter,duration,viewAt} from './showcase.js'

const $=s=>document.querySelector(s)
const profile={...MiePreview.defaults,...MieProfile}
const due=MiePreview.midnight(profile.date)
const state=()=>MiePreview.getCountdown(due,Date.now())
const bpm=MiePreview.resolveBpm(profile,state().gestation)
const brand=profile.name+'的成长舱'
document.title=brand+' · 轨道展厅'
$('#brand').textContent=brand
// Scene-space focus, viewing distance, minimum width.
const stages=[
  ['生命培养舱','培养舱',[0,1.18,0],2.39,1.36],
  ['时光相册','相册',[-2.43,1.545,-1.13],1.59,1.56],
  ['影像放映台','短片',[1.479,1.50,.174],1.77,1.72],
  ['睡眠摇篮','摇篮',[2.353,1.38,-.754],2.42,2.16],
  ['成长曲线','曲线',[0,1.4,1.128],1.74,1.69],
  ['成长地图','地图',[1.91,1.613,-2.49],2.11,2.05]
]
const cities=places.map(place=>[place[0],place[4]])
const moments=[
  ['初见','第一次在屏幕上，认出了你小小的轮廓。'],
  ['心跳','第一次听见你的心跳，像一列开向春天的小火车。'],
  ['胎动','把手放在肚子上，等到了你轻轻的一下回应。'],
  ['相见','小床和小羊都准备好了，等你来到我们身边。']
]
const video=$('video'), input=$('input'), view=$('#view')
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)')
let reduced=motionPreference.matches
motionPreference.addEventListener('change',event=>{reduced=event.matches})
const compact=matchMedia('(max-aspect-ratio:6/5),(max-width:760px)')
function update() {
  const s=state()
  $('.age').hidden=s.finished
  $('.status').style.justifyContent=s.finished?'flex-end':''
  $('#weeks').innerHTML=s.gestation.age.replace(/周|天/g,x=>'<b>'+x+'</b>')
  $('#percent').style.width=s.gestation.progress+'%'
  $('#until').textContent=s.finished?profile.name+'的数字生命已诞生':'距离'+profile.name+'的数字生命诞生还有'
  $('#countdown').innerHTML=s.finished?profile.date:s.groups.map((v,i)=>v+'<b>'+'天时分秒'[i]+'</b>').join('')
}
update()
setInterval(update,1000)
const button=(parent,label,fn)=>{
  const b=document.createElement('button')
  b.textContent=label;b.onclick=fn;parent.append(b)
  return b
}
const vec=(...p)=>new T.Vector3(...p)
const load=src=>new T.TextureLoader().loadAsync(src)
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
  const assets=[load('./earth.png'),load('./memories.png'),atlas()]
  let received=0
  report(3,'载入舷窗、相册与地形 · 0/3')
  const [earth,images,terrain]=await Promise.all(assets.map(task=>task.then(asset=>{
    report(3,'载入舷窗、相册与地形 · '+(++received)+'/3')
    return asset
  })))
  report(4,'组装培养舱与舱内设备')
  await painted()
  earth.colorSpace=terrain.colorSpace=T.SRGBColorSpace
  const clock={value:0,sky:{value:0}}
  const lighting=room(scene,clock,renderer)
  const panels=displays(images.image,video)
  const {hall,devices,animate,milk,arms,patrolState}=build(scene,clock,profile,bpm,panels,earth,terrain,lighting)
  report(5,'校准机械臂与巡航路径')
  await painted()
  batch(hall)
  devices.forEach(batch)
  animate(0,view.height,0,-1,0,true,0)
  report(6,'计算玻璃反射与舱内光影')
  await painted()
  lightStation(renderer,scene,devices[0],devices[4])
  report(7,'绘制首帧画面')
  await painted()
  let current=-1,yaw=0,turn=0,pitch=0,photo=0,metric=0,moment=0,city=0,dolly=1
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
  let walking=false,resumeWalk=false,showing=false,showTime=0,frozen=false,part=null,auto=false
  const chapters=$('#chapters')
  shots.forEach(([label],i)=>chapters.add(new Option(String(i+1).padStart(2,'0')+'  '+label,i)))
  const inputRide=rideInput(view,devices[2],patrolState,()=>progress===1&&(!cut||cut.lens),()=>{if(paused)pause()})
  const onboard=rideCamera(devices,patrolState,$('#subject'),inputRide)
  const shutter=$('#shutter')
  const inspect=$('#inspect')
  let detail=0,desiredDolly=1
  // All three inspection cameras orbit the same vertical axis.
  const views=[
    {name:'舱体',height:1.18,distance:2.39,width:2.4,elevation:.104},
    {name:'管线',height:2.186,distance:2.17,width:2.04,elevation:-.074},
    {name:'操作台',height:.304,distance:3.42,width:3.86,elevation:.279}
  ]
  function framePart(index){
    detail=index
    yaw=pitch=0
    dolly=desiredDolly=1
    for(const [i,b] of [...inspect.children].entries()){
      b.classList.toggle('active',i===index)
      b.setAttribute('aria-pressed',i===index)
    }
  }
  views.forEach(({name},i)=>button(inspect,name,()=>{
    tour(false)
    captureCamera()
    framePart(i)
    describe()
  }))
  function homeState(){
    // Keep the unfinished panels mounted for direct in-scene interactions.
    // Only the header and the movement pad are exposed in this presentation.
    const closeUp=current>=0||!!ride
    if(!showing&&!auto)$('#tour span').textContent='自动导览'
    $('#walking').hidden=!walking
    $('#walk').hidden=closeUp
    $('#tour').hidden=closeUp||walking
    cruiseButton.hidden=!walking
    $('#walk').setAttribute('aria-pressed',walking)
    $('#walk span').textContent=walking?'回到入口':'自由漫游'
    $('#walk').title=walking?'回到入口':'进入自由漫游'
    $('#back').hidden=!closeUp
    $('#back').lastChild.textContent=resumeWalk?'返回漫游':'返回全景'
    inspect.hidden=current!==0
    $('#overview').hidden=closeUp||walking||showing
    $('#chase').setAttribute('aria-pressed',ride===1&&!inputRide.firstPerson)
    $('#driver').setAttribute('aria-pressed',ride===1&&inputRide.firstPerson)
    $('#monitor').setAttribute('aria-pressed',ride===2)
    $('#hold').textContent=paused?'继续':'暂停'
  }
  const stations=stages.map(([,short,point,distance,width],i)=>{
    button($('#mobile'),short,()=>select(i))
    const angle=i===3?.194:devices[i].rotation.y
    return {point:vec(...point),distance,width,angle}
  })
  const firstJar=devices.length+2,firstDoor=firstJar+milk.jars.length
  const warmerIndex=firstDoor+milk.doors.length
  const hitGroups=[...devices,milk.slide,arms.dock,...milk.jars,...milk.doors,milk.heater]
  const targets=hitGroups.map(root=>{
    const list=[]
    root.traverse(o=>{if(o.isMesh)list.push(o)})
    return list
  })
  homeState()
  let visit=0,localFile,origin
  const previous={pos:vec(),aim:vec(),offset:0,zoom:1}
  const aim=vec()
  let offset=0,elapsed=0,tourTime=0,last,progress=1,trip=null
  const phase=()=>innerWidth/innerHeight
  function resize(){
    // Limit the memory taken by the multisampled HDR targets on touch devices.
    const budget=matchMedia('(pointer:coarse)').matches?1350000:2740000
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.29),2,Math.sqrt(budget/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
    camera.aspect=phase()
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize',resize)
  function cameraPose(){
    const a=phase(), idle=reduced?0:Math.sin(elapsed*.28)
    if(current<0){
      const distance=compact.matches?6.84:Math.max(5.91,Math.min(6.54,10.49/a))
      return {pos:vec(0,1.684,distance),aim:vec(0,1.087,0),offset:0,zoom:compact.matches?1.08:1.31}
    }
    const s=current===0?views[detail]:stations[current]
    const dest=current===0?vec(0,s.height,0):s.point.clone()
    // On narrow screens widen the lens instead of driving the camera through the central pod.
    const distance=(current===0?s.distance:Math.max(s.distance,s.width/Math.max(a,.82)))*dolly
    const zoom=Math.max(.71,Math.min(1.048,a*distance/(s.width*dolly)))
    const angle=current===0?yaw:s.angle+.008*idle
    const elevation=current===0?s.elevation+pitch:[0,.06,.035,.32,.06,.045][current]
    const eye=vec(Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),Math.cos(angle)*Math.cos(elevation)).multiplyScalar(distance).add(dest)
    if(current===0){
      // Stop short of the workstation, cradle and ceiling when circling up close.
      const limit=Math.min(3.41,1.91+1.95*Math.max(0,Math.cos(angle)))
      if(Math.abs(eye.x)>limit)eye.sub(dest).multiplyScalar(limit/Math.abs(eye.x)).add(dest)
      eye.y=T.MathUtils.clamp(eye.y,.46,2.68)
    }
    return {pos:eye,aim:dest,offset:0,zoom}
  }
  function tour(on){
    auto=on
    visit=tourTime
    $('#tour span').textContent=on?'停止演示':current>=0?'展项演示':'自动导览'
    $('#tour path').setAttribute('d',on?'M6 6H18V18H6Z':'M6 4L20 12 6 20Z')
    $('#tour').classList.toggle('active',on)
  }
  // The simple local preview server does not support byte ranges. Make the
  // short built-in clip seekable without preloading it for other stations.
  let sample
  async function playFilm(){
    if(!video.src){
      sample??=fetch('./first-orbit.mp4').then(response=>{
        if(!response.ok)throw Error('Missing film')
        return response.blob()
      })
      try{
        const clip=await sample
        if(current!==2||video.src)return
        video.src=URL.createObjectURL(clip)
      }catch{
        sample=null
        if(current===2&&!video.src)$('#caption p').textContent='样片未能载入，可重试或选择本机视频'
        return
      }
    }
    video.currentTime=0
    video.play().catch(()=>{})
  }
  function captureCamera(){
    previous.pos.copy(camera.position)
    previous.aim.copy(aim)
    previous.offset=offset
    previous.zoom=camera.zoom
    progress=reduced?1:0
    trip=null
  }
  // The rover's third-person camera is in the aisle. The optical sensors
  // and edited tour have their own cuts, sometimes inside equipment.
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
  function select(i,guided=false){
    if(i===stages.length&&!showing){changeView(1);return}
    if(showing){
      changeView(0,()=>{
        leaveExhibit()
        select(i,guided)
      })
      return
    }
    if(ride||cut?.apply){
      changeView(0,i<0?null:()=>select(i,guided))
      return
    }
    if(walking){
      resumeWalk=i>=0
      walker.clear()
      walking=false
    }else if(i<0&&resumeWalk){
      walk()
      return
    }
    if(!guided) tour(false)
    if(i===current&&!guided&&i!==2&&i!==-1)return
    visit=tourTime
    if(i!==2&&current===2){ video.pause();panels.frame(true) }
    captureCamera()
    framePart(0)
    view.style.cursor=i>0?'pointer':'grab'
    current=i
    homeState()

    if(i>=0) describe()
    if(i===2)playFilm()
  }
  function describe(){
    const i=current
    $('#kind').textContent=stages[i][0]
    $('#index').textContent='0'+(i+1)+' / 0'+stages.length
    const title=$('h1'),desc=$('#caption p'),controls=$('#controls')
    controls.replaceChildren()
    function options(labels,chosen,fn) {
      labels.forEach((label,n)=>{
        const b=button(controls,label,()=>{tour(false);fn(n);describe()})
        b.classList.toggle('active',n===chosen)
        b.setAttribute('aria-pressed',n===chosen)
      })
    }
    if(i===0){
      title.textContent=profile.name+' · '+(state().finished?'数字生命已诞生':state().gestation.age)
      desc.textContent=(detail===0?'拖动宝宝旋转 · 拖动外壳环视':'拖动环视')+(matchMedia('(pointer:coarse)').matches?' · 双指推拉':' · 滚轮推拉')
      if(detail)title.textContent=['','顶部管线','中央操作台'][detail]
    } else if(i===1){
      title.textContent=photos[photo]
      desc.textContent='示例相册　·　选择一张照片'
      options(['01','02','03','04'],photo,n=>panels.picture(photo=n))
    } else if(i===2){
      title.textContent=localFile?'我的成长短片':'第一束光'
      desc.textContent=localFile?'本机预览 · 仅在本次打开时可见':'粒子宝宝 · 示例短片'
      const play=button(controls,video.paused?'播放':'暂停',()=>{
        tour(false)
        if(!video.src)playFilm()
        else if(video.paused)video.play().catch(()=>{})
        else video.pause()
      })
      const bar=document.createElement('input')
      bar.type='range';bar.min=0;bar.max=1000;bar.value=0
      bar.setAttribute('aria-label','短片进度')
      bar.oninput=()=>{tour(false);if(isFinite(video.duration))video.currentTime=bar.value/1000*video.duration}
      controls.append(bar)
      video.ontimeupdate=()=>{bar.value=video.currentTime/video.duration*1000||0}
      video.onplay=()=>play.textContent='暂停'
      video.onpause=()=>play.textContent='播放'
      video.onerror=()=>{desc.textContent='无法播放这段视频，请选择本机支持的视频格式'}
      button(controls,'选择视频',()=>{tour(false);input.click()})
    } else if(i===3){
      title.textContent=moments[moment][0]+' · 示例故事'
      desc.textContent=moments[moment][1]
      options(moments.map(m=>m[0]),moment,n=>moment=n)
    } else if(i===4){
      title.textContent='出生后的第一年'
      desc.textContent='0 – 12 月龄　·　虚构示例数据，仅展示记录方式'
      options(metrics.map(m=>m.title),metric,n=>panels.graph(metric=n))
    } else {
      title.textContent=cities[city][0]+' · 旅行心愿'
      desc.textContent=cities[city][1]
      options(cities.map(c=>c[0]),city,n=>city=n)
    }
  }
  input.onchange=()=>{
    const file=input.files[0]
    if(!file)return
    if(video.src) URL.revokeObjectURL(video.src)
    sample=null
    video.src=localFile=URL.createObjectURL(file)
    input.value=''
    select(2)
  }
  $('#back').onclick=()=>select(-1)
  $('#prev').onclick=()=>select((current+stages.length-1)%stages.length)
  $('#next').onclick=()=>select((current+1)%stages.length)
  function leaveExhibit(){
    showing=walking=resumeWalk=frozen=false
    walker.clear()
    part=null
    tour(false)
    homeState()
  }
  function walk(){
    if(walking||ride||cut)return
    const resume=resumeWalk
    const here=(showing||current>=0)&&camera.position.z<3.05
    if(showing||current>=0){
      if(current===2){video.pause();panels.frame(true)}
      leaveExhibit()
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
    if(current===2)video.pause()
    current=-1
    $('#freeze').textContent='暂停'
    showing=true
    seek(0)
    $('#tour span').textContent='结束导览'
    $('#tour').classList.add('active')
    $('#tour path').setAttribute('d','M6 6H18V18H6Z')
    homeState()
  }
  $('#tour').onclick=()=>{
    if(showing)select(-1)
    else if(auto)tour(false)
    else if(current>=0){tour(true);select(0,true)}
    else if(!cut)changeView(0,beginShow)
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
  full.onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  document.onfullscreenchange=()=>full.title=document.fullscreenElement?'退出全屏':'全屏'
  addEventListener('keydown',e=>{
    if(['INPUT','SELECT'].includes(e.target.tagName)&&e.key!=='Escape')return
    if(e.key==='Escape'){
      if(walker.cruising)walker.stopCruise(true)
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
    if(e.key==='ArrowRight') select((current+1)%stages.length)
    if(e.key==='ArrowLeft') select(current<0?stages.length-1:(current+stages.length-1)%stages.length)
    if(/^[1-6]$/.test(e.key))select(+e.key-1)
  })
  const ray=new T.Raycaster()
  function aimRay(e) {
    ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
  }
  // The hover cursor only needs a broad phase. Clicks use the actual meshes.
  const bounds=hitGroups.map(d=>new T.Box3().setFromObject(d))
  function hit(e,hover=false){
    aimRay(e)
    if(hover){
      bounds[2].setFromObject(hitGroups[2])
      for(let i=6;i<hitGroups.length;i++)bounds[i].setFromObject(hitGroups[i])
      return bounds.findIndex(b=>ray.ray.intersectsBox(b))
    }
    let best=Infinity,idx=-1
    targets.forEach((list,i)=>{
      const result=ray.intersectObjects(list,false).find(({object})=>{
        for(let o=object;o;o=o.parent)if(!o.visible)return false
        return true
      })
      // A bottle visible through the sliding glass takes click priority.
      if(i>=firstDoor&&idx>=firstJar&&idx<firstDoor)return
      if(result&&result.distance<best){best=result.distance;idx=i}
    })
    return idx
  }
  const touches=new Map()
  let pinch,ignoreTapUntil=0
  function cancelTouch(){
    origin=pinch=null
    touches.clear()
  }
  window.addEventListener('blur',cancelTouch)
  document.addEventListener('visibilitychange',cancelTouch)
  view.oncontextmenu=e=>e.preventDefault()
  function spread(){
    const [a,b]=touches.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  view.onpointerdown=e=>{
    if(ride||cut||showing)return
    if(walking)walker.stopCruise()
    const touch=e.pointerType==='touch'
    if(touch){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
      if(touches.size>1){
        walker.endLook()
        origin=null
        view.setPointerCapture(e.pointerId)
        if(current>0||touches.size!==2)return
        if(auto)tour(false)
        if(current<0)walk()
        pinch={start:spread(),distance:walking?walker.target:desiredDolly}
        return
      }
    }
    // The first finger may already be holding the movement pad.
    if((!e.isPrimary&&!(walking&&touch))||e.button!==0)return
    view.setPointerCapture(e.pointerId)
    aimRay(e)
    const spin=current===0&&detail===0&&!e.shiftKey&&ray.ray.distanceToPoint(stations[0].point)<.228
    origin={x:e.clientX,y:e.clientY,yaw,turn,pitch,spin,moved:false,id:e.pointerId,
      touch,time:e.timeStamp,tappable:!touch||(e.timeStamp>=ignoreTapUntil&&!(walking&&walker.moving))}
  }
  view.onpointermove=e=>{
    if(ride||cut||showing)return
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
    if(auto)tour(false)
    const clamp=T.MathUtils.clamp
    if(current===0){
      if(origin.spin)turn=origin.turn+dx*5/innerWidth
      else{
        yaw=clamp(origin.yaw+dx*3.45/innerWidth,-1.36,1.36)
        pitch=clamp(origin.pitch+dy*1.48/innerHeight,detail===1?-.48:-.19,detail===1?.25:.49)
      }
    }
    if(current===-1){
      walk()
      walker.look(dx,dy,origin.touch)
      origin.x=e.clientX;origin.y=e.clientY
    }
  }
  view.onpointerup=e=>{
    if(!origin||origin.id!==e.pointerId||ride||cut||showing)return
    // A busy browser may deliver pointerup without a final pointermove.
    dragTo(e)
    walker.endLook()
    if(origin.touch&&origin.moved)ignoreTapUntil=e.timeStamp+170
    const tap=origin.tappable&&!origin.moved&&e.isPrimary&&(!origin.touch||
      (e.timeStamp-origin.time<=300&&!(walking&&walker.moving)))
    origin=null
    if(tap){
      if(current<0) {
        const i=hit(e)
        if(i===7||i>=firstJar)milk.start(i>=firstJar&&i<firstDoor?i-firstJar:-1,i===warmerIndex)
        else if(i>=0)select(i===8?3:i)
      }else if(current===2)$('#controls button').click()
      else if(current>0) {
        aimRay(e)
        const items=$('#controls').children
        const obj=ray.intersectObjects(targets[current],false).find(r=>r.object.name==='display')
        if(current===1&&obj?.uv.x>.81){
          items[Math.min(3,Math.floor((1-obj.uv.y)*4))].click()
        } else if(current===5&&obj){
          const u=obj.uv.x,v=1-obj.uv.y
          const d=cityUV.map(([x,y])=>Math.hypot((u-x)*1.78,v-y))
          items[d.indexOf(Math.min(...d))].click()
        } else
        items[([0,photo,0,moment,metric,city][current]+1)%items.length].click()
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
    if(auto)tour(false)
    desiredDolly=T.MathUtils.clamp(desiredDolly*Math.exp(e.deltaY*(e.deltaMode?.018:.0008)),.62,1.36)
  }
  view.onlostpointercapture=view.onpointercancel=e=>{
    if(pinch)ignoreTapUntil=e.timeStamp+200
    touches.delete(e.pointerId)
    if(touches.size<2)pinch=null
    if(origin?.id===e.pointerId){walker.endLook();origin=null}
  }
  function render(ms){
    requestAnimationFrame(render)
    if(document.hidden){last=undefined;return}
    if(!ride&&!walking&&!showing&&!cut&&last!==undefined&&ms-last<1000/36&&progress===1&&current!==0&&current!==3&&!origin)return
    const dt=last===undefined?0:Math.max(0,(ms-last)/1000)
    // Keep the guided tour on wall time. Don't fast-forward machinery
    // through a hidden tab, a long render stall or reduced motion.
    transition(dt)
    const still=reduced&&!showing&&!(ride&&optIn)&&!walker.cruising
    if(progress===1)tourTime+=dt
    elapsed=still?0:elapsed+(paused||frozen?0:Math.min(dt,ride?.075:.18))
    last=ms
    if(showing&&!frozen&&!cut){
      if(showTime+dt>=duration)select(-1)
      else seek(showTime+dt)
    }
    if(auto){
      const t=tourTime-visit
      if(t>=[6,10,Math.min(30,Math.max(8,(video.duration||8)+1)),10,7,9][current]){
        if(current===stages.length-1){tour(false);select(-1)}
        else select(current+1,true)
      }else if(current===5){
        const index=Math.min(2,Math.floor(t/3))
        if(index!==city){city=index;describe()}
      }else if(current===1||current===3||current===4){
        const index=Math.max(0,Math.floor((t-.65)/(current===4?3:2.35)))
        if(current===1&&index!==photo) {panels.picture(photo=index);describe()}
        if(current===3&&index!==moment) {moment=index;describe()}
        if(current===4&&index!==metric&&index<2) {panels.graph(metric=index);describe()}
      }
    }
    clock.value=still?0:elapsed
    dolly=T.MathUtils.lerp(dolly,desiredDolly,reduced?1:1-Math.exp(-dt*11))
    inputRide.tick(dt,paused)
    const boarding=ride===1&&progress<1&&!reduced
    let shot=boarding?rideShot(0):walking?walker.tick(dt,phase(),!reduced,progress<1):cameraPose()
    let mix=1
    if(progress<1&&!showing&&!reduced){
      trip??=flight(previous,shot)
      progress=Math.min(1,progress+Math.min(dt,.075)/trip.duration)
      mix=trip.apply(progress,shot,camera.position,aim)
    }else progress=1
    const inside=showing?part.i>0:(progress<1?camera.position:shot.pos).z<2.86
    animate(clock.value,view.height,turn,part?.focus??current,moment,still,city,ride,inputRide,inside,boarding,walker.subject)
    if(showing)shot=viewAt(part,phase(),devices)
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
    if(current===2) panels.frame()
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
    if(document.hidden&&!video.paused){
      video.pause()
      document.addEventListener('visibilitychange',()=>{if(current===2)video.play().catch(()=>{})},{once:true})
    }
  })
}
