(() => {
  'use strict'
  const { defaults, resolveBpm, volumeLevel, midnight, getCountdown, createProjection, glyphs } = window.MiePreview
  const profile = { ...defaults, ...window.MieProfile }
  const target = midnight(profile.date)
  const $ = selector => document.querySelector(selector)
  const scene = $('.scene'), stage = $('.stage'), canvas = $('#projection')
  const brand = profile.name + '的成长舱'
  document.title = $('#brand').textContent = brand
  const clock = $('.clock')
  const units = ['天','时','分','秒']
  const dot = glyphs.map(points => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 7 11')
    svg.setAttribute('class','digit')
    for (const index of points) {
      const c = document.createElementNS(svg.namespaceURI,'circle')
      c.setAttribute('cx',index%7+.5)
      c.setAttribute('cy',Math.floor(index/7)+.5)
      c.setAttribute('r','.398')
      svg.append(c)
    }
    return svg
  })
  const groups = units.map((unit,i) => {
    if (i) {
      const colon = document.createElement('span')
      colon.className = 'colon'
      clock.append(colon)
    }
    const group = document.createElement('div')
    group.className = 'group'
    group.setAttribute('aria-hidden','true')
    const label = document.createElement('span')
    label.className = 'unit'
    label.textContent = unit
    group.append(label)
    clock.append(group)
    return group
  })

  let projection, timer, rate, day
  function tick() {
    clearTimeout(timer)
    const now = Date.now()
    const state = getCountdown(target,now)
    const { age, progress } = state.gestation
    state.groups.forEach((str,i) => {
      const group = groups[i]
      if (group.dataset.value === str) return
      group.dataset.value = str
      group.classList.toggle('three',str.length === 3)
      const digits = Array.from(str, n => dot[n].cloneNode(true))
      group.replaceChildren(...digits, group.lastElementChild)
    })
    clock.setAttribute('aria-label',state.groups.map((s,i) => Number(s)+units[i]).join(''))
    const caption = state.finished ? profile.name+'的数字生命已诞生' : '距离'+profile.name+'的数字生命诞生还有'
    if ($('#caption').textContent !== caption) $('#caption').textContent = caption
    if (day !== age) {
      day = age
      rate = resolveBpm(profile,state.gestation)
      if (projection) projection.setAnimationBpm(rate)
      $('#age').textContent = age
      $('#percent').textContent = progress+'%'
      $('#fill').style.width = progress+'%'
      $('#fill').classList.toggle('empty',!progress)
    }
    if (!state.finished) timer = setTimeout(tick,1000-now%1000)
    else if (now < target + 86400000) timer = setTimeout(tick,target+86400000-now)
  }
  tick()

  function size() {
    return { width:scene.clientWidth, height:scene.clientHeight/.758,
      ratio:Math.max(1.6,window.devicePixelRatio || 1) }
  }
  function stars() {
    const sky = $('#stars'), g = sky.getContext('2d')
    const w = sky.clientWidth, h = sky.clientHeight
    const ratio = Math.min(window.devicePixelRatio || 1,2)
    if (sky.width === Math.round(w*ratio) && sky.height === Math.round(h*ratio) && sky.dataset.ready) return
    sky.dataset.ready = '1'
    sky.width = Math.round(w*ratio)
    sky.height = Math.round(h*ratio)
    g.scale(ratio,ratio)
    let seed = 1712
    function random() { seed = seed*16807%2147483647; return seed/2147483647 }
    for (let i=0; i<w*h/1550; i++) {
      const x = random()*w, y = random()*h
      const depth = random()**3
      g.beginPath()
      g.arc(x,y,.36+depth*.7,0,Math.PI*2)
      g.fillStyle = 'rgba(139,207,255,'+(.16+depth*.63)+')'
      g.fill()
    }
  }
  function fallback() {
    scene.classList.remove('live')
    stage.classList.add('unavailable')
  }
  let lastSize
  function init() {
    canvas.createImage = () => new Image()
    canvas.requestAnimationFrame = fn => requestAnimationFrame(fn)
    canvas.cancelAnimationFrame = id => cancelAnimationFrame(id)
    try {
      lastSize = size()
      projection = createProjection(canvas,{...lastSize, animationBpm:rate, tiltDegrees:profile.tiltDegrees,
        waterSrc:'./assets/life.jpg'}, ok => {
          scene.classList.toggle('live',ok)
          stage.classList.toggle('unavailable',!ok)
        })
      if (!document.hidden) projection.start()
    } catch (e) {
      console.warn('使用静态启动图',e)
      fallback()
    }
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    fallback()
    if (projection) projection.dispose()
    projection = null
  })
  canvas.addEventListener('webglcontextrestored',init)
  let resizeHandle
  function resize() {
    cancelAnimationFrame(resizeHandle)
    resizeHandle = requestAnimationFrame(() => {
      stars()
      if (!projection) return
      const next = size()
      if (next.width === lastSize.width && next.height === lastSize.height && next.ratio === lastSize.ratio) return
      if (!next.width || !next.height) return
      endDrag()
      projection.resize(next)
      lastSize = next
    })
  }
  window.addEventListener('resize',resize)
  if (window.ResizeObserver) new ResizeObserver(resize).observe(scene)

  let origin
  stage.addEventListener('pointerdown', e => {
    if (!projection || !e.isPrimary || e.button !== 0) return
    stage.setPointerCapture(e.pointerId)
    origin = { pointerId:e.pointerId, clientX:e.clientX, clientY:e.clientY, scale:Math.max(1,scene.clientWidth*.28) }
  })
  stage.addEventListener('pointermove', e => {
    if (!origin || origin.pointerId !== e.pointerId || !projection) return
    const k = origin.scale
    projection.drag((e.clientX-origin.clientX)/k,(e.clientY-origin.clientY)/k)
    stage.classList.add('used')
  })
  function endDrag(e) {
    if (!origin || (e?.pointerId != null && e.pointerId !== origin.pointerId)) return
    origin = null
    if (projection) projection.drag(null)
  }
  stage.addEventListener('lostpointercapture',endDrag)
  stage.addEventListener('pointercancel',endDrag)
  window.addEventListener('blur',endDrag)
  function motion(event) {
    const g = event.accelerationIncludingGravity
    if (!g || !projection || document.hidden) return
    const angle = (screen.orientation?.angle || window.orientation || 0)*Math.PI/180
    const c = Math.cos(angle), s = Math.sin(angle)
    projection.motion({ x:(g.x*c-g.y*s)/9.81, y:(g.y*c+g.x*s)/9.81, z:g.z/9.81 })
  }
  const Motion = window.DeviceMotionEvent
  if (Motion && window.isSecureContext) {
    const listen = () => window.addEventListener('devicemotion',motion,{passive:true})
    if (typeof Motion.requestPermission === 'function') {
      stage.addEventListener('click',async () => {
        try { if (await Motion.requestPermission() === 'granted') listen() }
        catch { /* Dragging works without sensor access. */ }
      },{once:true})
    } else listen()
  }

  let noticeTimer
  function notify(message) {
    clearTimeout(noticeTimer)
    $('#notice').textContent = message
    noticeTimer = setTimeout(() => { $('#notice').textContent='' },2600)
  }
  const music = $('#music'), sound = $('#sound')
  // Only an explicit mute should disable music for this visit.
  let enabled = true, playing = false
  function readSound() {
    try { enabled = sessionStorage.getItem('mie.muted') !== '1' } catch { /* Private browsing */ }
  }
  readSound()
  music.volume = volumeLevel(profile.musicVolume)
  function audioState() {
    const state = !enabled ? 'muted' : playing ? 'playing' : 'ready'
    sound.dataset.state = state
    sound.title = state === 'playing' ? '静音' : state === 'muted' ? '取消静音' : '轻触播放背景音乐'
    sound.setAttribute('aria-label',sound.title)
  }
  music.addEventListener('playing',() => {
    playing = enabled && !music.paused && !document.hidden
    audioState()
  })
  music.addEventListener('pause',() => {
    if (music.paused) playing = false
    audioState()
  })
  function play() {
    if (!enabled || document.hidden || !music.paused) return
    music.play().then(() => {
      if (!enabled || document.hidden) music.pause()
    }).catch(e => {
      if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') notify('音乐暂时无法播放，点击声波图标重试')
      audioState()
    })
  }
  sound.onclick = () => {
    enabled = !playing
    try { sessionStorage.setItem('mie.muted',enabled ? '0' : '1') } catch {}
    if (enabled) play()
    else {
      playing = false
      music.pause()
    }
    audioState()
  }
  function retryMusic(event) {
    if (!sound.contains(event.target)) play()
  }
  // Attempt playback inside the gesture, before sensor or fullscreen requests.
  for (const type of ['mousedown','touchend','pointerup','click','keydown']) {
    document.addEventListener(type,retryMusic,{capture:true,passive:true})
  }
  document.addEventListener('WeixinJSBridgeReady',play,{once:true})
  audioState()
  play()
  stars()
  init()
  const screenButton = $('#screen')
  screenButton.hidden = !document.fullscreenEnabled
  screenButton.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { notify('当前浏览器暂不支持全屏') }
  }
  document.addEventListener('fullscreenchange',() => {
    screenButton.title = document.fullscreenElement ? '退出全屏' : '进入全屏'
    screenButton.setAttribute('aria-label',screenButton.title)
  })
  function suspend() {
    endDrag()
    clearTimeout(timer)
    music.pause()
    if (projection) projection.stop()
  }
  function resume() {
    if (document.hidden) return
    readSound()
    audioState()
    tick()
    if (projection) projection.start()
    play()
  }
  document.addEventListener('visibilitychange',() => document.hidden ? suspend() : resume())
  window.addEventListener('pagehide',suspend)
  window.addEventListener('pageshow',e => { if (e.persisted) resume() })
})()
