import {wander} from './rhythm.js'
import {telemetry} from './motion.js'
import * as T from './vendor/three.module.min.js'
import {mesh,group,box,disk,ring,glow,texture,night,black,steel,blue,ice,TAU} from './hardware.js'
import {consolidate} from './laboratory.js'
import {satin,bolt} from './equipment.js'

const V=(...p)=>new T.Vector3(...p)
const enamel=satin(0xd8d1c9,.32,.58,.276),keel=satin(0x4d525f,.33,.78,.145)
const trim=satin(0xbfc7cf,.245,.87,.533),reveal=satin(0x19222f,.347,.72,.06)
const foam=new T.MeshStandardMaterial({color:0x9ca6bf,roughness:.95,metalness:0})
const fabric=new T.MeshStandardMaterial({color:0xadb9c9,roughness:.96})
const supports={value:0}
fabric.onBeforeCompile=s=>{
  s.uniforms.supports=supports
  s.vertexShader='varying vec3 bedPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bedPos=position;')
  s.fragmentShader='uniform float supports; varying vec3 bedPos;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 p=bedPos.xz;
    vec2 head=(p-vec2(.132,-.011))/vec2(.113,.109);
    vec2 back=(p-vec2(-.138,-.011))/vec2(.167,.126);
    outgoingLight*=1.-supports*.59*max(exp(-dot(head,head)),exp(-dot(back,back)));
    float r=length(vec2(max(abs(p.x)-.479,0.),p.y));
    vec2 q=fract(vec2(p.x+p.y,p.x-p.y)*5.)-.5;
    vec2 seams=smoothstep(.448,.5,abs(q));
    float weave=sin(p.x*1030.)*sin(p.y*911.)*(1.-smoothstep(.001,.003,length(fwidth(p))));
    outgoingLight*=vec3(.984,.987,1.)*(.813-.417*smoothstep(.152,.334,r)-.3*smoothstep(.218,.776,p.x))
                   *(1.-.047*(seams.x+seams.y)+.02*weave);
    #include <opaque_fragment>`)
}
// Parametric strips share exact edge positions. Index order runs up the
// transverse profile and then around the shell.
function surface(g,m,n,k,point,flip=false){
  const geo=new T.BufferGeometry(),pos=[],uv=[],index=[]
  for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
    pos.push(...point(i/n,j/k,j))
    uv.push(i/n,j/k)
    if(i===n||j===k)continue
    const a=j*(n+1)+i,b=a+n+1
    if(flip)index.push(a,a+1,b,b,a+1,b+1)
    else index.push(a,b,a+1,b,b+1,a+1)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return mesh(g,geo,m)
}
function rail(g,m,r,fn,n=56){
  const path=new T.CatmullRomCurve3(Array.from({length:n+1},(_,i)=>V(...fn(i/n))))
  mesh(g,new T.TubeGeometry(path,n*2,r,10),m)
}
// Straight flanks meet semicircular end caps tangentially.
const half=.506
function rim(u,r,y,reach=half){
  const t=u*4
  if(t<1)return [reach+r*Math.sin(t*Math.PI),y,-r*Math.cos(t*Math.PI)]
  if(t<2)return [reach*(3-2*t),y,r]
  if(t<3)return [-reach-r*Math.sin((t-2)*Math.PI),y,r*Math.cos((t-2)*Math.PI)]
  return [reach*(2*t-7),y,-r]
}
function shell(g,clock,bpm){
  const sweep=(m,rows)=>surface(g,m,144,rows.length-1,(u,v,j)=>{
    const [r,y,l]=rows[j]
    return rim(u,r,y,l)
  })
  sweep(reveal,[[0,-.217],[.181,-.216],[.246,-.203],[.32,-.165],[.377,-.108]])
  sweep(keel,[[.244,-.203],[.294,-.19],[.348,-.162],[.39,-.122],[.398,-.102]])
  sweep(trim,[[.394,-.115],[.4,-.107],[.399,-.099]])
  sweep(reveal,[[.398,-.101],[.405,-.089],[.411,-.078]])
  sweep(enamel,[[.405,-.086],[.417,-.075],[.425,-.059],[.432,-.027],[.435,.017],[.434,.049],
    [.429,.074],[.42,.093],[.405,.107],[.389,.111],[.372,.107],[.36,.099]])
  sweep(trim,[[.376,.108],[.371,.112],[.364,.111],[.359,.103],[.357,.085]])
  sweep(reveal,[[.359,.103],[.353,.098],[.35,.071],[.35,.006]])
  sweep(foam,[[.35,.039],[.349,.054],[.342,.062],[.334,.058],[.325,.047],[.321,.023],[.319,-.036],[.317,-.054]])
  sweep(fabric,[[.321,-.043],[.313,-.024],[.295,-.014],[.226,-.007],[.141,-.004],[.071,-.003],[0,-.003]]).name='mattress'
  for(const side of [-1,1]){
    rail(g,steel,.0025,t=>[half*(1-2*t),.058,side*.341],12)
    for(const x of [-.426,.426]){
      rail(g,keel,.00165,t=>[x-.024*Math.sin(t*Math.PI),.108-.191*t,side*(.372+.063*Math.sin(Math.pow(t,.41)*2.26))],22)
      bolt(g,x+.04,.049,side*.435)
    }
  }
  // Flush slit light follows the radius of the foot cap.
  // Let the actual curved diffuser drive bloom. A camera-facing sprite
  // would separate from the slit when looking along the foot of the bed.
  const diffuser=new T.MeshBasicMaterial({color:new T.Color(.48,1.01,1.74)})
  for(const [m,r,b,t] of [[black,.437,.086,.018],[blue,.439,.081,.011],[diffuser,.441,.077,.005]]){
    surface(g,m,64,3,(u,v)=>rim(.612+(u-.5)*b,r,.011+(2*v-1)*t*Math.min(1,Math.sqrt(u*(1-u)*50))))
  }
  const signal=texture(512,144,c=>{
    c.fillStyle='#030e1d'
    c.fillRect(0,0,512,144)
    c.strokeStyle='#13304e'
    c.lineWidth=1.5
    for(let i=0;i<24;i++)c.strokeRect(i*24,0,24,144)
  })
  const face=group(g,-.107,.012,.427)
  box(face,keel,.459,.151,.028,0,0,-.006,.014)
  box(face,reveal,.442,.14,.032,0,0,0,.016)
  box(face,black,.421,.122,.023,0,0,.009,.011)
  mesh(face,new T.PlaneGeometry(.38,.099),telemetry(new T.MeshBasicMaterial({map:signal}),clock,bpm,'pulse'),0,0,.021)
  return diffuser
}

// Swept side fairings wrap around the head cap. End the lower bevel
// against the dark belly band instead of a stack of concentric cushions.
function fairing(g){
  for(const side of [-1,1]){
    const point=(u,y,r)=>{
      const a=Math.max(0,u-.551)*3.26
      return [Math.min(half,-.228+u*(half+.228)/.551)+Math.sin(a)*r,y,side*Math.cos(a)*r]
    }
    const sweep=(m,row)=>surface(g,m,92,row.length-1,(u,v,j)=>{
      const t=T.MathUtils.smoothstep(u,.251,.667)
      const weight=T.MathUtils.smoothstep(u,0,.33)
      const [dy,r]=row[j]
      const h=-.13+t*.204
      return point(u,h+dy*(.28+.72*weight),r-.067*(1-weight))
    },side>0)
    sweep(reveal,[[-.075,.366],[-.057,.416],[-.024,.445],[-.004,.446],[.014,.442],[.02,.417]])
    sweep(enamel,[[-.091,.341],[-.084,.389],[-.067,.426],[-.045,.453],[-.027,.461],[-.017,.459],[-.011,.45],[-.006,.415]])
    sweep(trim,[[-.026,.462],[-.021,.463],[-.018,.461]])
  }
}
function hood(g){
  const dome=(u,t,r)=>{
    const a=u*Math.PI
    return [half+Math.sin(t)*r,.089+Math.sin(a)*Math.cos(t)*r*.947,Math.cos(a)*Math.cos(t)*r]
  }
  const cover=(m,r,a,b,flip=false)=>surface(g,m,68,32,(u,v)=>dome(u,a+(b-a)*v,r),flip)
  cover(enamel,.44,.024,Math.PI/2)
  cover(keel,.433,-.026,.046)
  cover(trim,.435,-.034,.006)
  cover(reveal,.399,-.15,.056)
  cover(night,.378,-.088,Math.PI/2,true)
  // Close the front return of the canopy, facing towards the mattress.
  surface(g,trim,68,5,(u,v)=>dome(u,.024-.058*v,.44-.005*v),true)
  surface(g,keel,68,4,(u,v)=>dome(u,-.034,.435-.05*v),true)
  surface(g,trim,68,3,(u,v)=>dome(u,-.034-.038*v,.385-.007*v),true)
  const visor=new T.MeshPhysicalMaterial({color:0x1957a4,metalness:.57,roughness:.225,
    opacity:.44,transparent:true,depthWrite:false,side:T.DoubleSide,clearcoat:.67,clearcoatRoughness:.29})
  cover(visor,.389,-.45,.037)
  for(const [t,r,m,w] of [[-.45,.39,trim,.008],[-.441,.381,blue,.0032],[.033,.44,trim,.005],[.509,.44,keel,.0017]]){
    rail(g,m,w,u=>dome(u,t,r))
  }
  for(const side of [-1,1]){
    // The telescoping shield is captured by the guide on each side.
    box(g,reveal,.231,.025,.067,.415,.095,side*.37,.011)
    box(g,trim,.227,.007,.013,.415,.109,side*.353,.003)
    const axle=group(g,half,.081,side*.399)
    axle.rotation.x=side*Math.PI/2
    disk(axle,keel,.041,.013,.055)
    disk(axle,trim,.033,.041,.009)
    disk(axle,black,.021,.046,.004)
  }
  return glow(g,.551,.205,.024,.79,.594,0x2369de,.35)
}
// Fixed cantilever and load-bearing trunnion.
function bracket(g){
  const support=group(g)
  const strake=new T.Shape()
  strake.moveTo(-.082,-.296).lineTo(.231,-.296)
    .bezierCurveTo(.694,-.296,.81,.042,1.113,.042)
    .lineTo(1.23,.042).lineTo(1.23,-.088)
    .bezierCurveTo(.712,-.088,.855,-.38,.273,-.38)
    .lineTo(-.082,-.38).closePath()
  for(const [m,z,d,b] of [[keel,-.138,.276,.018],[trim,-.152,.304,.006],[reveal,-.158,.316,.003]]){
    mesh(support,new T.ExtrudeGeometry(strake,{depth:d,curveSegments:32,bevelSize:b,bevelThickness:b,bevelSegments:3}),m,0,0,z)
  }
  disk(support,keel,.192,-.333,.109)
  disk(support,trim,.19,-.36,.02)
  disk(support,black,.162,-.282,.032)
  disk(support,steel,.139,-.252,.048)
  const joint=group(support,0,-.244,0)
  joint.rotation.x=Math.PI/2
  disk(joint,keel,.068,0,.271)
  disk(joint,trim,.052,.137,.016)
  disk(joint,black,.038,.146,.006)
  ring(joint,blue,.031,.151,.0021)
  disk(support,trim,.187,-.375,.008)
  const shoe=group(support,1.246,0,0)
  shoe.rotation.y=.173
  box(shoe,keel,.265,.576,.388,.114,0,0,.017)
  box(shoe,black,.184,.617,.444,0,0,0,.042)
  box(shoe,steel,.138,.551,.406,-.062,0,0,.026)
  for(const y of [-.191,.191])box(shoe,keel,.109,.064,.411,-.101,y,0,.019)
  consolidate(support)
}
export function cradle(root,clock,bpm){
  bracket(root)
  // Rotate only the shell and mattress about the cantilever's transverse
  // pin. The wall shoe and the pin itself remain in the station frame.
  const pin=group(root,0,-.244,0)
  pin.name='cradle-trunnion'
  pin.userData.articulated=true
  const bed=group(pin,0,.244,0)
  const swell=wander(6.7),air=wander(4.1)
  bed.name='level-cradle'
  const diffuser=shell(bed,clock,bpm)
  const base=diffuser.color.clone()
  fairing(bed)
  const halo=hood(bed)
  consolidate(bed)
  return (time,weight,still)=>{
    // Slow the motion before the palms descend. Keep some motion even
    // while deployed, with a swing of less than one degree each way.
    const dock=T.MathUtils.smoothstep(weight,.35,.71)
    const phase=TAU*time/7.4+.24*Math.sin(.37*time)
    const peak=(.025+.004*swell(time))*(1-.48*dock)
    pin.rotation.z=still?0:peak*Math.sin(phase)
    supports.value=T.MathUtils.smoothstep(weight,.773,.974)
    const breath=.5-.5*Math.cos(time*TAU/6+.57*air(time))
    diffuser.color.copy(base).multiplyScalar(.56+.68*breath)
    halo.material.opacity=.23+.19*breath+.09*weight
    return pin.rotation.z
  }
}
