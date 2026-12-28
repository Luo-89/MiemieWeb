import * as T from './vendor/three.module.min.js'
import {wander,bursts} from './rhythm.js'
import {roverScale} from './driving.js'
import {group,mesh,box,disk,ring,black,night,steel,blue,ice,panelGlow,lightBars,indicator,paint,texture,TAU} from './hardware.js'
import {consolidate} from './laboratory.js'
import {bolt,drum,strut} from './equipment.js'

const graphite=new T.MeshStandardMaterial({color:0x192332,metalness:.23,roughness:.65})
const obsidian=new T.MeshPhysicalMaterial({color:0x08111d,metalness:.49,roughness:.19,clearcoat:.8})
const azure=paint(0x198adb),pin=paint(0xd6f4ff)
// Thin strip sources and the bright window return on machined surfaces.
// Projected coordinates stay in the room as the visitor moves.
function finish(color,roughness,metalness,gain,mobile=false,scanner=null){
  const m=new T.MeshStandardMaterial({color,roughness,metalness})
  if(mobile)m.defines={...m.defines,ROVER_SHELL:1}
  if(scanner)m.defines.RANGE_STRIP=1
  m.onBeforeCompile=s=>{
    if(scanner)s.uniforms.scanner=scanner
    s.uniforms.gain={value:gain}
    s.vertexShader='varying vec3 P,part;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n part=position;P=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader='varying vec3 P,part; uniform vec3 scanner; uniform float gain; float band(float u){return exp(-u*u);}\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      vec3 r=reflect(normalize(P-cameraPosition),n);
      float a=atan(r.x,r.z);
      vec3 key=vec3(1.,.835,.703),fill=vec3(.32,.597,1.);
      float hot=band((a+.21)*9.)+.46*band((a-1.47)*14.)+.48*band((a+2.21)*7.);
      vec3 cards=(key*hot+fill*(band((a+1.07)*11.)+.64*band((a-2.65)*9.)))*band(r.y*1.58);
      cards+=vec3(.68,.8,1.)*.54*band((r.y-.68)*12.);
      float hatch=band((P.x+2.89)*2.1)*band((P.z+1.79)*1.26);
      float cold=band((P.x+2.51+1.06*(P.y-.68))*4.)*.69+.31;
      float top=smoothstep(.77,1.,n.y);
      #ifdef ROVER_SHELL
      // Fixed response on the entire moving shell. Only the local light
      // footprints vary in world space. The brushed finish rides with it.
      float reflection=band((P.x-2.274+.307*(P.z-.208))*9.2);
      vec3 highlight=key*(1.05*reflection*band((P.z-.302)*3.9)+.29*band(length(P.xz-vec2(2.36,.064))*4.));
      highlight+=fill*(.042+.27*band((P.x-2.026)*17.)+.32*hatch+.18*cold);
      vec3 slope=fwidth(n);
      float resolved=1./(1.+42.*dot(slope,slope));
      vec3 localCards=mix(mix(vec3(.065,.079,.102),cards,resolved),highlight,top);
      vec3 response=.654*outgoingLight/(1.+(.36+3.*(1.-resolved))*outgoingLight)+gain*.918*localCards;
      vec2 grainUV=part.xy+vec2(.42,.17)*part.z;
      #else
      // Integrate the narrow light cards over the reflected pixel cone.
      // On an unresolved bevel keep a broad satin return instead of a
      // sequence of full-intensity, single-pixel mirror glints.
      float cone=length(fwidth(n));
      float resolved=1./(1.+62.*cone*cone);
      float blend=1.-resolved;
      float tint=.15+.84*sqrt(diffuseColor.g);
      float wash=.53+.34*n.y+.23*hatch+.55*band((P.y-.716)*12.);
      vec3 soft=vec3(.086,.101,.135)*tint*wash;
      cards=mix(soft,cards,resolved);
      vec3 spec=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
      vec3 stable=spec/(1.+spec*(.64+5.2*blend));
      vec3 base=outgoingLight-spec+mix(stable,soft*metalnessFactor,.57*blend);
      vec3 deskLight=fill*(hatch*.46+cold*.28)+key*.6*band((P.x+2.304)*14.);
      deskLight+=key*.684*band((P.x+2.64)*10.)*band((P.y-.817)*18.);
      deskLight+=fill*.828*band((P.x+3.31)*12.)*band((P.y-.817)*18.);
      vec3 deskCards=mix(cards,deskLight,top);
      deskCards+=vec3(.53,.69,1.)*.71*band((P.x+2.92)*12.)*band((P.z+1.354)*7.)*band((P.y-.763)*11.);
      float upper=band((P.y-1.164)*21.)*.74+band((P.y-.703)*43.)*.56;
      vec3 frost=vec3(.33,.588,1.)*upper*band((P.x+2.05)*2.1);
      vec3 desk=base+frost*(.089+.203*smoothstep(.0,.68,n.y));
      float shoulder=band((P.x+2.052)*6.8)*band((P.y-1.149)*13.)*band((P.z+.647)*5.);
      float rimLight=pow(1.-clamp(dot(normalize(cameraPosition-P),n),0.,1.),1.69);
      desk+=vec3(.38,.586,1.)*shoulder*(.063+rimLight*.81);
      desk+=vec3(.19,.328,.65)*band((P.y-.521)*26.)*band((P.x+2.54)*10.)*.158;

      vec3 response=desk*.743+gain*deskCards;
      vec2 grainUV=P.xy;
      #endif
      vec2 brush=grainUV*vec2(21.,832.);
      float grain=fract(sin(dot(floor(brush),vec2(37.237,71.3)))*19482.);
      grain=mix(grain,.5,smoothstep(.35,1.2,length(fwidth(brush))));
      float occlusion=.57+.43*smoothstep(.012,.18,P.y);
      outgoingLight=response*occlusion*(.98+.039*grain);
      #ifdef RANGE_STRIP
      // Only the inlaid upper trim catches the moving rangefinder.
      float sweep=dot(part.xz,scanner.xy)/.284;
      float strip=band((part.y-.229)*313.)*smoothstep(.902,.995,sweep);
      outgoingLight+=vec3(.22,1.18,2.62)*strip*scanner.z;
      #endif
      #include <opaque_fragment>`)
  }
  return m
}
const alu=finish(0xb0b5bf,.285,.78,.63),rim=finish(0xcacecf,.216,.89,.98)
const tungsten=finish(0x565968,.29,.78,.36),gun=finish(0x252a34,.38,.75,.148)
const cushions=finish(0x202739,.586,.093,.053)
function turn(g,m,points){
  return mesh(g,new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),112),m)
}
function leds(g,x,y,z,n,step=.023){
  const bars=lightBars(g,Array.from({length:n},(_,i)=>[i%4===0?pin:azure,.013,.007,x+(i-(n-1)/2)*step,y,z+.002]))
  return indicator(bars,panelGlow(g,x,y,z+.003,n*step*1.75,.064,0x1c91ff,.69))
}
function cabinet(g){
  // Independently latched electronics cartridges inside the left bulkhead.
  const rack=group(g,-.789,-.731,-.337)
  box(rack,graphite,.577,.761,.723,0,0,0,.024)
  for(const s of [-1,1]){
    box(rack,tungsten,.041,.776,.735,s*.284,0,0,.012)
    box(rack,alu,.029,.745,.066,s*.289,0,.351,.009)
    for(const y of [.312,-.32])bolt(rack,.289*s,y,.386)
  }
  box(rack,gun,.019,.746,.635,-.308,0,.007,.009)
  box(rack,tungsten,.013,.716,.604,-.318,0,.009,.005)
  box(rack,gun,.53,.153,.062,0,.294,.36,.016)
  box(rack,obsidian,.368,.084,.02,0,.291,.395,.01)
  const network=leds(rack,0,.29,.407,6,.029),drives=[]
  box(rack,steel,.539,.036,.048,0,.198,.374,.004)
  for(let j=0;j<3;j++){
    const unit=group(rack,0,.104-.181*j,.362)
    box(unit,gun,.498,.17,.063,0,0,0,.014)
    box(unit,tungsten,.465,.126,.022,0,0,.029,.008)
    box(unit,black,.322,.051,.014,0,.021,.042,.006)
    box(unit,steel,.291,.012,.014,0,.015,.052,.005)
    for(const side of [-1,1])bolt(unit,side*.211,0,.042)
    drives.push(leds(unit,.103,-.037,.044,j===1?4:2))
    for(let k=0;k<5;k++)box(unit,black,.012,.021,.006,-.184+.019*k,-.033,.043)
  }
  const ports=new Float32Array(6),lane=new Float32Array(4)
  const link=bursts(1.93),jobs=[bursts(2.37),bursts(2.94),bursts(3.73)]
  const power=wander(4.2)
  return (time,access)=>{
    ports[0]=.72+.035*power(time)
    for(let i=1;i<6;i++){
      const t=time-i*.068
      const packet=i<4?link(t):jobs[i-4](t-.17)
      ports[i]=.075+packet*1.12+access*(i%2?.46:.21)
    }
    network(ports)
    for(let j=0;j<3;j++){
      const job=jobs[j]
      const busy=access*(j===1?.68:.23)
      lane[0]=.14+busy+1.2*job(time)
      lane[1]=.06+busy*.47+1.24*job(time-.115)
      if(j===1){
        lane[2]=.085+1.23*job(time-.189)
        lane[3]=.065+busy+link(time-.311)
      }
      drives[j](lane)
    }
  }
}
function keyboard(g){
  const tray=group(g,-.205,-.405,.131)
  tray.rotation.x=.066
  for(const s of [-1,1]){
    box(tray,gun,.037,.077,.426,s*.279,.029,-.071,.008)
    box(tray,rim,.015,.031,.401,s*.301,.018,-.073,.006)
  }
  box(tray,alu,.605,.048,.398,0,0,0,.016)
  box(tray,gun,.567,.026,.325,0,.023,0,.01)
  box(tray,obsidian,.548,.014,.304,0,.037,0,.005)
  for(let j=0;j<5;j++){
    for(let i=0;i<15;i++){
      if(j===4&&i>3&&i<10)continue
      const space=i===3&&j===4
      const x=space?-.032:.032*(i-7),z=.036*j-.107
      box(tray,tungsten,space?.221:.029,.014,.031,x,.048,z,.003)
    }
  }
  // Print the luminous marks together, so the mip chain integrates even
  // a fraction of a stroke instead of alternating lit and unlit pixels.
  const legends=texture(1024,512,c=>{
    c.scale(2000,2000)
    for(let j=0;j<5;j++)for(let i=0;i<15;i++){
      if(j===4&&i>=3&&i<10)continue
      c.fillStyle=(i+j)%5?'#669bc2':'#c1e4ff'
      c.fillRect(.256+.032*(i-7)-.005,.054+.036*j,.01,.004)
    }
  })
  const keys=mesh(tray,new T.PlaneGeometry(.512,.256),new T.MeshBasicMaterial({
    map:legends,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }),0,.0556,-.035)
  keys.rotation.x=-Math.PI/2
  box(tray,gun,.454,.009,.056,0,.046,.096,.003)
  box(tray,azure,.297,.002,.004,0,.051,.109)
  for(const s of [-1,1])box(tray,ice,.013,.009,.012,s*.259,.035,.185)
  return leds(tray,-.219,.003,.201,3)
}
export function consoleBay(desk){
  const fixed=group(desk)
  // Rail anchored to the sill. No front desk legs.
  box(fixed,black,2.007,.845,.086,-.103,-.706,-.702,.018)
  for(const x of [-.465,.59,.817]){
    box(fixed,tungsten,.061,.818,.141,x,-.708,-.608,.013)
    strut(fixed,[x,-.683,-.584],[x,-.338,-.046],.064)
  }
  box(fixed,gun,2.022,.083,.712,-.108,-.347,-.325,.022)
  for(const [x,w] of [[-.809,.606],[-.113,.771],[.59,.62]]){
    box(fixed,alu,w,.046,.728,x,-.294,-.323,.012)
    box(fixed,rim,w-.021,.006,.012,x,-.279,.038,.002)
    for(const s of [-1,1])bolt(fixed,x+s*(w*.5-.032),-.3,.043)
  }
  const activity=cabinet(fixed),keys=keyboard(fixed)
  for(const [x,y] of [[-.382,.105],[.309,.112]]){
    const bracket=group(fixed,x,y,-.557)
    box(bracket,gun,.144,.228,.112,0,0,-.112,.028)
    strut(bracket,[0,-.053,-.106],[.103,.064,.041],.059)
    strut(bracket,[.103,.064,.041],[0,0,.117],.054)
    drum(bracket,.103,.064,.041,.037,.079,gun)
    disk(bracket,steel,.032,0,.079)
  }
  consolidate(fixed)
  const direction=new T.Vector3(),axis=new T.Vector3(0,0,1)
  const telescope=[[-.382,.105],[.309,.112]].map(([x,y])=>{
    const anchor=new T.Vector3(x,y,-.44)
    const link=box(desk,tungsten,.036,.037,1,0,0,0,.005)
    return position=>{
      direction.subVectors(position,anchor)
      link.position.copy(anchor).addScaledVector(direction,.5)
      link.scale.z=direction.length()
      link.quaternion.setFromUnitVectors(axis,direction.normalize())
    }
  })
  const keysRead=bursts(3.17),keyLevels=new Float32Array(3)
  return {telescope,updateLights(time,access){
    activity(time,access)
    keyLevels[0]=.62
    keyLevels[1]=.19+.83*keysRead(time)+.42*access
    keyLevels[2]=.13+.56*keysRead(time-.19)+.81*access
    keys(keyLevels)
  }}
}

// Rounded sections swept up the inclined seat spine, with a narrow waist
// and a wider, softly radiused shoulder support.
function squab(g,m,rows){
  const n=52,p=[],uv=[],index=[]
  const curve=(x)=>Math.sign(x)*Math.pow(Math.abs(x),.56)
  for(let j=0;j<rows.length;j++){
    const [y,z,w,d,bend]=rows[j]
    for(let i=0;i<n;i++){
      const t=i*TAU/n,side=curve(Math.sin(t))
      p.push(w*side,y,z+d*curve(Math.cos(t))-bend*side*side)
      uv.push(i/n,j/(rows.length-1))
      if(!j)continue
      const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n
      index.push(a,b,a+n,b,b+n,a+n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  mesh(g,geo,m)
}
export function pilotSeat(hall){
  const g=group(hall,-2.323,0,-.838)
  g.rotation.y=1.492
  turn(g,gun,[[.001,.006],[.241,.006],[.25,.014],[.25,.042],[.24,.057],[.183,.075],[0,.075]])
  turn(g,rim,[[.25,.024],[.252,.036],[.249,.049],[.233,.06],[.136,.067]])
  for(const [r,y,h,m] of [[.162,.079,.034,black],[.15,.121,.063,tungsten],[.145,.169,.041,rim],
    [.148,.203,.024,gun],[.112,.249,.077,black],[.12,.29,.02,tungsten],[.162,.323,.062,gun]])disk(g,m,r,y,h)
  for(let i=0;i<10;i++){
    const f=group(g)
    f.rotation.y=i*TAU/10
    box(f,black,.012,.003,.019,0,.064,.204)
  }
  box(g,gun,.448,.062,.425,0,.354,0,.028)
  squab(g,gun,[[.357,0,.16,.155,0],[.371,0,.224,.225,0],[.409,-.02,.264,.247,0],[.454,-.022,.271,.249,0],[.47,0,.219,.209,0]])
  squab(g,cushions,[[.43,0,.214,.184,0],[.438,-.022,.268,.249,0],[.483,-.027,.275,.25,0],
    [.522,-.028,.254,.241,0],[.536,-.03,.219,.222,0],[.541,-.03,.118,.142,0],[.542,0,0,0,0]])
  // A single formed back shell supports the inset upholstery. The shell
  // tapers at the neck and returns around the shoulders to hide the seam.
  const spine=group(g,0,.446,.202)
  spine.rotation.x=.323
  const spineShell=[
    [0,0,.12,.009,.005],[.017,0,.209,.045,.018],[.062,0,.238,.057,.029],
    [.136,0,.243,.058,.032],[.368,.006,.227,.05,.037],[.551,.011,.231,.053,.041],
    [.629,.009,.242,.059,.038],[.672,.003,.237,.062,.032],
    [.711,-.009,.219,.056,.027],[.739,-.017,.182,.04,.02],
    [.746,-.02,.14,.03,.012],[.751,-.022,.08,.019,.004],[.752,-.022,0,0,0]]
  squab(spine,cushions,spineShell)
  squab(spine,graphite,[
    [.042,-.029,.152,.011,.02],[.071,-.059,.215,.027,.029],[.141,-.062,.223,.029,.037],
    [.237,-.054,.218,.028,.026],[.477,-.042,.213,.028,.028],[.574,-.041,.221,.027,.039],
    [.631,-.04,.217,.028,.038],[.658,-.039,.182,.02,.027],[.663,-.041,0,0,0]])
  squab(spine,gun,[[.586,.011,.237,.057,.039],[.594,.011,.237,.057,.039]])
  box(spine,gun,.319,.459,.023,0,.311,.051,.011)
  box(spine,graphite,.301,.437,.022,0,.311,.054,.01)
  // The release lever sits below the cushion, clear of both arm pivots.
  box(g,tungsten,.036,.029,.256,-.193,.319,-.202,.009).rotation.x=-.237
  box(g,gun,.055,.046,.083,-.193,.291,-.326,.012).rotation.x=-.237
  for(const side of [-1,1]){
    const h=group(g)
    // Hinge, load path and two-part folding armrest.
    const mount=group(h,side*.255,.432,.151)
    mount.rotation.z=-side*Math.PI/2
    disk(mount,tungsten,.082,0,.063)
    disk(mount,tungsten,.068,.031,.017)
    disk(mount,black,.055,.044,.012)
    disk(mount,steel,.025,.052,.009)
    ring(mount,rim,.039,.05,.0026)
    const beam=box(h,tungsten,.066,.06,.298,side*.268,.574,.058,.017)
    beam.rotation.x=.91
    box(h,gun,.096,.064,.284,side*.274,.646,-.082,.031)
    box(h,cushions,.103,.042,.271,side*.274,.679,-.082,.019)
    box(h,alu,.084,.046,.11,side*.254,.487,.217,.014)
    box(h,gun,.078,.095,.132,side*.253,.492,.187,.027)
    const rail=group(spine,side*.209,0,.003)
    box(rail,gun,.047,.469,.069,0,.291,-.004,.022)
    box(rail,gun,.009,.444,.036,side*.024,.298,.008,.004)
    box(rail,black,.016,.162,.029,side*.02,.221,-.014,.007)
    box(rail,alu,.067,.071,.086,0,.055,-.006,.017)
  }
  consolidate(g)
}

export const roverHome=2.343
export function serviceDisc(scene){
  const porcelain=finish(0xbab9be,.398,.62,.419,true)
  const scanner={value:new T.Vector3()}
  const rim=finish(0xcacecf,.216,.89,.98,true,scanner)
  const tungsten=finish(0x565968,.29,.78,.36,true)
  const gun=finish(0x252a34,.38,.75,.148,true)
  const g=group(scene,roverHome,.04*roverScale,.064)
  g.rotation.y=-Math.atan2(.064,roverHome)
  const wheels=[]
  for(const sign of [-1,1]){
    const drive=new T.Group()
    drive.position.set(sign*.202,.024,0)
    drive.name='drive-wheel'
    const hub=group(drive)
    hub.rotation.z=Math.PI/2
    disk(hub,black,.064,0,.072)
    for(const s of [-1,1])disk(hub,gun,.046,.036*s,.006)
    for(let j=0;j<12;j++){
      const tread=group(drive)
      tread.rotation.x=j*Math.PI/6
      box(tread,gun,.057,.002,.007,0,.063,0,.001)
    }
    consolidate(drive)
    wheels.push(drive)
    mesh(g,new T.SphereGeometry(.036,24,16),black,0,-.004,sign*.209)
  }
  turn(g,black,[[0,.016],[.221,.016],[.303,.042],[.334,.073],[.353,.098],[.293,.147],[0,.147]])
  turn(g,tungsten,[[.312,.054],[.369,.067],[.39,.081],[.391,.092],[.38,.095],[.374,.103]])
  turn(g,rim,[[.388,.08],[.395,.084],[.395,.091],[.387,.094],[.376,.095]])
  turn(g,obsidian,[[.369,.093],[.381,.096],[.382,.154],[.373,.162]])
  turn(g,gun,[[.377,.153],[.395,.157],[.395,.166],[.382,.173]])
  turn(g,porcelain,[[.394,.162],[.396,.169],[.393,.178],[.384,.185],[.36,.201],[.319,.222],[.307,.224],[.293,.224]])
  ring(g,rim,.394,.166,.004)
  ring(g,tungsten,.296,.224,.003)
  turn(g,porcelain,[[.295,.224],[.289,.228],[.216,.236],[.108,.242],[0,.243]])
  ring(g,rim,.284,.229,.0016)
  for(let i=0;i<10;i++){
    const h=group(g)
    h.rotation.y=(i+.5)*TAU/10
    const hub=group(h,0,.125,.38)
    hub.rotation.x=Math.PI/2
    disk(hub,gun,.017,0,.007)
    disk(hub,black,.013,.004,.003)
    disk(hub,i%3===0?steel:obsidian,.009,.006,.003)
    if(i%3===0)box(h,blue,.006,.004,.005,-.003,.129,.389)
    box(h,gun,.002,.057,.004,.044,.126,.378)
  }
  for(const sign of [-1,1]){
    const cam=group(g)
    cam.rotation.y=sign*.59
    const unit=group(cam,0,.125,.38)
    unit.rotation.x=Math.PI/2
    disk(unit,tungsten,.025,0,.009)
    disk(unit,black,.022,.005,.007)
    disk(unit,obsidian,.016,.009,.006)
    box(cam,blue,.006,.004,.004,.005,.133,.392)
  }
  box(g,gun,.167,.048,.016,0,.126,.381,.008)
  box(g,black,.151,.035,.012,0,.126,.389,.006)
  const nose=lightBars(g,[[azure,.115,.014,0,.126,.398],[pin,.095,.006,0,.126,.402]])
  const running=indicator(nose,panelGlow(g,0,.127,.405,.269,.067,0x098aff,.55))
  const last=g.position.clone()
  const pilot=wander(2.43),pulse=bursts(3.16)
  let speed=0,inspection=0
  g.userData.signal=(time,dt,close,still,reply=0)=>{
    inspection=still?0:inspection+((close?1:0)-inspection)*(1-Math.exp(-dt*2.4))
    const phase=time*1.18+.42*pilot(time)
    scanner.value.set(Math.sin(phase),Math.cos(phase),inspection*(.88+.34*pulse(time)))
    const motion=dt>0?Math.min(1,g.position.distanceTo(last)/(.19*dt)):0
    last.copy(g.position)
    speed+=(motion-speed)*(1-Math.exp(-dt*4.1))
    running(T.MathUtils.lerp(.62+.14*pilot(time)+.41*pulse(time)+.18*inspection,1.18,speed)+.38*reply)
  }
  consolidate(g)
  g.add(...wheels)
  g.scale.setScalar(roverScale)
  return g
}
