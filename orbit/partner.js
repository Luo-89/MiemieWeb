import * as T from './vendor/three.module.min.js'
import {partnerStage} from './partner-stage.js'
import {partnerSound} from './partner-sound.js?v=moods-1'

const gestures=[
  ['Wave','挥手','M5 11 4 8a1.4 1.4 0 0 1 2.6-1l2 4-1.9-6a1.4 1.4 0 0 1 2.7-.8l2 6-1.2-7a1.4 1.4 0 0 1 2.8-.4l1.3 7 .2-5a1.4 1.4 0 0 1 2.8.1v8l1.6-2a1.6 1.6 0 0 1 2.6 1.8L18 19c-3 5-10 3-12-2l-2-5q0-2 2-1l2 3M2 16l1 3M20 4l1 3'],
  ['Curious','歪头','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12l.4 1m6-4 .4 1m-3 6q3 1 4-2'],
  ['Hop','欢跳','M12 18V3m-6 6 6-6 6 6M4 15l-2 3m18-3 2 3M6 21h12'],
  ['Laugh','大笑','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 10l2-2 2 2m2 0 2-2 2 2M8 13q4 9 8 0Z'],
  ['Wag','摇尾','M5 20c8 1 14-2 14-8 0-7-11-5-8 1 1 2 4 1 4-1M4 12a9 9 0 0 1 7-9M3 6l2-2'],
  ['Doze','打盹','M11 4a9 9 0 1 0 9 11A9 9 0 0 1 11 4ZM15 4h6l-6 6h6'],
  ['Walk','走路','M7 7a2 2 0 1 0 0-4 2 2 0 1 0 0 4Zm-1 6 5-5 3 4 5 1M11 9l-1 6 5 2 1 4m-6-6-5 6'],
  ['Trot','小跑','M16 6a2 2 0 1 0 0-4 2 2 0 1 0 0 4ZM5 9l4-3 5 3 3 4 4-2M14 9l-4 5 5 2-2 5M9 15l-3 3H2M2 12h3'],
  ['Turn','转身','M5 8a8 8 0 1 1-1 7M5 3v5h5M13 8l3 4-3 4'],
  ['Dizzy','晕乎','M12 12c-2-3 4-4 4 0 0 6-10 6-10-1 0-10 15-10 15 0 0 12-18 13-18 1'],
  ['Downcast','难过','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 10l2-1m6 0 2 1M8 16q4-5 8 0'],
  ['Cry','哭泣','M3 12a9 9 0 1 1 17 4M7 10l3-1m4 0 3 1m-6 7q2-3 5 0M7 13q-6 8 0 8t0-8Z'],
  ['Angry','生气','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M6 9l4 2m4 0 4-2M9 11v1m6-1v1m-6 5q3-3 6 0'],
  ['Hurt','委屈','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M6 9l4-2m4 0 4 2M7 11a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0m7 0a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M10 16q2-2 4 0'],
  ['Shy','害羞','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 11q1.5-3 3 0m4 0q1.5-3 3 0M7 14l-1 1m3-1-1 1m8-1-1 1m3-1-1 1m-7 1q2 2 4 0'],
  ['Surprise','惊讶','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 9v2m8-2v2m-6 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
  ['Comfort','安慰','M3 13h3l4-2h5a2 2 0 0 1 0 4h-4m6-1 3-2q3 0 1 3l-6 5-9-1H3M12 9 8 5a2.5 2.5 0 0 1 4-3 2.5 2.5 0 0 1 4 3Z'],
  ['Hug','求抱抱','M3 11a9 9 0 0 1 18 0M8 8q1-2 2 0m4 0q1-2 2 0m-6 3q2 2 4 0M2 12q-1 8 8 9a2 2 0 0 0 1-4l-5-3m16-2q1 8-8 9a2 2 0 0 1-1-4l5-3']
]
const pages=[['更多','M5 12h.1m6.9 0h.1m6.9 0h.1'],['情绪','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 10v1m8-1v1m-8 3q4 5 8 0'],['返回','M20 12H4m6-6-6 6 6 6']]
const $=s=>document.querySelector(s)
const clamp=T.MathUtils.clamp

// Idle gestures span the six-second breathing loop. Only playback time
// advances them, so switching tabs cannot skip a pause or a gesture.
function tickIdle(actor,dt){
  const g=actor.gesture
  g.t+=dt
  if(g.t<g.length)return
  const kind=(g.kind+1+Math.floor(Math.random()*4))%5
  actor.gesture={
    kind,t:-1.2-Math.random()*3.4,
    length:[1.9,.87,1.35,1.65,1.1][kind]*(.85+Math.random()*.35),
    side:Math.random()<.5?-1:1,amount:.68+Math.random()*.32
  }
}

export function partnerPreview(companion,planet,expose,preference,cancelTouch){
  const trigger=$('#planet'),panel=$('#partner'),pad=$('#spin'),bar=$('#gestures')
  const voice=partnerSound($('#partnerVoice'))
  const home=companion?.root.parent,point=new T.Vector3()
  const actor={action:'Idle',time:0,x:0,z:0,yaw:0,look:0,pitch:0,stride:1}
  let stage,yaw,pitch,zoom,active=-1,page=0,next=0
  function locate(camera,ready){
    trigger.hidden=!ready
    if(!ready)return
    planet.getWorldPosition(point)
    const diameter=.028*planet.scale.x*innerHeight*camera.projectionMatrix.elements[5]/(2*point.distanceTo(camera.position))
    point.project(camera)
    trigger.style.left=(point.x+1)*50+'%'
    trigger.style.top=(1-point.y)*50+'%'
    const size=Math.max(48,diameter+17)
    trigger.style.setProperty('--size',size+'px')
    const x=(point.x+1)*innerWidth/2,y=(1-point.y)*innerHeight/2
    const narrow=innerWidth<innerHeight*.84
    const above=narrow&&y-size/2>154
    const below=narrow&&!above
    trigger.classList.toggle('above',above)
    trigger.classList.toggle('below',below)
    trigger.classList.toggle('leftward',!narrow&&innerWidth-x-size/2<(innerWidth<=850?145:184))
    const lift=clamp(y,Math.max(innerHeight*.038+84,94),innerHeight-(innerHeight<=520?98:145))-y
    trigger.style.setProperty('--lift',lift+'px')
    trigger.style.setProperty('--shift',clamp(x,69,innerWidth-69)-x+'px')
  }
  function magnify(value){
    zoom=clamp(value,.72,1.65)
    panel.classList.toggle('closeView',zoom>1.16)
  }
  function reset(){yaw=0;pitch=.19;magnify(1)}
  function mark(){
    for(let i=0;i<6;i++)bar.children[i].setAttribute('aria-pressed',active===page*6+i)
    $('#motionName').textContent=active<0?'休息':gestures[active][1]
  }
  function showPage(n){
    page=n
    for(let i=0;i<7;i++){
      const btn=bar.children[i]
      const [label,path]=i<6?gestures[page*6+i].slice(1):pages[page]
      btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"'+(i===6&&!page?' style="stroke-width:3.6"':'')+'/></svg>'+label
      btn.setAttribute('aria-label',i===6?label+'动作列表':label)
    }
    mark()
  }
  function play(i){
    active=i
    actor.action=i<0?'Idle':gestures[i][0]
    actor.time=0
    actor.restart=true
    actor.cycles=actor.action==='Walk'?3:actor.action==='Trot'?4:1
    actor.gesture=i<0?{kind:Math.floor(5*Math.random()),t:0,length:0}:null
    voice.begin(actor.action)
    if(i>=0)next=(i+1)%gestures.length
    if(i>=0&&Math.floor(i/6)!==page)showPage(Math.floor(i/6))
    else mark()
  }
  for(let i=0;i<7;i++){
    const btn=document.createElement('button')
    btn.onclick=()=>{
      if(i<6)return play(page*6+i)
      showPage((page+1)%pages.length)
      next=page*6
    }
    bar.append(btn)
  }
  const pointers=new Map()
  let tap=false
  const span=()=>{
    const [a,b]=pointers.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  function clear(){pointers.clear();tap=false}
  function close(){
    clear()
    voice.close()
    if(home)home.add(companion.root)
    companion?.resetPose()
    panel.hidden=true
    trigger.focus({preventScroll:true})
  }
  // Capture a moving target on press. A finger can stay still while the
  // planet and its label travel several pixels before release.
  trigger.onpointerdown=e=>{
    if(e.button===0&&e.isPrimary)trigger.setPointerCapture(e.pointerId)
  }
  let loading
  const progress=$('#partnerProgress')
  async function loadPreview(){
    progress.hidden=false
    progress.textContent='正在加载悠悠…'
    try{
      const {loadLamb}=await import('./lamb.js')
      const attach=await loadLamb(stage.scene)
      companion=attach()
      progress.hidden=true
    }catch(error){
      progress.textContent='悠悠暂时没能到达，请返回后重试。'
      console.error(error)
    }finally{loading=null}
  }
  trigger.onclick=()=>{
    cancelTouch()
    voice.open()
    stage??=partnerStage()
    if(home)stage.scene.add(companion.root)
    if(companion)companion.resetPose()
    else loading??=loadPreview()
    reset()
    const first=new URLSearchParams(location.search).has('emotions')?2:0
    next=first*6;showPage(first);play(-1)
    panel.hidden=false
    $('#returnPlan').focus({preventScroll:true})
  }
  $('#returnPlan').onclick=close
  $('#resetPose').onclick=reset
  pad.oncontextmenu=e=>e.preventDefault()
  pad.onpointerdown=e=>{
    if(e.button!==0)return
    pad.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    tap=pointers.size===1
  }
  function move(e){
    const p=pointers.get(e.pointerId)
    if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(tap&&Math.hypot(dx,dy)<7)return
    tap=false
    const before=pointers.size===2?span():0
    p.x=e.clientX;p.y=e.clientY
    if(before)magnify(zoom*span()/before)
    else if(pointers.size===1){
      yaw-=dx*5.8/Math.min(innerWidth,innerHeight)
      pitch=clamp(pitch+dy*2/innerHeight,.035,1.23)
    }
  }
  pad.onpointermove=move
  pad.onpointerup=e=>{
    if(!pointers.has(e.pointerId))return
    move(e)
    if(tap)play(next)
    pointers.delete(e.pointerId)
    tap=false
  }
  pad.onpointercancel=pad.onlostpointercapture=e=>{if(pointers.delete(e.pointerId))tap=false}
  pad.onwheel=e=>{
    e.preventDefault()
    magnify(zoom*Math.exp(-e.deltaY*(e.deltaMode?.035:.001)))
  }
  window.addEventListener('blur',clear)
  window.addEventListener('resize',clear)
  document.addEventListener('visibilitychange',clear)
  function key(e){
    if(e.key==='Escape'){close();return}
    if(e.key==='ArrowLeft')yaw-=Math.PI/8
    if(e.key==='ArrowRight')yaw+=Math.PI/8
    if(e.key==='ArrowDown')pitch=Math.max(.035,pitch-.1)
    if(e.key==='ArrowUp')pitch=Math.min(1.23,pitch+.1)
    if(e.target===pad&&(e.key==='Enter'||e.code==='Space')){e.preventDefault();if(!e.repeat)play(next)}
  }
  function draw(dt){
    if(!companion)return
    const step=actor.restart?0:Math.min(.075,dt)
    if(active>=0||!preference.matches){
      if(active<0)tickIdle(actor,step)
      const duration=companion.duration(actor.action)
      actor.time+=step
      if(actor.time>=duration){
        if(active<0||--actor.cycles>0)actor.time%=duration
        else play(-1)
      }
    }
    voice.tick(actor,step,preference.matches)
    stage.frame(yaw,pitch,zoom,preference.matches?0:dt)
    companion.draw(actor,stage.camera,step,true)
    actor.restart=false
    expose(stage.scene,stage.camera)
  }
  return {locate,key,draw,get opened(){return !panel.hidden}}
}
