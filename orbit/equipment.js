import {range,shuffleBag,starts,wander,bursts} from './rhythm.js'
import {ease,trackingAxis,probeLimits as limits} from './actuators.js'
import * as T from './vendor/three.module.min.js'
import {group,mesh,box,ring,disk,glow,panelGlow,lightBars,indicator,metalAA,black,night,blue,ice,paint,texture,TAU} from './hardware.js'
import {milkFill,reservoir} from './fluids.js'
import {consolidate} from './laboratory.js'

const V=(...v)=>new T.Vector3(...v)
// Additional strip lights picked up in the curved joints and brushed fittings.
export function satin(color,roughness,metalness,shine){
  const m=new T.MeshStandardMaterial({color,roughness,metalness})
  m.onBeforeCompile=shader=>{
    shader.uniforms.stripGain={value:shine}
    shader.fragmentShader='uniform float stripGain;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye = normalize(vViewPosition);
      vec3 rr = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      vec3 spec=reflectedLight.directSpecular;
      reflectedLight.directSpecular=spec/(1.+spec*1.74);
      outgoingLight+=reflectedLight.directSpecular-spec;
      ${metalAA}
      float a = atan(rr.x,rr.z);
      vec3 key = vec3(1.,.84,.69)*exp(-pow(abs((a-.24)*7.),2.));
      key+=vec3(.38,.62,1.)*exp(-pow(abs((a+.96)*5.),2.));
      key+=vec3(.61,.76,1.)*exp(-pow(abs((a-1.87)*12.),2.));
      float rail=exp(-pow(abs((rr.y-.56)*10.),2.));
      vec3 strips=key*(1.-.86*abs(rr.y))+.37*vec3(.89,.94,1.)*rail;
      outgoingLight+=stripGain*mix(vec3(.048,.067,.096),strips,resolved);
      outgoingLight+=stripGain*vec3(.082,.147,.268)*pow(1.-clamp(dot(eye,normal),0.,1.),3.);
      #include <opaque_fragment>`)
  }
  return m
}
const shell=satin(0xc6c4c5,.265,.57,.383),ti=satin(0x65707e,.302,.81,.181)
const bright=satin(0xd3d5d6,.236,.84,.578),dark=satin(0x212733,.33,.68,.044)
const recess=new T.MeshStandardMaterial({color:0x060911,roughness:.76})
const blueLight=paint(0x84e2ff),amber=paint(0xffddaf)
const fastener=new T.CylinderGeometry(.007,.007,.004,8)
export function bolt(g,x,y,z){
  mesh(g,fastener,ti,x,y,z).rotation.x=Math.PI/2
}
function light(g,x,y,z,w,mat=ice,color=0x309fff){
  const bars=lightBars(g,[[mat,w,.012,x,y,z+.004]])
  return indicator(bars,panelGlow(g,x,y,z+.007,w*1.9,.083,color,.72))
}
export function drum(parent,x,y,z,r,length,material,angle=0){
  const hub=group(parent,x,y,z)
  hub.rotation.set(Math.PI/2,angle,0,'YXZ')
  disk(hub,material,r,0,length)
  const face=length*.5
  for(const [radius,offset,h,m] of [[.91,.002,.011,bright],[.8,.01,.014,dark],[.61,.019,.014,ti],[.37,.025,.008,black],[.2,.032,.009,shell]]){
    disk(hub,m,r*radius,face+offset,h)
  }
  ring(hub,blue,.47*r,face+.027,.0018)
  disk(hub,ti,.89*r,-face,.009)
  disk(hub,black,.59*r,-face-.006,.007)
  return hub
}
export function strut(parent,a,b,w){
  const start=V(...a),end=V(...b),length=start.distanceTo(end)
  const g=group(parent,...start.lerp(end,.5).toArray())
  g.quaternion.setFromUnitVectors(V(1,0,0),end.sub(V(...a)).normalize())
  box(g,ti,length,w,w*.73,0,0,0,.014)
  box(g,dark,length*.91,w*.73,w*.88,0,0,0,.008)
  for(const side of [-1,1]){
    box(g,shell,length*.92,w*.68,w*.13,0,.01*w,side*.455*w,.006)
    box(g,bright,length*.84,.057*w,w*.11,0,.34*w,side*.448*w)
  }
  if(length>.4){
    for(const x of [-length*.34,length*.34]){
      bolt(g,x,0,.52*w)
      box(g,ti,.009,w*.73,w*.035,x*1.1,0,w*.529)
    }
    box(g,ti,length*.74,.009,.012,0,-w*.411,w*.399)
  }
  return g
}

function housing(g,m,w,h,d,z){
  const r=h/2-.002,u=w/2-r
  const outline=new T.Shape()
  outline.moveTo(-u,-r)
  outline.lineTo(u,-r)
  outline.absarc(u,0,r,-Math.PI/2,Math.PI/2,false)
  outline.lineTo(-u,r)
  outline.absarc(-u,0,r,Math.PI/2,Math.PI*1.5,false)
  const part=new T.ExtrudeGeometry(outline,{depth:d,bevelSegments:3,bevelSize:.002,bevelThickness:.003,curveSegments:20})
  mesh(g,part,m,0,0,z)
}

// Swept fork links and damped pivot bearings seen from the entrance.
const boomMetal=satin(0xc0b7af,.32,.57,.426)
const jointMetal=satin(0x727581,.268,.83,.224)
const lensRim=satin(0x302f36,.31,.77,.092)
function boom(g,a,b,width){
  const start=V(...a),end=V(...b),len=start.distanceTo(end)
  const f=group(g,...start.clone().lerp(end,.5).toArray())
  const x=end.sub(start).normalize()
  const y=V(0,1,0).addScaledVector(x,-x.y).normalize()
  f.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
  box(f,dark,len,width,width*.86,0,0,0,.019)
  for(const side of [-1,1]){
    box(f,boomMetal,len-.044,width*.86,width*.22,0,.003,side*width*.421,.008)
    box(f,bright,len-.106,width*.045,.004,0,width*.397,side*width*.513)
    for(const h of [-1,1]){
      const x=h*(len*.5-.119)
      box(f,ti,.004,width*.825,.003,x,0,width*.528*side)
      mesh(f,fastener,dark,x-h*.028,.002,width*.538*side).rotation.x=Math.PI*.5
    }
  }
}
function hinge(g,p,r,angle){
  const o=group(g,...p)
  o.rotation.set(Math.PI/2,angle,0,'YXZ')
  disk(o,jointMetal,r,0,.166)
  disk(o,dark,r*.984,0,.028)
  for(const side of [-1,1]){
    disk(o,shell,r*1.02,.062*side,.033)
    disk(o,bright,r*.93,.079*side,.013)
    disk(o,dark,r*.82,.087*side,.009)
    disk(o,ti,r*.671,.093*side,.006)
    disk(o,lensRim,r*.546,.097*side,.005)
    disk(o,blue,r*.216,.101*side,.005)
    disk(o,ice,r*.099,.104*side,.002)
  }
}
// A rigid outer sleeve, three overlapping sliding stages and an accordion
// gaiter over the cable loom. Only the folds change pitch during extension.
function telescopicLink(parent,start,end){
  const v=V(...end).sub(V(...start)),rest=v.length()
  const guide=group(parent,...start)
  guide.quaternion.setFromUnitVectors(V(0,1,0),v.normalize())
  const sleeve=group(guide)
  const slide=group(guide),middle=group(guide),carriage=group(guide)
  slide.name='probe-slide'
  carriage.name='probe-wrist'
  for(const [root,r,h,mat] of [[sleeve,.064,.318,boomMetal],[slide,.049,.311,jointMetal],[middle,.038,.322,ti],[carriage,.027,.303,bright]]){
    disk(root,mat,r,h*.5,h)
    for(const y of [.023,h-.038,h-.012])disk(root,dark,r+.004,y,.013)
    disk(root,bright,r+.006,h-.026,.008)
    for(const side of [-1,1]){
      box(root,ti,.011,h-.108,.005,0,h*.5,side*r,.002)
      box(root,dark,.004,h-.135,.002,0,h*.5,side*(r+.003))
    }
    consolidate(root)
  }
  // The sliding rod terminates inside the bearing instead of crossing it.
  const tip=group(parent,...end)
  tip.name='probe-tip'
  const cuff=group(guide)
  disk(cuff,ti,.059,.012,.024)
  disk(cuff,bright,.057,.022,.005)
  disk(cuff,blue,.049,.028,.003)
  const folds=group(guide)
  folds.name='probe-bellows'
  const rows=[new T.Vector2(.055,0)]
  for(let j=0;j<12;j++){
    rows.push(new T.Vector2(.063,(j+.34)/12),new T.Vector2(.063,(j+.55)/12),
      new T.Vector2(.055,(j+1)/12))
  }
  mesh(folds,new T.LatheGeometry(rows,36),lensRim)
  disk(slide,bright,.056,.242,.009)
  return {tip,length:rest,extend(stroke){
    const length=rest+stroke
    // The first stage supports the second at both travel limits.
    const travel=stroke-limits.reach[0]
    slide.position.y=.062+travel/3
    middle.position.y=.127+travel*2/3
    carriage.position.y=length-.311
    cuff.position.y=length-.102
    folds.position.y=slide.position.y+.244
    folds.scale.y=cuff.position.y-folds.position.y
    tip.position.set(...end).addScaledVector(v,stroke)
  }}
}
export function surveillance(g,schedule){
  const A=[2.32,2.628,-1.59],B=[1.534,2.453,-.968],C=[1.15,2.277,-.468]
  const mount=group(g,A[0],2.904,A[2])
  for(const [y,r,h,m] of [[0,.187,.061,black],[-.031,.168,.037,jointMetal],[-.064,.139,.041,boomMetal],
    [-.088,.14,.008,bright],[-.1,.124,.017,dark],[-.117,.112,.022,ti],[-.14,.095,.028,shell],[-.182,.076,.059,jointMetal]]){
    disk(mount,m,r,y,h)
  }
  for(let i=0;i<8;i++){
    const part=group(mount)
    part.rotation.y=i*Math.PI*.25
    box(part,dark,.009,.039,.004,0,-.065,.139)
  }
  box(mount,boomMetal,.117,.132,.103,0,-.256,0,.025)
  consolidate(g)
  const swivel=group(g,A[0],0,A[2])
  swivel.name='camera-boom'
  swivel.userData.articulated=true
  g=group(swivel,-A[0],0,-A[2])
  boom(g,A,B,.089)
  hinge(g,A,.057,.216)
  hinge(g,B,.071,.487)
  consolidate(g)
  const arm=telescopicLink(g,B,C)
  hinge(arm.tip,[0,0,0],.059,.59)
  const base=group(arm.tip)
  disk(base,dark,.054,-.043,.036)
  disk(base,bright,.058,-.061,.012)
  disk(base,ti,.043,-.075,.024)
  consolidate(arm.tip)
  const pan=group(arm.tip,0,-.077,0)
  pan.name='surveillance-pan'
  disk(pan,dark,.051,0,.021)
  box(pan,ti,.133,.04,.101,0,-.018,0,.016)
  for(const side of [-1,1]){
    box(pan,ti,.122,.023,.04,side*.113,-.019,0,.01)
    box(pan,jointMetal,.022,.205,.061,side*.171,-.1095,0,.01)
    drum(pan,side*.1715,-.193,0,.029,.028,jointMetal,side*Math.PI/2)
  }
  const pitch=group(pan,0,-.193,0)
  const head=group(pitch,0,0,.032)
  pitch.name='surveillance-pitch'
  housing(head,lensRim,.264,.122,.024,-.136)
  housing(head,jointMetal,.284,.137,.072,-.112)
  housing(head,dark,.282,.132,.009,-.039)
  housing(head,boomMetal,.285,.137,.147,-.03)
  housing(head,bright,.284,.136,.008,.117)
  housing(head,dark,.267,.12,.009,.125)
  housing(head,recess,.258,.113,.006,.133)
  const glass=new T.MeshPhysicalMaterial({color:0x2a0807,metalness:.096,roughness:.216,clearcoat:.885,clearcoatRoughness:.127})
  const ember=paint(0xc93c26),redPin=paint(0xffe5c7)
  for(const side of [-1,1]){
    const socket=group(head,side*.061,0,.139)
    socket.rotation.x=Math.PI/2
    disk(socket,lensRim,.044,0,.01)
    disk(socket,black,.038,.005,.006)
    ring(socket,jointMetal,.033,.008,.0011)
    mesh(socket,new T.SphereGeometry(.032,40,22),glass,0,.008,0).scale.y=.486
    disk(socket,ember,.0064,.024,.0017)
    disk(socket,redPin,.0033,.025,.001)
    panelGlow(head,side*.061,0,.167,.094,.092,0xff3217,.139)
    const flank=group(head,side*.14,0,.011)
    flank.rotation.y=side*Math.PI/2
    box(flank,ti,.139,.044,.007,0,0,0,.003)
    box(flank,boomMetal,.132,.037,.009,0,0,0,.004)
    for(let j=0;j<4;j++)box(flank,dark,.005,.023,.003,side*(.031+j*.009),0,.005)
    bolt(flank,-side*.044,0,.005)
  }
  head.scale.z=.863
  consolidate(head)
  const pick=range(),zone=shuffleBag(3,pick,1)
  const home=[0,-.661,.237,.056]
  const glance=wander(3.86,true),nod=wander(2.94),travel=wander(5.73)
  const swing=trackingAxis(0,.171,5,.107),reach=trackingAxis(home[3],.163,5,.119)
  let extension=home[3]
  let from=home,to=home,t=0,duration=0,lag=0,wait=pick(.55,1.65)
  function retarget(){
    from=to
    switch(zone()){
      case 0:to=[pick(-.19,-.09),pick(-1.108,-.935),pick(.48,.594),pick(.143,.29)];break
      case 1:to=[pick(.005,.16),pick(-.727,-.465),pick(.22,.376),pick(.262,.404)];break
      case 2:to=[pick(.232,.413),pick(.399,.749),pick(.512,.687),pick(-.139,.018)];break
    }
    t=0
    duration=1.62+Math.abs(to[1]-from[1])*pick(1.74,2.29)
    lag=pick(.1,.23)
    wait=pick(2.1,6.3)
  }
  const slew=trackingAxis(home[1],1.52,8,.363),tilt=trackingAxis(home[2],.86,7,.242)
  const eye=V(),subject=V(),direction=V()
  // The live feed needs a sustained sighting before moving away from a
  // settled composition. Keep the last bearing during brief occlusions.
  let locked='',candidate='',seen=0,hold=0
  const bearing={yaw:home[1],down:home[2]}
  function watch(kind,aim,dt){
    hold=Math.max(0,hold-dt)
    if(!locked){
      locked=kind
      Object.assign(bearing,aim)
    }
    if(kind!==candidate){candidate=kind;seen=0}
    seen+=dt
    const arc=Math.abs(aim.yaw-pan.rotation.y)
    if(locked!==kind&&hold===0&&seen>.46+.22*arc){
      hold=Math.min(5.4,1.55+arc/.363)
      locked=kind
    }
    if(locked===kind){
      const gain=1-Math.exp(-dt*(kind==='bottle'?2.1:4.1))
      bearing.yaw+=(aim.yaw-bearing.yaw)*gain
      bearing.down+=(aim.down-bearing.down)*gain
    }
    return bearing
  }
  const envelopes=[[0,.82,1.33],[.82,1.87,.856],[1.87,3,.52]]
  let following='',linger=0,flyby=false,job=false,followJob=false
  // Conservative sight obstruction for the suspended cot. Sample the
  // segment in the bed's local frame at the height of its opaque shell.
  function beneathCot(car){
    const c=Math.cos(.612),s=Math.sin(.612)
    for(const y of [.79,1,1.19]){
      const t=(eye.y-y)/(eye.y-.205)
      const x=eye.x+(car.x-eye.x)*t-2.353,z=eye.z+(car.z-eye.z)*t+.664
      if(((x*c-z*s)/1.067)**2+((x*s+z*c)/.47)**2<1)return true
    }
    return false
  }
  function sight(point){
    direction.subVectors(point,eye)
    const {x,y,z}=direction
    const horizontal=Math.hypot(x,z)
    const yaw=Math.atan2(x,z)-swivel.rotation.y
    const down=Math.atan2(-y,horizontal)
    if(Math.abs(yaw)>limits.pan||down>limits.down||down<limits.up)return false
    // Closest approach of the sightline to the island, with separate
    // envelopes for the deck, vessel and pipe bundle.
    const closest=-(eye.x*x+eye.z*z)/(horizontal*horizontal)
    for(const [bottom,top,r] of envelopes){
      if(Math.max(eye.y,point.y)<bottom||Math.min(eye.y,point.y)>top)continue
      const a=y?(bottom-eye.y)/y:0,b=y?(top-eye.y)/y:1
      const u=T.MathUtils.clamp(closest,Math.max(0,Math.min(a,b)),Math.min(1,Math.max(a,b)))
      if(Math.hypot(eye.x+u*x,eye.z+u*z)<r)return false
    }
    return {yaw,down}
  }
  return (dt,idle,focus,instant,rover,milk,pad,monitor=false,manual,time=0,desk=null)=>{
    if(instant){
      from=to=home
      t=duration=0
      wait=1
      following=''
      flyby=job=followJob=false
      linger=0
    }else if(!following&&idle&&!monitor){
      if(t<duration)t=Math.min(duration,t+dt)
      else if((wait-=dt)<=0&&schedule.claim(.88))retarget()
    }
    const u=duration?t/duration:1
    const axis=(i,a,b)=>from[i]+(to[i]-from[i])*ease(u,a,b)
    // Keep the sight bearing independent of arm travel. Move the shoulder
    // and carriage before solving the ray from the new optical centre.
    const step=manual?manual.dt:dt
    const driveArm=monitor&&manual
    const watching=monitor?locked:desk&&!pad?'desk':following
    const roverAngle=Math.atan2(rover.position.z,rover.position.x)
    const target=watching==='rover'?[.095+.214*Math.sin(roverAngle),.185+.155*Math.cos(roverAngle)]:
      (watching==='bottle'||watching==='warmer')?[-.156,.264]:watching==='cradle'||watching==='bed'?[.316,.035]:
      watching==='desk'?[-.168,-.048]:watching==='pod'?[.202,.129]:[axis(0,0,.84),axis(3,.09,1)]
    const az=driveArm?manual.swing:target[0],stroke=driveArm?manual.reach:target[1]
    const shoulder=swing(az??swivel.rotation.y,step,instant,monitor,!!manual)
    const slide=reach(stroke??extension,step,instant,monitor,!!manual)
    const inspect=instant?0:focus
    const advance=inspect*travel(time)
    swivel.rotation.y=T.MathUtils.clamp(shoulder,...limits.swing)*(1-focus)+.079*focus+.016*advance
    extension=T.MathUtils.clamp(slide,...limits.reach)*(1-focus)+.024*advance
    arm.extend(extension)
    pan.userData.length=arm.length+extension
    pan.userData.reach=extension
    pan.userData.swing=swivel.rotation.y
    pitch.getWorldPosition(eye)
    let aim=null,kind=''
    if(monitor&&manual){
      aim=manual
      kind='manual'
    }else if(!instant&&focus<.001){
      if(pad){
        aim=sight(pad.getWorldPosition(subject))
        if(aim)kind='cradle'
      }else if(idle&&desk&&!monitor){
        // The console blocks the floor at the desk. Prefer the vehicle
        // while visible, then hold on the actual raised display.
        if(following!=='desk')aim=sight(subject.copy(rover.position).setY(.205))
        if(aim)kind='rover'
        else{
          aim=sight(desk.getWorldPosition(subject))
          if(aim)kind='desk'
        }
      }else if(idle){
        if(milk.working&&!job)followJob=pick()<.76
        job=milk.working
        const sheltered=beneathCot(rover.position)
        const tracked=monitor&&!sheltered&&sight(subject.copy(rover.position).setY(.205))
        if(tracked&&Math.abs(tracked.yaw-pan.rotation.y)<3.55){
          aim=tracked
          kind='rover'
        }else if(job&&(monitor||followJob)&&!(monitor&&sheltered&&pan.rotation.y>-.48)){
          // Don't swing across the entire room for a brief job while
          // the car passes under the bed next to the camera.
          aim=sight(milk.tracked.getWorldPosition(subject))
          if(aim)kind=milk.warming?'warmer':'bottle'
        }
        if(!aim&&monitor){
          // Keep a stable observation subject when the rover goes behind
          // the vessel. Resume tracking only on a clear line of sight.
          if(sheltered){
            kind='bed'
            aim=sight(subject.set(2.35,1.05,-.68))
          }else{
            kind='pod'
            direction.set(-eye.x,1.18-eye.y,-eye.z)
            aim={yaw:Math.atan2(direction.x,direction.z)-swivel.rotation.y,
              down:Math.atan2(-direction.y,Math.hypot(direction.x,direction.z))}
          }
        }
        if(!aim&&!monitor){
          const target=!sheltered&&sight(subject.copy(rover.position).setY(.205))
          if(!target)flyby=false
          // Decide once per pass. Skip short sightings across the pan stop.
          if(target&&!flyby){
            flyby=true
            linger=pick()<.8&&Math.abs(target.yaw-pan.rotation.y)<3.55?pick(4.7,8.2):0
          }
          if(target&&linger>0){aim=target;kind='rover';linger-=dt}
        }
      }
    }
    if(monitor&&aim&&!manual){
      aim=watch(kind,aim,dt)
      kind=locked
    }else{
      locked=candidate=''
      hold=seen=0
    }
    if(following&&!kind){
      // Resume from the joint's current bearing without jumping back
      // to the interrupted sweep. The next scan chooses a fresh zone.
      from=to=[swivel.rotation.y,T.MathUtils.clamp(pan.rotation.y,-1.1,.75),T.MathUtils.clamp(pitch.rotation.x,.22,.68),extension]
      duration=t=0
      wait=pick(.55,1.43)
    }
    following=kind
    // Limit the physical joints themselves so the rendered head and
    // the optical feed remain aligned, even while retargeting.
    const yaw=T.MathUtils.clamp(slew(aim?aim.yaw:axis(1,.036,.958),step,instant,monitor,!!manual),-limits.pan,limits.pan)
    const down=T.MathUtils.clamp(tilt(aim?aim.down:axis(2,lag,1),step,instant,monitor,!!manual),limits.up,limits.down)
    pan.rotation.y=yaw*(1-focus)-.079*focus+.194*inspect*glance(time)
    pitch.rotation.x=down*(1-focus)+.27*focus+.091*inspect*nod(time)
    // Label the visible subject only once it is inside the feed, rather
    // than announcing the next task while the lens is still turning.
    const margin=pan.userData.subject===kind?.39:.24
    const turning=monitor&&aim&&Math.hypot(aim.yaw-yaw,aim.down-down)>margin
    pan.userData.subject=manual?'manual':turning?'':kind
  }
}

function vial(g,x,y,z,r=.047){
  const jar=group(g,x,y,z)
  const profile=[[0,0],[.81,0],[.96,.06],[1,.22],[1,2.09],[.96,2.28],[.74,2.47],[.61,2.53],[.61,2.84],[0,2.84]]
  mesh(jar,new T.LatheGeometry(profile.map(([u,v])=>new T.Vector2(u*r,v*r)),40),jacket).name='vial-glass'
  disk(jar,ti,r*.72,2.82*r,.35*r)
  disk(jar,bright,r*.78,3.02*r,.17*r)
  ring(jar,bright,r*.707,2.64*r,.002)
  disk(jar,night,r*.92,0,.004)
  const scale=group(jar)
  scale.rotation.y=-.91
  for(let j=0;j<5;j++)box(scale,ti,j%2?.006:.011,.0012,.001,0,(.52+j*.32)*r,r)
  return jar
}
// Optical jacket, graduated level marks and separate fluid meniscus.
const jacket=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec3 n,v;varying vec2 st;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;st=uv;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec3 n,v;varying vec2 st;
    void main(){
      vec3 normal=normalize(n),ray=normalize(v);
      float d=abs(dot(normal,ray));
      vec3 r=reflect(-ray,normal);
      float width=19.*inversesqrt(1.+72.*pow(fwidth(r.x),2.));
      float key=exp(-pow(abs(r.x-.74)*width,2.))*(.2+.8*st.y)*(width/19.);
      float edge=pow(1.-d,2.);
      gl_FragColor=vec4(vec3(.37,.69,1.)*(.36+.63*key),.045+.48*edge+.46*key);
    }`
})
// The fine graduation marks are one mip-filtered print on each vial.
const marks=texture(64,512,c=>{
  c.fillStyle='#b0dfff'
  for(let j=0;j<8;j++)c.fillRect(j%3?18:8,30+64*(7-j),j%3?28:48,4.5)
})
const scaleMarks=new T.MeshBasicMaterial({map:marks,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
function cartridge(frame,x,level,id,clock){
  const g=group(frame,x,1.944,.153)
  box(g,dark,.18,.714,.073,0,0,-.099,.024)
  for(const side of [-1,1]){
    const end=group(g,0,.147*side,0)
    if(side<0)end.rotation.x=Math.PI
    for(const [y,r,h,m] of [[.008,.083,.032,ti],[.02,.087,.01,bright],[.033,.074,.021,dark],[.064,.056,.047,shell],[.09,.075,.028,ti],[.109,.078,.019,bright]]){
      disk(end,m,r,y,h)
    }
    disk(end,ti,.036,.155,.105)
    disk(end,dark,.058,.19,.031)
    disk(end,bright,.053,.178,.009)
    ring(end,dark,.056,.05,.003)
  }
  const cover=mesh(g,new T.CylinderGeometry(.076,.076,.287,48,1,true),jacket)
  cover.renderOrder=5
  const h=.278*level
  reservoir(g,h,id,clock)
  disk(g,blueLight,.068,-.137,.005)
  glow(g,0,-.124,.068,.178,.115,0x139bff,.92)
  mesh(g,new T.PlaneGeometry(.028,.224),scaleMarks,-.039,-.004,.068).renderOrder=6
  box(g,ti,.169,.147,.154,0,-.276,-.011,.025)
  box(g,dark,.151,.122,.039,0,-.271,.055,.017)
  light(g,0,-.26,.077,.029,blueLight)
}

function bottleWarmer(rack){
  const tap=group(rack,.26,1.076,.139)
  tap.name='bottle-warmer'
  tap.userData.articulated=true
  box(tap,ti,.284,.6,.143,0,0,-.006,.033)
  box(tap,recess,.257,.562,.128,0,.002,.022,.027)
  const nozzle=group(tap,0,0,.149)
  disk(nozzle,ti,.108,.19,.177)
  disk(nozzle,black,.104,.251,.05)
  ring(nozzle,dark,.107,.135,.0029)
  ring(nozzle,shell,.106,.238,.003)
  disk(nozzle,bright,.11,.112,.016)
  disk(nozzle,black,.062,.096,.019)
  disk(nozzle,shell,.019,.076,.032)
  disk(nozzle,amber,.017,.056,.006)
  disk(nozzle,ti,.108,-.226,.053)
  disk(nozzle,dark,.094,-.196,.009)
  const coil=paint(0x85542f)
  ring(nozzle,coil,.078,-.189,.004)
  const halo=glow(nozzle,0,-.153,.065,.23,.235,0xffb367,.21)
  // The fill indicator wraps the front of the pedestal, below the jar.
  const arc=r=>new T.CylinderGeometry(r,r,.012,60,1,true,-1.16,2.32)
  mesh(nozzle,arc(.109),recess,0,-.225,0)
  const strip=mesh(nozzle,arc(.1098),paint(0xffb053),0,-.225,0)
  const dim=new T.Color(0x85542f),lit=new T.Color(1.85,.72,.21)
  return {tap,nozzle,update(power,progress){
    coil.color.copy(dim).lerp(lit,power)
    halo.material.opacity=.21+.58*power
    strip.visible=power>.005
    strip.geometry.setDrawRange(0,6*Math.round(60*progress))
  }}
}

export function storageRack(hall,clock,schedule=starts()){
  const rack=group(hall,-1.765,0,-2.635)
  const w=.92
  box(rack,recess,w,2.199,.282,0,1.415,-.042,.044)
  for(const side of [-1,1]){
    box(rack,ti,.048,2.176,.351,.441*side,1.394,-.017,.014)
    box(rack,dark,.062,2.141,.201,.44*side,1.396,.056,.013)
  }
  // Deeply recessed upper bay. The three reservoirs terminate at both headers.
  box(rack,recess,.843,.736,.086,0,1.943,.054,.021)
  box(rack,black,.792,.708,.054,0,1.943,.076,.022)
  box(rack,ti,.857,.143,.333,0,2.393,.018,.026)
  box(rack,dark,.865,.111,.086,0,2.398,.151,.013)
  const headers=[],levels=[wander(2.9),wander(3.4),wander(3.8)],sample=bursts(3.65)
  for(const [index,x] of [-.228,0,.228].entries()){
    cartridge(rack,x,[.91,.84,.965][index],index,clock)
    headers.push(light(rack,x,2.387,.196,.121))
    box(rack,dark,.141,.046,.058,x,2.32,.121,.006)
  }
  box(rack,ti,w,.045,.328,0,1.563,.031,.011)
  box(rack,dark,.861,.05,.288,0,1.519,.053,.01)
  box(rack,ti,.84,.151,.282,0,1.434,.069,.018)
  const screenTexture=texture(384,96,(c,W,H)=>{
    c.fillStyle='#040c14';c.fillRect(0,0,W,H)
    c.shadowColor='#008bfa';c.shadowBlur=10
    c.fillStyle='#70e4ff';c.textAlign='center';c.font='57px Consolas';c.fillText('4.0 °C',W*.55,68)
    for(let i=0;i<6;i++){
      c.translate(56,48);c.rotate(TAU/6);c.translate(-56,-48)
      c.fillRect(54,26,4,22);c.fillRect(48,31,16,3)
    }
  })
  box(rack,dark,.444,.12,.043,-.147,1.44,.213,.021)
  mesh(rack,new T.PlaneGeometry(.381,.088),new T.MeshBasicMaterial({map:screenTexture}),-.146,1.44,.236)
  const coolant=light(rack,.266,1.445,.217,.071)
  // Chilled shelves and smoked double glazing.
  const fridge=group(rack,-.149,1.078,.098)
  box(fridge,shell,.469,.586,.189,0,0,.023,.021)
  box(fridge,black,.446,.564,.12,0,0,.051,.018)
  box(fridge,dark,.413,.53,.039,0,0,.104,.013)
  for(const side of [-1,1]){
    box(fridge,ti,.025,.56,.182,side*.218,0,.099,.007)
    box(fridge,blue,.004,.524,.004,side*.203,0,.163)
  }
  for(const y of [-.25,.008,.26]){
    box(fridge,ti,.434,.018,.197,0,y,.154,.006)
    box(fridge,shell,.427,.009,.009,0,y+.003,.255,.003)
    panelGlow(fridge,0,y-.006,.261,.401,.075,0x77ccff,.47)
  }
  const pane=new T.MeshPhysicalMaterial({color:0x5585ad,roughness:.16,transparent:true,opacity:.156,metalness:.35,depthWrite:false})
  for(const x of [-.222,.222])box(fridge,ti,.019,.569,.118,x,0,.201,.006)
  for(const y of [-.28,.28])box(fridge,ti,.461,.022,.117,0,y,.201,.006)
  for(const side of [-1,1]){
    box(fridge,dark,.018,.121,.028,-.228,side*.177,.257,.004)
    box(fridge,shell,.021,.085,.027,-.229,side*.177,.264,.005)
    for(const x of [-.393,.384])bolt(rack,x,1.441+.047*side,.213)
  }
  for(const s of [-1,1])box(fridge,dark,.013,.54,.038,s*.214,0,.279,.005)
  box(rack,ti,.855,.052,.433,0,.764,.06,.012)
  box(rack,black,.861,.32,.413,0,.567,.06,.026)
  box(rack,ti,.838,.27,.091,0,.565,.231,.018)
  box(rack,dark,.543,.038,.018,-.107,.644,.278,.006)
  for(let i=0;i<8;i++)box(rack,night,.111,.006,.017,.286,.474+.022*i,.278)
  for(const x of [-.39,.39])for(const y of [.46,.674])bolt(rack,x,y,.279)
  // A vertical slide and a pair of offset links face a telescopic tool.
  // Work in rack metres, with +Z towards the aisle.
  const rail=group(rack,.624,1.623,.294)
  box(rail,black,.172,1.54,.58,0,0,-.312,.035)
  box(rail,ti,.161,1.508,.077,0,0,-.006,.019)
  for(const s of [-1,1]){
    disk(rail,bright,.014,0,1.34).position.set(s*.054,0,.053)
    box(rail,dark,.164,.097,.117,0,s*.699,.036,.016)
    box(rail,shell,.126,.048,.021,0,s*.699,.093,.008)
  }
  disk(rail,ti,.017,0,1.35).position.z=.047
  consolidate(rack)
  const warmer=bottleWarmer(rack)
  // Opposed sliding panes run on different tracks. Open only the pane in
  // front of the selected row. The other remains above/below the opening.
  const doors=[.298,.277].map((z,row)=>{
    const door=group(fridge,0,row?-.127:.136,z)
    door.name='chiller-door'
    door.userData.articulated=true
    mesh(door,new T.PlaneGeometry(.402,.235),pane)
    for(const s of [-1,1]){
      box(door,ti,.409,.018,.016,0,s*.119,0,.004)
      box(door,bright,.009,.234,.012,.201*s,0,0,.003)
    }
    lightBars(door,[[blueLight,.076,.003,0,row?-.119:.119,.010]])
    return door
  })
  const slide=group(rail)
  slide.userData.articulated=true
  slide.name='bottle-carriage'
  box(slide,dark,.17,.194,.101,0,0,.063,.021)
  box(slide,shell,.151,.16,.055,0,0,.104,.013)
  for(const s of [-1,1])box(slide,ti,.032,.193,.062,s*.055,0,.048,.009)
  drum(slide,0,0,.213,.066,.194,ti)
  const shoulder=group(slide,0,0,.316)
  const l1=.437,l2=.401
  strut(shoulder,[0,0,0],[-l1,0,0],.074)
  drum(shoulder,-l1,0,.04,.052,.113,ti)
  const elbow=group(shoulder,-l1,0,.084)
  strut(elbow,[0,0,0],[-l2,0,0],.055)
  drum(elbow,-l2,0,.029,.043,.098,dark)
  const wrist=group(elbow,-l2,0,.092)
  shoulder.name='bottle-shoulder'
  elbow.name='bottle-elbow'
  wrist.name='bottle-wrist'
  // Offset the wrist to leave the front of the bottle visible. The nested
  // Z sleeves enter only after the selected pane has cleared the opening.
  const sleeves=[]
  for(let i=0;i<3;i++){
    const r=.033-.006*i
    const barrel=group(wrist)
    barrel.rotation.x=Math.PI/2
    disk(barrel,[ti,bright,dark][i],r,0,.146)
    ring(barrel,bright,r,-.068,.002)
    sleeves.push(barrel)
  }
  const grip=group(wrist)
  grip.name='bottle-holder'
  const ox=.116,oy=.112
  box(grip,shell,.04,.144,.047,ox,.06,.14,.013)
  box(grip,ti,.277,.042,.037,.03,0,.14,.01)
  box(grip,dark,.181,.016,.009,0,0,.159,.004)
  const jaws=[-1,1].map(side=>{
    const finger=group(grip)
    box(finger,bright,.010,.035,.17,side*.006,0,.062,.006)
    box(finger,black,.007,.032,.048,0,0,0,.003)
    box(finger,shell,.022,.052,.039,side*.004,0,.141,.008)
    bolt(finger,side*.005,0,.163)
    return finger
  })
  // The same jar changes parent at contact and at set-down. Never duplicate
  // it or interpolate it through the end effector.
  const jars=Array.from({length:6},(_,i)=>{
    const jar=vial(fridge,(i%3-1)*.125,i<3?.01905:-.23895,.196,.046)
    jar.name='transfer-bottle'
    jar.userData.articulated=true
    jar.userData.slot=i
    const label=texture(128,64,ctx=>{
      ctx.fillStyle='#263f54';ctx.fillRect(0,0,128,64)
      ctx.font='bold 45px Consolas';ctx.textAlign='center';ctx.fillStyle='#dbeffc'
      ctx.fillText((i<3?'A':'B')+(i%3+1),64,48)
    })
    mesh(jar,new T.CylinderGeometry(.0464,.0464,.021,24,1,true,-.54,1.08),new T.MeshBasicMaterial({map:label}),0,.058,0)
    consolidate(jar)
    return jar
  })
  const liquid=jars.map((jar,i)=>milkFill(jar,.046,i))
  let previousPose=0
  const origins=jars.map(jar=>jar.position.clone())
  const picks=origins.map(o=>o.clone().add(fridge.position).add(V(0,.062,0)))
  const rest=V(.263,1.475,.479),mix=V(.149,1.429,.479)
  // Rack coordinates for the grip centre. Include the foot below the
  // bottle origin and leave room to clear the raised ring on insertion.
  const foot=-.1915+.0022
  const seat=warmer.tap.position.clone().add(warmer.nozzle.position).add(V(0,foot+.062,0))
  const clear=seat.clone().setZ(rest.z),standby=V(.069,1.236,rest.z)
  const approach=seat.clone().setY(seat.y+.031)
  const aisle=approach.clone().setZ(rest.z),position=V()
  const random=range(),next=shuffleBag(jars.length,random)
  const parking=[rest.clone(),V(-.106,1.049,rest.z),V(.274,1.199,rest.z),
    V(-.119,1.577,rest.z),V(.051,1.335,rest.z)]
  const park=shuffleBag(parking.length,random,0)
  const origin=rest.clone(),destination=rest.clone()
  let parked=0,delay=0,span=0
  function relocate(){
    origin.copy(rest)
    destination.copy(parking[park()])
    destination.y+=random(-.028,.028)
    span=1.32+origin.distanceTo(destination)*1.84
    delay=random(.52,1.41)
    parked=0
  }
  const transfer=6.14
  let retry=false,cycle=-1,wait=random(3.4,5.8),slot=0,speed=1,swing=.285,turns=2
  let extra=0,skip=0,heated=null,held=null
  function launch(preferred,manual,warm=false){
    if(cycle>=0||!schedule.claim(1.7,manual))return
    if(!retry){
      slot=next(preferred)
      const heat=warm||(!manual&&skip===0)
      extra=heat?2*transfer+random(2.1,4.2):0
      if(heat)skip=random()<.52?1:2
      else if(!manual)skip--
    }
    retry=false
    speed=random(.88,1.055)
    turns=random()<.65?2:2.5
    swing=random(.195,.285)*(random()<.5?-1:1)
    cycle=0
  }
  function moveTool({x,y,z},tilt,grasp){
    const c=Math.cos(tilt),s=Math.sin(tilt)
    // Two-link IK for the offset wrist. Compensate wrist rotation so that
    // the bottle oscillates about its centre, not around the carriage.
    const wx=x+ox*c-oy*s,wy=y+oy*c+ox*s
    const railY=wy+.146
    slide.position.y=railY-rail.position.y
    const dx=rail.position.x-wx,dy=railY-wy
    const bend=Math.acos(T.MathUtils.clamp((dx*dx+dy*dy-l1*l1-l2*l2)/(2*l1*l2),-1,1))
    shoulder.rotation.z=Math.atan2(dy,dx)-Math.atan2(l2*Math.sin(bend),l1+l2*Math.cos(bend))
    elbow.rotation.z=bend
    wrist.rotation.z=tilt-bend-shoulder.rotation.z
    const toolZ=z-(rail.position.z+shoulder.position.z+elbow.position.z+wrist.position.z)
    grip.position.set(-ox,-oy,toolZ)
    sleeves.forEach((barrel,i)=>barrel.position.z=-.073+(toolZ+.286)*i/2)
    jaws.forEach((finger,i)=>finger.position.x=(2*i-1)*(.0555-.00595*grasp))
  }
  function putBack(jar){
    fridge.add(jar)
    jar.position.copy(origins[jar.userData.slot])
  }
  function pose(time,index=slot,amplitude=swing,waves=turns,extension=0,dt=time-previousPose){
    const pick=picks[index],jar=jars[index]
    // Insert a reversible placement between shaking and returning. Both
    // ends meet at the same upright pose clear of the door and the hood.
    const elapsed=T.MathUtils.clamp(time-8.76,0,extension)
    const t=time-elapsed,leg=Math.min(elapsed,extension-elapsed)
    const gate=ease(t,0,1.55)-ease(t,14.3,15.9)-ease(leg,.16,1.76)
    coolant(.45+gate*.83)
    doors[0].position.y=.136-(index<3?.263*gate:0)
    doors[1].position.y=-.127+(index>=3?.263*gate:0)
    const dock=ease(t,.2,2.46)-ease(t,13.48,15.78)
    const reach=ease(t,2.58,3.83)-ease(t,12.08,13.34)
    const grasp=ease(t,3.95,4.48)-ease(t,11.44,11.98)-ease(leg,3.39,3.79)
    const lift=ease(t,4.61,5.14)-ease(t,10.79,11.31)
    const draw=ease(t,5.21,6.32)-ease(t,9.57,10.69)
    const raise=ease(t,6.34,7.31)-ease(t,8.76,9.55)
    const phase=T.MathUtils.clamp((t-7.31)/1.45,0,1)
    const envelope=ease(phase,0,.23)-ease(phase,.77,1)
    const tilt=amplitude*envelope*Math.sin(phase*TAU*waves)
    position.lerpVectors(rest,pick,dock)
    position.y+=.032*lift
    position.z=rest.z+(pick.z-rest.z)*(reach-draw)
    position.lerp(mix,raise)
    if(leg>0){
      position.lerp(aisle,ease(leg,0,1.57))
        .lerp(approach,ease(leg,1.64,2.73))
        .lerp(seat,ease(leg,2.8,3.3))
        .lerp(clear,ease(leg,3.9,4.95))
        .lerp(standby,ease(leg,5.04,transfer))
    }
    moveTool(position,tilt,grasp)
    const onBase=leg>=3.39
    const carry=t>=4.48&&t<11.44&&!onBase
    // Only change parent at contact. Never create a copy for the heater.
    if(held&&held!==jar)putBack(held)
    if(heated&&heated!==jar)putBack(heated)
    if(onBase&&heated!==jar){
      warmer.nozzle.add(jar)
      jar.position.set(0,foot,0)
    }else if(carry&&held!==jar){
      grip.add(jar)
      jar.position.set(0,-.062,0)
    }else if(!onBase&&!carry&&(held===jar||heated===jar))putBack(jar)
    // Use the real frame interval even when the arm programme changes speed.
    liquid[index](time===0||dt<0||dt>.2?-1:dt,carry,tilt,position)
    previousPose=time
    held=carry?jar:null
    heated=onBase?jar:null
    warmer.update(ease(leg,4.2,5.12),extension?ease(elapsed,4.2,extension-5.12):0)
  }
  function update(dt,idle,instant,checkIn=0){
    for(let i=0;i<headers.length;i++){
      const t=clock.value
      const check=instant?0:sample(t-i*.195)
      headers[i](.71+.165*levels[i](t)+.33*check+.23*checkIn+(cycle>=0&&i===slot%3?.12:0))
    }
    if(instant){
      if(cycle>=0){retry=true;wait=1.2}
      cycle=-1
      rest.copy(parking[0])
      pose(0)
      span=0
      return
    }
    if(cycle<0&&idle&&dt>0){
      if(!span)relocate()
      parked+=dt
      rest.lerpVectors(origin,destination,ease(parked,delay,delay+span))
      moveTool(rest,0,0)
      wait-=dt
      if(parked>=delay+span){
        if(wait<=0)launch(-1,false)
        else if(wait>2.8)relocate()
      }
    }
    if(cycle<0)return
    cycle+=dt*speed
    pose(cycle,slot,swing,turns,extra,dt)
    if(cycle>=16+extra){
      cycle=-1
      span=0
      wait=random(4.5,12)
    }
  }
  pose(0)
  return {slide,doors,jars,pose,update,grip,heater:warmer.tap,
    // Shorten only the idle wait. The same docking, pickup and heating
    // logic still owns the gripper and must finish the current movement.
    requestCheck(){
      if(cycle<0&&!retry)wait=Math.min(wait,1.05)
    },
    get working(){return cycle>2.37&&cycle<13.39+extra},
    get warming(){return !!heated},
    get tracked(){return heated||grip},
    start:(preferred,warm=false)=>launch(preferred,true,warm)}
}
