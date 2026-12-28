import {range,bursts} from './rhythm.js'
import {ease} from './actuators.js'

// Trigger once on entry, rearm outside a wider boundary. The anchors are
// on the aisle rather than on the equipment behind the wall or desk.
function zone(x,z,radius){
  let inside=false
  return (car,reset)=>{
    const dx=x-car.x,dz=z-car.z,d=dx*dx+dz*dz
    if(reset||d>(radius+.29)**2)inside=false
    if(inside||reset||d>radius*radius)return false
    inside=true
    return true
  }
}

export function encounters(){
  const desk=zone(-1.746,-.12,.83),rack=zone(-1.24,-1.29,.64),map=zone(.83,-1.75,.63)
  const work=range(),supply=range(),route=range(),bed=range(),packets=bursts(1.88)
  const cues={read:0,watch:false,display:'',supply:0,reply:0,lift:false}
  let task=Infinity,span=0,level=0,watch=false,screen='',delay=0
  let check=Infinity,send=false,exchange=Infinity,routeChange=false
  let cotApproach=false,docked=false,arrival=Infinity,lift=0,quiet=0
  const ack=t=>ease(t,.24,.53)*(1-ease(t,.7,1.22))
  return (dt,car,state,idle,reset,milk)=>{
    if(reset){
      task=check=exchange=arrival=Infinity
      quiet=lift=0
      send=routeChange=false
      screen=''
      cotApproach=docked=false
    }
    task+=dt
    check+=dt
    exchange+=dt
    cues.display=''
    const inactive=reset||!idle
    if(desk(car,reset)&&!inactive){
      task=-work(.15,.59)
      span=work(3.3,5.8)
      level=work(.65,1)
      watch=work()<.72
      screen=work()<.45?'album':work()<.64?'chart':''
      delay=work(.54,1.37)
    }
    const read=ease(task,0,.48)*(1-ease(task,span-.7,span))
    cues.read=read>0?read*level*(.43+.57*packets(task)):0
    // Allow the boom to clear the central vessel before the last packet.
    cues.watch=watch&&task>.24&&task<span+.94&&!inactive
    if(screen&&task>=delay){
      if(!inactive)cues.display=screen
      screen=''
    }
    if(rack(car,reset)&&!inactive){
      check=-supply(.21,.73)
      send=supply()<.56
    }
    if(send&&check>=0){
      if(!inactive)milk.requestCheck()
      send=false
    }
    cues.supply=ease(check,0,.48)*(1-ease(check,1.47,2.84))
    if(map(car,reset)&&!inactive){
      exchange=-route(.23,.82)
      routeChange=route()<.61
    }
    if(routeChange&&exchange>=0){
      if(!inactive)cues.display='route'
      routeChange=false
    }
    // When a normal stop is already planned, sometimes start opening
    // the supports on approach. Never issue another call from this cue.
    quiet=Math.max(0,quiet-dt)
    lift=Math.max(0,lift-dt)
    const approaching=state.approach==='cot'&&state.eta<4.1
    if(approaching&&!cotApproach&&!inactive&&!quiet&&bed()<.62){
      lift=state.eta+bed(4.7,6.45)
      quiet=24
    }
    cotApproach=approaching
    if(state.control||reset||!idle)lift=0
    cues.lift=lift>0
    const dock=state.station==='cot'&&!reset
    arrival=dock&&!docked?0:arrival+dt
    docked=dock
    cues.reply=Math.max(ack(task),ack(check),ack(exchange),ack(arrival))
    return cues
  }
}
