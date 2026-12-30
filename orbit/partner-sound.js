// Clip time in seconds, chance per action, recording. Footwork stays quiet.
const cues={
  Wave:     [.54,.72,'hello'],
  Curious:  [.68,.45,'curious'],
  Hop:      [.55,.55,'happy'],
  Laugh:    [.61,.46,'happy'],
  Wag:      [.64,.30,'nuzzle'],
  Doze:     [.83,.28,'sleepy'],
  Dizzy:    [.33,.24,'surprise'],
  Downcast: [.76,.32,'sad'],
  Cry:      [.98,.38,'sad'],
  Hurt:     [1.33,.27,'sad'],
  Shy:      [1.52,.21,'nuzzle'],
  Surprise: [.35,.42,'surprise'],
  Hug:      [.95,.48,'cuddle']
}
// Listen, sniff twice, or nod. Leave the ear flick and glance silent.
const idleCalls=['curious',null,'nuzzle',null,'cuddle']
const recordings=new Set([...Object.values(cues).map(c=>c[2]),...idleCalls.filter(Boolean)])

export function partnerSound(button){
  const key='mie.youyou.muted'
  let enabled=true,context,playing,open=false
  const buffers=new Map()
  let cooldown=0,lastCall='',repeatWait=0,idleWait=0,cue=null
  function update(){
    button.setAttribute('aria-pressed',String(enabled))
    button.title=enabled?'关闭悠悠叫声':'开启悠悠叫声'
  }
  function prepare(){
    if(!enabled||document.hidden)return
    try{
      context??=new AudioContext()
      if(context.state!=='running')context.resume().catch(()=>{})
    }catch{return}
    for(const name of recordings){
      if(buffers.has(name))continue
      buffers.set(name,null)
      fetch(new URL('./bleats/'+name+'.mp3',import.meta.url))
        .then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()})
        .then(data=>context.decodeAudioData(data))
        .then(buffer=>buffers.set(name,buffer))
        .catch(()=>buffers.delete(name))
    }
  }
  function stop(){
    cue=null
    if(!playing)return
    const {source,gain}=playing,now=context.currentTime
    gain.gain.setTargetAtTime(0,now,.008)
    source.stop(now+.04)
    playing=null
  }
  function call(name,idle){
    const buffer=buffers.get(name)
    if(!buffer||context.state!=='running'||playing||cooldown>0||name===lastCall&&repeatWait>0)return
    const source=context.createBufferSource(),gain=context.createGain()
    source.buffer=buffer
    gain.gain.value=idle ? .48 : .78
    source.connect(gain).connect(context.destination)
    source.onended=()=>{if(playing?.source===source)playing=null}
    source.start()
    playing={source,gain}
    lastCall=name
    repeatWait=18
    cooldown=7+Math.random()*5
    if(idle)idleWait=55+Math.random()*45
  }
  button.onclick=()=>{
    enabled=!enabled
    try{sessionStorage.setItem(key,enabled?'0':'1')}catch{}
    update()
    if(enabled){prepare();idleWait=55+Math.random()*45}
    else stop()
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stop()
    else if(open)prepare()
  })
  window.addEventListener('pagehide',stop)
  return {
    open(){
      open=true
      let muted
      try{muted=sessionStorage.getItem(key)}catch{}
      enabled=muted==null?document.querySelector('#sound')?.dataset.state!=='muted':muted!=='1'
      update()
      prepare()
    },
    close(){
      open=false
      stop()
      if(context?.state==='running')context.suspend().catch(()=>{})
    },
    begin(action){
      stop()
      if(action==='Idle'){
        idleWait=55+Math.random()*45
        return
      }
      const entry=cues[action]
      if(!enabled||!entry)return
      if(context?.state!=='running')prepare()
      if(cooldown<=0&&Math.random()<entry[1])cue=entry
    },
    // Use animation time, never a deferred playback callback. Missed cues
    // (slow download, hidden tab, interrupted action) must not play later.
    tick(actor,dt,reduced){
      if(!open||!enabled||document.hidden)return
      cooldown-=dt
      repeatWait-=dt
      if(cue&&actor.time>=cue[0]){
        call(cue[2],false)
        cue=null
      }
      const g=actor.gesture
      if(reduced||!g?.length||dt<=0)return
      idleWait-=dt
      const at=.3*g.length
      if(idleWait<=0&&g.t>=at&&g.t-dt<at&&idleCalls[g.kind])call(idleCalls[g.kind],true)
    }
  }
}
