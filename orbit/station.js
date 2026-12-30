import {starts,range} from './rhythm.js'
import {encounters} from './encounters.js'
import {standby} from './standby.js'
import {servo,patrol} from './actuators.js'
import {cityUV} from './atlas.js'
import * as T from './vendor/three.module.min.js'
import {group,mesh,box,ring,disk,repeat,texture,glow,black,steel,nickel,night,paint,ice} from './hardware.js'
import {monitor} from './devices.js'
import {island,instrumentDeck} from './laboratory.js'
import {storageRack,surveillance,satin} from './equipment.js'

import {structure,foldedArms} from './cabin.js'
import {cradle} from './cradle.js'
import {pilotSeat,consoleBay,serviceDisc} from './workbay.js'

function interior(hall,earth,clock,schedule){
  const entry=structure(hall,earth,clock)
  disk(hall,night,5.8,3,.14)
  for(const [r,y,t,m] of [[.72,2.91,.047,steel],[.94,2.914,.022,nickel],[1.11,2.947,.06,black],[1.58,2.918,.044,steel],[2.25,2.91,.039,black],[2.55,2.915,.027,nickel]])ring(hall,m,r,y,t)
  for(const [r,y,h,m] of [[.85,2.898,.084,night],[1.23,2.877,.094,black],[1.49,2.862,.094,night],[1.86,2.852,.064,steel],[2.44,2.882,.102,black],[2.55,2.85,.088,night]]){
    const lining=m.clone()
    lining.side=T.DoubleSide
    mesh(hall,new T.CylinderGeometry(r,r,h,144,1,true),lining,0,y,0)
    ring(hall,steel,r,y-h/2,.009)
  }
  const overhead=paint(0xfff3e9)
  const track=satin(0x566278,.32,.73,.164)
  for(const r of [1.244,1.484,1.882,2.212,2.551]){
    ring(hall,track,r,2.817,.015)
    ring(hall,black,r-.018,2.832,.021)
  }
  repeat(hall,20,(g,i)=>{
    box(g,steel,.114,.063,2.36,0,2.927,1.88)
    box(g,black,.088,.042,2.36,0,2.89,1.88)
  })
  for(const side of [-1,1])for(const [angle,r,h] of [[.58,2.396,2.721],[1.235,2.186,2.833],[1.994,2.228,2.816],[2.79,2.294,2.815]]){
    const g=group(hall)
    g.rotation.y=Math.PI+angle*side
    box(g,black,.471,2.928-h,.266,0,(2.928+h)*.5,r,.023)
    box(g,track,.441,.029,.229,0,h,r,.012)
    box(g,black,.392,.019,.196,0,h-.01,r,.009)
    box(g,overhead,.341,.009,.143,0,h-.022,r,.004)
    glow(g,0,h-.032,r,.642,.216,0xffdfc5,.409)
  }
  pilotSeat(hall)
  return {entry,milk:storageRack(hall,clock,schedule),arms:foldedArms(hall)}
}

// A small display animates out of a standby position on device selection.
function display(root,map,scale,x,y,z){
  const panel=group(root,x,y,z)
  panel.userData.articulated=true
  panel.scale.setScalar(scale)
  monitor(group(panel,0,-2.52,0),map)
  return panel
}
export function build(scene,clock,profile,bpm,panels,earth,terrain,lighting){
  const hall=group(scene)
  const schedule=starts(),respond=encounters()
  const {milk,arms,entry}=interior(hall,earth,clock,schedule)
  const pod=group(scene)
  const baby=island(pod,clock,profile,bpm)
  const desk=group(scene,-2.637,1.12,-1.355)
  desk.rotation.y=.74
  const {telescope,updateLights}=consoleBay(desk)
  const album=display(desk,panels.album,.18,-.382,.105,-.413)
  const status=display(desk,panels.chart,.157,.309,.112,-.412)
  status.rotation.y=-.094
  const camera=group(scene)
  const aimHead=surveillance(camera,schedule)
  const cot=group(scene,2.353,.936,-.664)
  cot.rotation.y=.612
  const updateCradle=cradle(cot,clock,bpm)
  arms.calibrate(cot)
  const controls=group(scene)
  const project=instrumentDeck(controls,clock,bpm)
  const map=group(scene,1.91,1.613,-2.49)
  map.rotation.y=-.36
  const mapPanel=display(map,terrain,.478,0,0,0)
  const face=mapPanel.getObjectByName('display')
  const screens=standby(album,status,face,panels,clock)
  const workScreen=status.getObjectByName('display')
  const pointer=mesh(face,new T.RingGeometry(.046,.052,48),new T.MeshBasicMaterial({color:0xffd69c}),0,0,.005)
  const rover=serviceDisc(scene)
  const drive=patrol(rover,scene.children.find(o=>o.isReflector).material.uniforms.bot.value,schedule)
  const shadow=texture(128,128,g=>{
    const c=g.createRadialGradient(64,64,0,64,64,64)
    c.addColorStop(0,'#000d');c.addColorStop(.62,'#000a');c.addColorStop(1,'#0000')
    g.fillStyle=c;g.fillRect(0,0,128,128)
  })
  const occlusion=new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false})
  for(const [x,z,w,d] of [[0,0,2.61,2.61],[-2.323,-.838,.718,.715],[2.406,-.665,2.366,1.421],[-2.637,-1.355,2.46,1.269]]){
    const underCot=x===2.406
    const shade=underCot?occlusion.clone():occlusion
    if(underCot)shade.opacity=.46
    const footprint=mesh(hall,new T.PlaneGeometry(w,d),shade,x,.004,z)
    footprint.rotation.set(-Math.PI/2,underCot?cot.rotation.y:0,0,'YXZ')
  }
  const contact=mesh(rover,new T.PlaneGeometry(1.008,1.008),occlusion,0,-.036,0)
  contact.rotation.x=-Math.PI/2
  contact.userData.ignoreHit=true
  const devices=[pod,desk,camera,cot,controls,map,rover]
  // Keep rig indices stable for lighting, the guided tour and ride cameras.
  // The two desk displays are independent pick targets.
  const exhibits=[[pod,controls],[album],[camera],[cot,arms.dock],[status],[map],[rover],
    ...['outside-view','panorama','mie-emblem','orrery','botanical-projector']
      .map(name=>[hall.getObjectByName(name)])]
  // Only the hit test sees these soft volumes. A tap between the satellite
  // rings or through a leaf cluster still belongs to the exhibit.
  const pickOnly=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide})
  const ball=new T.SphereGeometry(1,16,10)
  function pickVolume(index,y,w,h,d){
    mesh(exhibits[index][0],ball,pickOnly,0,y,0).scale.set(w,h,d)
  }
  pickVolume(10,.224,.18,.161,.17)
  pickVolume(11,1.5,.79,.62,.77)
  pickVolume(11,.69,.14,.69,.14)
  pickVolume(11,.17,.32,.21,.32)
  const actuators=[0,1.54,1.74,0,2.17].map(seconds=>seconds&&servo(seconds))
  const direction=servo(.55)
  let position=0,armsParked=false
  const emit=servo(1.62)
  const idle=servo(.71)
  let version=panels.album.version+panels.chart.version,read=0
  const support=arms.dock.getObjectByName('head-support')
  const atRack=servo(1.54),atCot=servo(1.68),working=servo(1.25)
  const tempo=range(),stagger=range()
  let previous=0,unfolding=false,pace=1,delay=.108,awake=false
  const hand=new T.Vector3(),filteredHand=new T.Vector3(-1.65,1.29,-2.15)
  const patrolState={station:'',observe:0,distance:0,hand:new T.Vector3(-1.65,1.29,-2.15),attention:0}
  const notice=servo(1.56),attend=servo(2.68)
  function animate(time,pixels,turn,current,moment,instant,city,ride=0,input,inside=false,boarding=false,walkFocus=null){
    const dt=Math.min(.18,Math.max(0,time-previous))
    previous=time
    entry.visible=inside||ride!==0&&!boarding
    if(entry.visible)entry.userData.tickOrrery(time,current===10,dt,instant)
    schedule.tick(dt)
    const weights=actuators.map((step,i)=>step&&step(i===current?1:0,dt,instant))
    // Hold the rendezvous point while boarding. In the close-up the
    // wheels finish braking before starting a small in-place scan.
    const callCot=current===3||walkFocus==='cot'
    const park=current>=0&&current!==3
    if(!boarding)Object.assign(patrolState,drive(dt,park,instant,ride!==0,milk.working,input?.command,current===6,time,callCot))
    const cues=respond(dt,rover.position,patrolState,current<0&&!boarding,instant,milk)
    milk.update(dt,current<0,instant,cues.supply)
    // Observe the working area, not every oscillation of the wrist.
    patrolState.warming=milk.warming
    const nearby=ride&&['desk','rack'].includes(patrolState.shot?.station)
    patrolState.attention=attend(notice(nearby&&milk.working?1:0,dt,instant),dt,instant)
    if(nearby&&milk.working){
      milk.tracked.getWorldPosition(hand)
      filteredHand.lerp(hand,1-Math.exp(-dt*2.4))
    }
    patrolState.hand.lerp(filteredHand,1-Math.exp(-dt*2.7))
    const {station}=patrolState
    const visit=current<0?walkFocus||station:''
    const active=emit(current===0?1:visit==='island'?.87:0,dt,instant)
    if(active>0&&!awake)delay=stagger(.07,.108)
    awake=active>0
    project(active,delay)
    const target=callCot||cues.lift?1:0
    if(unfolding!==Boolean(target)){
      unfolding=Boolean(target)
      pace=tempo(.91,1.045)
      schedule.claim(1.2,true)
    }
    const speed=direction(Math.sign(target-position)*pace,dt,instant)
    position=instant?target:T.MathUtils.clamp(position+speed*dt/5.4,0,1)
    const rock=updateCradle(time,position,instant)
    // Folded links are rigid. Solve the joints only during travel or
    // while the two palms are tracking the rocking bed.
    if(position>0||!armsParked)arms.update(position,rock)
    armsParked=position===0
    const rack=atRack(visit==='rack'?1:0,dt,instant)
    const task=working(milk.working?1:0,dt,instant)
    lighting(time,position,Math.max(rack*.7,task),atCot(visit==='cot'?1:0,dt,instant))
    const transition=screens(dt,idle(current===1||current===4?0:1,dt,instant),instant,current<0?walkFocus:null,cues.display)
    const revision=panels.album.version+panels.chart.version
    read=revision===version?read*Math.exp(-dt*2.8):1
    version=revision
    updateLights(time,instant?0:Math.max(transition,read,cues.read))
    rover.userData.signal(time,dt,current===6,instant,cues.reply)
    const [u,v]=cityUV[city]
    pointer.position.set((u-.5)*3.15,(.5-v)*3.15*.5625,.005)
    pointer.visible=current===5
    baby(time,pixels*.134,turn)
    album.position.z=-.413+weights[1]*.719
    album.position.y=.105+.32*weights[1]
    album.position.x=-.382*(1-weights[1])
    telescope[0](album.position)
    album.scale.setScalar(.18+.182*weights[1])
    status.position.set(.309-.21*weights[4],.112+.30*weights[4],-.412+.718*weights[4])
    status.rotation.y=-.094*(1-weights[4])
    telescope[1](status.position)
    status.scale.setScalar(.157+.205*weights[4])
    const lifting=position>.012&&position<.994
    aimHead(dt,current<0,weights[2],instant,rover,milk,lifting?support:null,ride===2,input?.gimbal,time,cues.watch?workScreen:null)
  }
  return {hall,devices,exhibits,animate,milk,arms,patrolState}
}
