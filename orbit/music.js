// Use the same local recording and family volume as the original home page.
export function musicPlayer(volume){
  const audio=document.querySelector('#music'),toggle=document.querySelector('#sound')
  let enabled=true
  function readSound(){
    try{enabled=sessionStorage.getItem('mie.muted')!=='1'}catch{}
  }
  readSound()
  audio.volume=volume
  function sync(){
    const playing=enabled&&!audio.paused&&!document.hidden
    toggle.dataset.state=playing?'playing':enabled?'ready':'muted'
    toggle.setAttribute('aria-pressed',playing)
    toggle.title=playing?'静音 · 初光':'播放背景音乐 · 初光'
    toggle.setAttribute('aria-label',toggle.title)
  }
  function resume(){
    if(!enabled||document.hidden||!audio.paused)return
    audio.play().then(()=>{
      if(!enabled||document.hidden)audio.pause()
      sync()
    }).catch(sync)
  }
  toggle.onclick=()=>{
    enabled=audio.paused
    try{sessionStorage.setItem('mie.muted',enabled?'0':'1')}catch{}
    if(enabled)resume()
    else audio.pause()
    sync()
  }
  for(const type of ['playing','pause','error'])audio.addEventListener(type,sync)
  for(const type of ['pointerup','touchend','click','keydown']){
    document.addEventListener(type,e=>{if(!toggle.contains(e.target))resume()},{capture:true,passive:true})
  }
  document.addEventListener('visibilitychange',()=>document.hidden?audio.pause():resume())
  window.addEventListener('pagehide',()=>audio.pause())
  window.addEventListener('pageshow',()=>{readSound();sync();resume()})
  document.addEventListener('WeixinJSBridgeReady',resume,{once:true})
  sync()
  resume()
}
