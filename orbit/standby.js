import {routeMask,traffic} from './atlas.js'
import {ease} from './actuators.js'
import {range,shuffleBag} from './rhythm.js'

// Change only the next destination on a dissolve boundary.
function sequence(count,period){
  const pick=range(),draw=shuffleBag(count,pick,0)
  let duration=period*pick(.78,1.27),t=0
  const frame={from:0,to:draw(),blend:0}
  return (dt,request=false)=>{
    // Finish the current dissolve normally. A visitor can shorten the
    // stable hold, never skip a picture or interrupt the selected station.
    if(request)t=Math.max(t,duration-period*.28)
    t+=dt
    if(t>=duration){
      t-=duration
      frame.from=frame.to
      frame.to=draw()
      duration=period*pick(.78,1.27)
    }
    frame.blend=ease(t,duration-period*.28,duration)
    return frame
  }
}

// The full-resolution interactive texture stays bound. Idle images are
// prepared once at half resolution and dissolve without repainting a canvas.
function playlist(panel,maps,period,clock,chart=false){
  const m=panel.getObjectByName('display').material
  const one={value:maps[0]},two={value:maps[1]},mixBy={value:0},idle={value:0}
  m.customProgramCacheKey=()=>chart?'desk-trace':'desk-slides'
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{one,two,mixBy,idle,readTime:clock})
    s.fragmentShader='uniform sampler2D one,two;uniform float mixBy,idle,readTime;\n'+s.fragmentShader.replace(
      '#include <map_fragment>',`
      #include <map_fragment>
      vec3 slide=mix(texture2D(one,vMapUv).rgb,texture2D(two,vMapUv).rgb,mixBy);
      // Let only the coloured ink catch the read light. The selected
      // image, axis labels and recorded values stay perfectly still.
      vec3 ink=diffuseColor.rgb;
      float accent=smoothstep(.29,.62,max(ink.g-ink.r,ink.r-ink.b));
      ${chart?`
        float progress=fract(readTime*.161+.016*sin(readTime*.76))*1.46-.24;
        float dist=(vMapUv.x-progress)*12.;
        float mask=step(.093,vMapUv.x)*step(vMapUv.x,.94)*step(.17,vMapUv.y)*step(vMapUv.y,.75);
        diffuseColor.rgb+=vec3(.44,.67,.76)*accent*mask*exp(-dist*dist);
      `:`
        float edge=step(.823,vMapUv.x)*smoothstep(.58,.86,ink.g)*accent;
        float pass=sin(readTime*1.51+vMapUv.y*6.28);
        diffuseColor.rgb+=vec3(.21,.35,.46)*edge*(.54+.46*pass);
      `}
      diffuseColor.rgb=mix(diffuseColor.rgb,slide,idle);`)
  }
  const advance=sequence(maps.length,period)
  return (dt,opacity,request)=>{
    const {from,to,blend}=advance(dt,request)
    one.value=maps[from]
    two.value=maps[to]
    mixBy.value=blend
    idle.value=opacity
    return 4*blend*(1-blend)*opacity
  }
}
export function standby(album,status,face,panels,clock){
  const photos=playlist(album,panels.photos,5.6,clock)
  const metrics=playlist(status,panels.metrics,7.3,clock,true)
  const arcs={value:routeMask()},weight={value:0},levels={value:new Float32Array(3)}
  const route=sequence(3,4.6)
  const signal=traffic(face)
  face.material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{arcs,weight,levels})
    s.fragmentShader='uniform sampler2D arcs; uniform vec3 levels; uniform float weight;\n'+s.fragmentShader.replace(
      '#include <opaque_fragment>',`
        vec3 legs=texture2D(arcs,vMapUv).rgb;
        float selected=dot(legs,levels);
        outgoingLight=mix(outgoingLight,vec3(.28,.94,1.21),clamp(selected*1.35,0.,1.)*weight*.52);
        #include <opaque_fragment>`)
  }
  let last=''
  return (dt,idle,instant,visit,request)=>{
    signal(dt,instant)
    const arrival=visit!==last?visit:''
    last=visit
    weight.value=instant?0:idle
    const step=dt*weight.value
    const {from,to,blend}=route(step,arrival==='map'||request==='route')
    levels.value.fill(0)
    levels.value[from]=1-blend
    levels.value[to]=blend
    return Math.max(photos(step,weight.value,arrival==='desk'||request==='album'),
      metrics(step,weight.value,request==='chart'))
  }
}
