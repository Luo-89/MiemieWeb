import * as T from './vendor/three.module.min.js'
import {box,group,mesh,texture,panelGlow,paint,ice,blue,black,night,steel,nickel,TAU} from './hardware.js'
import {bolt,satin} from './equipment.js'
import {lookout} from './lookout.js'
import {projectedTree} from './canopy.js'

// Inward-facing entry wall. Local +Z points into the room. The wheel track
// at the sill needs to remain free all the way out to world Z = 2.89 m.
const seal=satin(0x0a1019,.48,.36,.022)
const frame=satin(0x364350,.35,.67,.079)
const edge=satin(0x939fab,.29,.75,.196)
const ceramic=satin(0xb8bec5,.36,.53,.201)
const cover=satin(0x6f8092,.42,.53,.13)
const enamel=satin(0x253142,.4,.48,.073)
const frost=paint(0xe1f5ff),mint=paint(0x6fe3cd),signal=paint(0xe8a765)
const glass=new T.MeshPhysicalMaterial({color:0x4581b1,transparent:true,opacity:.24,roughness:.11,metalness:.56,depthWrite:false})

// Baked source positions, evaluated on the actual metal in station coordinates.
// Only the narrow reflection moves with the camera. The broad pools stay put.
const coatings=new WeakMap()
function entryFinish(m,clock){
  if(!coatings.has(m))coatings.set(m,m.onBeforeCompile)
  const satinFinish=coatings.get(m)
  m.onBeforeCompile=s=>{
    satinFinish(s)
    s.uniforms.bayTime=clock
    s.vertexShader='varying vec3 bayP;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbayP=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader='varying vec3 bayP; uniform float bayTime;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 P=bayP;
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 R=reflect(normalize(P-cameraPosition),N);
      float y=P.y;
      float d=abs(P.x);
      float atDoor=(1.-smoothstep(1.21,1.43,d))*smoothstep(2.54,2.94,P.z);
      float rack=smoothstep(1.9,2.41,P.x);
      float bay=1.-smoothstep(-2.38,-1.21,P.x);
      float fall=max(0.,2.56-y);
      float doorKey=exp(-fall*1.86)*exp(-pow(d/(.39+.51*fall),2.))*atDoor;
      float side=atDoor*exp(-abs(d-.946)*7.-abs(y-1.458)*1.34);
      float cabinet=exp(-fall*2.44)*rack;
      float leafLight=exp(-length((P-vec3(3.05,1.42,2.44))*vec3(2.75,1.1,2.75)));
      float earthLight=exp(-length((P-vec3(-3.,1.75,2.5))*vec3(.93,1.6,.88)));
      float bounce=earthLight*(.9+.1*sin(.31*bayTime));
      vec3 flood=doorKey*vec3(.63,.664,.72)+side*vec3(.14,.34,.74);
      flood+=cabinet*vec3(.43,.65,1.)+leafLight*vec3(.05,.63,.42);
      flood+=bounce*vec3(.21,.54,1.28);
      vec3 source=mix(vec3(0.,2.49,2.77),vec3(3.25,2.48,2.32),rack);
      source=mix(source,vec3(-2.85,1.85,2.4),bay);
      vec3 L=source-P;
      float glint=pow(max(dot(R,normalize(L)),0.),14.);
      vec3 albedo=vec3(.019)+diffuseColor.rgb*.46;
      float lit=.41+.59*max(0.,dot(N,normalize(L)));
      outgoingLight+=albedo*flood*lit+glint*(.093+.22*bay)*albedo*vec3(.57,.79,1.);
      float lip=abs(length(P.xy-vec2(0.,1.608))-.39);
      float shadow=atDoor*(.77*exp(-lip*19.)+.51*exp(-abs(d-.78)*23.));
      outgoingLight*=1.-clamp(shadow,0.,.84)*smoothstep(3.09,3.141,P.z);
      outgoingLight*=.51+.49*smoothstep(.08,.71,y);
      // Subpixel brushing fades out on oblique surfaces and distant details.
      vec2 st=vec2(P.x+P.z,y)*vec2(68.,544.);
      float aa=1.-smoothstep(.36,1.44,length(fwidth(st)));
      vec3 h=fract(vec3(floor(st).xyx)*.1031);
      h+=dot(h,h.yzx+33.33);
      outgoingLight*=1.+aa*.088*(fract((h.x+h.y)*h.z)-.5);
      #include <opaque_fragment>`)
  }
}
// Shared stencil sheet, applied only to the printed areas of the castings.
const marks=['02','TRANSFER   /   AIRLOCK','SEALED','DATA   /   01','DATA   /   02','SUPPLY   /   03',
  'POWER   /   04','DATA   /   05','01','03','04','SUPPLY   /   06']
const labelMap=texture(1024,1024,g=>{
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#e1edfc'
  marks.forEach((text,i)=>{
    const number=text.length===2
    g.font=number?'bold 107px Arial':'bold 47px Arial'
    g.fillText(text,256+512*(i%2),65+128*(i>>1),478)
  })
})
const ink=new T.MeshBasicMaterial({map:labelMap,alphaTest:.32,color:0xb6c4d2})
function mark(g,id,x,y,z,w){
  const geo=new T.PlaneGeometry(w,w*.25)
  const uv=geo.attributes.uv
  for(let i=0;i<4;i++)uv.setXY(i,(uv.getX(i)+id%2)/2,(uv.getY(i)+7-(id>>1))/8)
  mesh(g,geo,ink,x,y,z)
}
// Each pair of activity indicators is wired to a different drive. The LEDs
// share one draw call after merging, and follow the station's pause clock.
function activity(clock){
  const m=paint(0xffffff)
  const phase={value:Math.random()*57}
  let channel=0
  m.onBeforeCompile=s=>{
    s.uniforms.elapsed=clock
    s.uniforms.phaseSeed=phase
    s.vertexShader='varying float slot; varying vec2 lampUV;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nslot=floor(uv.x);lampUV=vec2(fract(uv.x)*2.-1.,uv.y-.5);')
    s.fragmentShader='uniform float elapsed,phaseSeed; varying float slot; varying vec2 lampUV;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float seed=fract(sin(slot*.364+1.13)*241.13);
      float t=elapsed*(.91+seed*.91)+seed*48.+phaseSeed;
      float cycle=floor(t);
      float job=fract(sin(cycle*3.157+slot)*93.21);
      float delay=.22*fract(job*7.1);
      float width=.25+.5*fract(job*5.3);
      float activeDrive=smoothstep(.36,.71,job)*(.69+.31*fract(job*9.3));
      float u=(fract(t)-delay)/width;
      float pulse=smoothstep(0.,.32,u)*(1.-smoothstep(.57,1.,u));
      outgoingLight=mix(vec3(.03,.098,.145),seed>.73?vec3(.19,1.26,.91):vec3(.18,.66,1.8),
        activeDrive*pulse);
      vec2 aa=max(.002*vec2(1.),fwidth(lampUV)*.51);
      vec2 core=1.-smoothstep(vec2(.30)-aa,vec2(.30)+aa,abs(lampUV));
      outgoingLight=mix(vec3(.005,.011,.022),outgoingLight,core.x*core.y);
      #include <opaque_fragment>`)
  }
  // Give every vertex on the same lamp an identical channel. Sampling
  // quantised world positions would split a lamp across clock phases.
  return (g,w,h,x,y,z)=>{
    const geo=new T.PlaneGeometry(w/.6,h/.6)
    const uv=geo.attributes.uv
    channel++
    for(let i=0;i<uv.count;i++)uv.setX(i,channel+.25+.5*uv.getX(i))
    mesh(g,geo,m,x,y,z+.006)
  }
}
function octagon(w,h,k){
  const x=w/2,y=h/2
  return new T.Shape([[-x+k,-y],[x-k,-y],[x,-y+k],[x,y-k],[x-k,y],[-x+k,y],[-x,y-k],[-x,-y+k]].map(p=>new T.Vector2(...p)))
}
function extrude(g,m,path,z,depth,b=.006){
  const geo=new T.ExtrudeGeometry(path,{depth,bevelSegments:2,bevelSize:b,bevelThickness:b,curveSegments:32})
  return mesh(g,geo,m,0,0,z-depth)
}
function trim(g,m,w,h,k,t,z,d,b){
  const shape=octagon(w,h,k)
  shape.holes.push(octagon(w-2*t,h-2*t,k-.58*t))
  extrude(g,m,shape,z,d,b)
}
function flange(g,m,inner,outer,z,depth){
  const p=[[inner,z-depth],[outer-.007,z-depth],[outer,z-.007],[outer-.004,z],[inner+.005,z],[inner,z-.005],[inner,z-depth]]
  const geo=new T.LatheGeometry(p.map(([x,y])=>new T.Vector2(x,y)),96)
  mesh(g,geo,m).rotation.x=Math.PI/2
}
function port(g){
  // Real inspection bore with a second pressure bulkhead beyond it.
  for(const [mat,a,b,z,d] of [[seal,.28,.414,.078,.084],[edge,.295,.395,.108,.052],
    [frame,.264,.356,.126,.055],[nickel,.262,.28,.13,.062],[seal,.25,.267,.119,.183],
    [steel,.251,.33,-.059,.064],[ice,.254,.267,-.042,.013]])flange(g,mat,a,b,z,d)
  for(let i=0;i<20;i++){
    const a=(i+.5)*TAU/20
    bolt(g,.376*Math.cos(a),.376*Math.sin(a),.109)
  }
  mesh(g,new T.CircleGeometry(.25,96),glass,0,0,.064)
  // Recessed light returns and a second locking collar in the access tube.
  flange(g,edge,.238,.354,-.27,.07)
  flange(g,blue,.241,.25,-.258,.018)
  flange(g,steel,.233,.391,-.63,.12)
  flange(g,ice,.237,.246,-.619,.02)
  for(let i=0;i<12;i++){
    const rail=group(g)
    rail.rotation.z=i*TAU/12
    box(rail,frame,.051,.058,.764,0,.283,-.418)
    box(rail,i%3===0?ice:steel,.015,.014,.363,0,.249,-.445)
  }
  box(g,night,2.44,3.16,.1,0,-.19,-2.18)
  const inner=group(g,0,0,-1.987)
  trim(inner,cover,.765,1.081,.213,.106,.032,.054,.009)
  trim(inner,ice,.603,.931,.17,.012,.052,.021,.003)
  flange(inner,edge,.115,.18,.062,.102)
  flange(inner,blue,.131,.14,.072,.021)
  mesh(inner,new T.CircleGeometry(.115,48),night,0,0,.043)
  for(const side of [-1,1]){
    box(g,frame,.824,2.25,.081,side*.42,-.31,-2.07,.031)
    box(g,ice,.024,1.84,.042,side*.693,-.31,-2.021)
    box(g,night,.12,3.21,2.24,side*1.12,-.13,-1.11)
    box(g,night,2.35,.17,2.28,0,side*1.42-.21,-1.11)
    for(let i=0;i<4;i++){
      const z=-.28-i*.5
      box(g,steel,.12,2.72,.12,side*1.01,-.22,z)
      box(g,blue,.032,2.08,.067,side*.944,-.18,z)
      box(g,frame,2.21,.086,.156,0,side*1.26-.19,z)
      box(g,frost,.54,.039,.099,0,side*1.194-.19,z+.04)
    }
  }
}
function hatch(parent){
  const g=group(parent,0,1.324,0)
  // One sliding leaf with an unbroken seal around the window.
  const casing=new T.Shape()
  casing.moveTo(-1.26,-1.325).lineTo(1.26,-1.325).lineTo(1.26,1.35).lineTo(-1.26,1.35).closePath()
  casing.holes.push(octagon(1.685,2.18,.291))
  extrude(g,enamel,casing,.011,.091)
  trim(g,seal,2.16,2.594,.425,.227,.039,.09,.009)
  trim(g,cover,2.116,2.551,.418,.14,.117,.124,.017)
  trim(g,edge,2.074,2.509,.405,.022,.14,.035,.005)
  trim(g,frame,1.861,2.298,.34,.069,.142,.141,.009)
  trim(g,black,1.737,2.177,.309,.066,.102,.134,.008)
  trim(g,nickel,1.673,2.112,.287,.018,.078,.086,.004)
  const slab=octagon(1.611,2.058,.263)
  slab.holes.push(new T.Path().absarc(0,.284,.284,0,TAU,true))
  extrude(g,cover,slab,.049,.127,.012)
  port(group(g,0,.284,0))
  for(const side of [-1,1]){
    const cheek=group(g,side*.568,.22,.049)
    trim(cheek,frame,.211,1.038,.075,.017,.014,.012,.003)
    box(cheek,seal,.153,.945,.017,0,0,.002,.008)
    box(cheek,steel,.091,.801,.042,0,0,.014,.019)
    for(const y of [-.374,.374])box(cheek,edge,.131,.056,.073,0,y,.037,.011)
    box(cheek,nickel,.042,.724,.041,0,0,.076,.015)
    for(const y of [-.721,-.515,.166,.635]){
      const latch=group(g,side*.997,y,.109)
      box(latch,black,.236,.134,.054,0,0,0,.014)
      box(latch,edge,.184,.086,.07,0,0,.032,.014)
      box(latch,frame,.076,.139,.078,side*.018,0,.042,.011)
      for(const sy of [-1,1])bolt(latch,.018*side,.043*sy,.084)
    }
    for(const y of [-.245,.405]){
      box(g,seal,.05,.326,.018,side*.963,y,.13,.005)
      box(g,ice,.017,.288,.012,side*.963,y,.144)
      panelGlow(g,side*.963,y,.155,.096,.54,0x408aff,.49)
    }
    for(const y of [-1,1]){
      const corner=group(g,.842*side,.462*2.24*y,.126)
      corner.rotation.z=-side*y*Math.PI/4
      box(corner,frame,.356,.097,.046,0,0,0,.013)
      box(corner,seal,.31,.051,.021,0,0,.022)
      box(corner,frost,.236,.019,.009,0,0,.036)
      for(const x of [-.148,.148])bolt(corner,x,0,.04)
    }
  }
  const kick=group(g,0,-.628,.049)
  extrude(kick,frame,octagon(1.269,.478,.117),.026,.025)
  trim(kick,edge,1.218,.439,.108,.019,.034,.014,.003)
  mark(kick,8,0,0,.035,1.09)
  for(const s of [-1,1])for(let i=0;i<4;i++){
    box(kick,steel,.028,.109,.014,s*(.244+i*.063),0,.034).rotation.z=s*.39
  }
  box(g,seal,1.07,.112,.024,0,.849,.058,.011)
  mark(g,1,0,.849,.073,.58)
  for(const s of [-1,1])box(g,mint,.123,.013,.014,.404*s,.849,.077)
  box(g,frame,.96,.159,.128,0,1.187,.112,.018)
  box(g,seal,.85,.092,.05,0,1.183,.168,.012)
  box(g,frost,.751,.028,.014,0,1.177,.198)
  panelGlow(g,0,1.165,.215,1.43,.23,0x8bcaff,.58)
  for(const s of [-1,1]){
    const rail=group(g,1.198*s,.04,.02)
    box(rail,steel,.093,2.39,.082,0,0,0,.012)
    box(rail,black,.041,2.35,.055,0,0,.03)
    for(const y of [-.991,-.55,.578,1])box(rail,edge,.112,.059,.106,0,y,.044,.009)
    box(rail,frame,.193,.422,.109,0,-.092,.093,.017)
    box(rail,black,.162,.387,.017,0,-.092,.15,.008)
    mark(rail,2,0,.013,.161,.265)
    box(rail,mint,.081,.014,.011,0,.08,.166)
    for(let i=0;i<5;i++)box(rail,i<3?blue:steel,.085,.014,.009,0,-.072-i*.032,.164)
  }
  box(g,black,1.51,.065,.23,0,-1.288,.056,.01)
  for(let i=-8;i<=8;i++)box(g,i%3?steel:edge,.065,.021,.159,.078*i,-1.25,.079)
}

// The rack bodies and removable trays use separate depths. Raised rails,
// handles and captive locks stay inside the camera's collision margin.
function chassis(g,w,h,id){
  box(g,black,w,h,.095,0,0,.034,.018)
  for(const s of [-1,1]){
    box(g,frame,.055,h,.143,s*(w*.5-.024),0,.08,.009)
    box(g,edge,.012,h-.062,.014,s*(w*.5-.04),0,.154)
    for(const y of [-.44,0,.44])bolt(g,s*(w*.5-.021),h*y,.157)
    box(g,steel,w-.091,.051,.079,0,s*(h*.5-.025),.106,.009)
  }
  const top=h*.5-.125
  box(g,enamel,w-.11,.136,.066,0,top,.097,.012)
  mark(g,id,0,top,.132,.433)
  for(const s of [-1,1])box(g,blue,.048,.009,.008,s*(w*.5-.106),top,.136)
}
function archive(g,led,id,vent){
  chassis(g,.768,2.246,id)
  for(let i=0;i<9;i++){
    const tray=group(g,0,.8-.187*i,.103)
    box(tray,i%3?enamel:frame,.633,.17,.096,0,0,0,.009)
    box(tray,black,.461,.124,.023,-.014,0,.041,.006)
    for(let j=0;j<18;j++)box(tray,steel,.008,.096,.01,j*.016-.149,0,.054)
    for(const s of [-1,1]){
      box(tray,edge,.043,.147,.035,s*.272,0,.06,.007)
      box(tray,seal,.019,.082,.019,s*.272,0,.076)
      led(tray,.031,.017,.177,s*.029,.056)
    }
    box(tray,i%4?blue:signal,.042,.009,.009,-.201,.03,.057)
    box(tray,edge,.044,.014,.012,-.201,-.022,.057)
    if(i%3===2)box(tray,steel,.63,.01,.035,0,-.092,.045)
  }
  vent(g,0,-.928,.106,.625,.242,8)
}
function locker(g,id,count=4){
  chassis(g,.853,2.246,id)
  const span=1.966/count
  for(let i=0;i<count;i++){
    const drawer=group(g,0,.91-span*(i+.5),.065)
    box(drawer,steel,.728,span-.015,.104,0,0,0,.025)
    box(drawer,i%3===0?ceramic:cover,.691,span-.044,.108,0,0,.022,.035)
    const catchY=-span*.5+.132
    box(drawer,seal,.409,.101,.029,0,catchY,.073,.014)
    box(drawer,black,.287,.065,.022,0,catchY,.084,.011)
    box(drawer,edge,.294,.023,.032,0,catchY+.018,.104,.009)
    for(const s of [-1,1]){
      box(drawer,frame,.046,.076,.03,s*.177,catchY,.094,.008)
      bolt(drawer,s*.176,catchY,.111)
      box(drawer,steel,.03,.116,.032,s*.289,.012,.068,.007)
    }
    box(drawer,enamel,.147,.074,.019,-.204,span*.5-.102,.076,.008)
    mark(drawer,[8,0,9,10][i],-.204,span*.5-.102,.087,.203)
    box(drawer,mint,.034,.009,.009,.211,span*.5-.102,.081)
  }
}
function conduit(g,led,vent){
  chassis(g,.787,2.246,6)
  for(let i=-1;i<=1;i++){
    const pack=group(g,i*.211,.225,.102)
    const sleeve=(m,r,h,y)=>{
      mesh(pack,new T.CylinderGeometry(r,r,h,32),m,0,y,0)
    }
    sleeve(cover,.086,1.04,0)
    sleeve(enamel,.09,.467,0)
    for(const s of [-1,1]){
      sleeve(black,.095,.118,s*.52)
      sleeve(edge,.096,.045,s*.459)
      sleeve(frame,.092,.044,s*.294)
      sleeve(steel,.057,.136,s*.632)
    }
    box(pack,black,.066,.358,.026,0,0,.085,.011)
    for(let j=0;j<8;j++)box(pack,j<5-i?ice:steel,.037,.017,.008,0,-.127+j*.036,.102)
  }
  for(const y of [.735,-.267]){
    box(g,frame,.707,.082,.042,0,y,.18,.012)
    for(const x of [-.31,-.105,.105,.31])bolt(g,x,y,.203)
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.109
    const path=new T.CubicBezierCurve3(new T.Vector3(x,-.386,.114),new T.Vector3(x,-.576,.194),
      new T.Vector3(x+.091,-.54,.155),new T.Vector3(x+.091,-.706,.117))
    mesh(g,new T.TubeGeometry(path,20,.019,8),i===1||i===3?steel:black)
  }
  for(const y of [-.39,-.719])box(g,frame,.674,.092,.094,0,y,.119,.009)
  vent(g,0,-.924,.102,.665,.222,7)
  for(let i=0;i<5;i++)led(g,.048,.011,(i-2)*.116,-.714,.17)
}
function bayLight(g,w){
  box(g,frame,w,.092,.181,0,2.56,.079,.017)
  box(g,black,w-.081,.053,.038,0,2.553,.163,.009)
  box(g,ice,w*.63,.019,.009,0,2.545,.186)
  panelGlow(g,0,2.529,.195,w*1.2,.215,0x6caeff,.54)
  box(g,black,w,.09,.186,0,.187,.085,.014)
  for(const s of [-1,1]){
    box(g,blue,.16,.012,.007,w*.354*s,.18,.181)
    panelGlow(g,w*.354*s,.18,.19,.329,.059,0x4297ff,.67)
  }
}
export function transferWall(entry,clock,vent,serviceBay,earth,sides=entry){
  for(const m of [seal,frame,edge,ceramic,cover,enamel,brass])entryFinish(m,clock)
  const led=activity(clock)
  hatch(entry)
  for(const s of [-1,1]){
    // Split at the service jambs, not through the corner lockers.
    box(entry,night,.584,3.05,.14,s*1.54,1.502,-.079)
    if(s<0)box(sides,night,1.916,3.05,.14,-2.79,1.502,-.079)
    box(sides,frame,2.48,.139,.082,s*2.498,.068,0)
    serviceBay(entry,s*1.598)
    const bay=group(sides,s*2.726,0,0)
    if(s<0){
      bayLight(bay,1.693)
      archive(group(bay,.406,1.36,0),led,4,vent)
      conduit(group(bay,-.406,1.36,0),led,vent)
      projectedTree(group(sides,-3.052,0,.746),clock)
      pool(sides,-3.052,.746,1.28,1.28,0x35dba9,.23)
    }else{
      entry.userData.tickOrrery=windowShelf(lookout(sides,earth,clock,led))
    }
    // Take the services around the corner into the unoccupied side bays.
    const side=group(sides,3.737*s,0,s<0?1.927:1.125)
    side.rotation.y=-s*Math.PI/2
    if(s<0){
      locker(group(side,0,1.385,.002),11,3)
      bayLight(side,.92)
      supplies(group(side,-.769,0,0))
    }else{
      pool(sides,2.788,.942,1.97,1.9,0x519bee,.18)
      continue
    }
    const riser=group(sides,s*3.614,0,0)
    for(let j=0;j<3;j++){
      const x=(j-1)*.059
      mesh(riser,new T.CylinderGeometry(.021,.021,2.528,16),j===1?edge:steel,x,1.381,.072)
    }
    for(const y of [.277,.944,1.847,2.506])box(riser,frame,.188,.076,.071,0,y,.092,.01)
  }
  box(entry,night,7.48,.365,.065,0,2.836,-.056)
  for(const y of [2.665,2.96])box(entry,steel,7.48,.053,.14,0,y,.019)
  for(let i=-5;i<=2;i++){
    const crown=group(entry,i*.68,2.811,.075)
    crown.rotation.x=.495
    box(crown,frame,.665,.235,.169,0,0,0,.018)
    if(i%2)vent(crown,0,0,.079,.611,.168,4)
    else box(crown,enamel,.592,.166,.068,0,0,.073,.013)
  }
  box(entry,frame,.134,.247,.202,1.768,2.799,.066,.018)
}

// Window-side storage. Rails, straps and docking rings keep the small
// objects attached to the station even when seen from the floor.
const brass=satin(0xd3a868,.31,.78,.204)
const linen=new T.MeshStandardMaterial({color:0xb4c3d1,roughness:.86})
const webbing=new T.MeshStandardMaterial({color:0x354359,roughness:.78})
function cylinder(g,m,r,h,y){
  return mesh(g,new T.CylinderGeometry(r,r,h,36),m,0,y,0)
}
function caseBox(g,w,h,d,m){
  box(g,m,w,h,d,0,h*.5,0,.023)
  box(g,seal,w+.003,.014,d+.003,0,h*.72,0,.005)
  for(const s of [-1,1]){
    box(g,frame,.042,h+.004,d+.009,s*w*.335,h*.5,0,.008)
    box(g,edge,.047,.062,.015,s*w*.335,h*.7,d*.5+.005,.004)
    box(g,black,.021,.029,.012,s*w*.335,h*.7,d*.5+.012)
  }
  box(g,black,w*.37,.066,.016,0,h*.4,d*.5,.008)
  box(g,nickel,w*.28,.015,.026,0,h*.43,d*.5+.013,.006)
}
function flask(g,m,h){
  cylinder(g,frame,.063,.046,.023)
  cylinder(g,m,.053,h-.074,h*.5)
  cylinder(g,edge,.054,.015,h-.043)
  cylinder(g,seal,.047,.033,h-.021)
  cylinder(g,cover,.048,.009,h)
  cylinder(g,blue,.054,.005,.068)
}
// Longitude-dependent cloud bands make the spin visible even with a fixed light.
function amberPlanet(){
  const clouds=texture(512,256,(ctx,w,h)=>{
    ctx.fillStyle='#ffb44a'
    ctx.fillRect(0,0,w,h)
    for(const [y,width,color,phase] of [
      [48,24,'#ffe4a1',0],[73,7,'#c66521',1],[91,13,'#ffdf8b',2],
      [116,5,'#ffe7a3',0],[145,24,'#d47729',3],[154,8,'#ffcc64',2],
      [177,12,'#fff0b6',1],[202,19,'#ed8a31',4]
    ]){
      ctx.beginPath()
      for(let x=0;x<=w;x+=2){
        const u=x/w*TAU
        ctx.lineTo(x,y+9*Math.sin(u+phase)+4*Math.cos(3*u+phase)+2*Math.sin(5*u))
      }
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
    }
    for(const x of [65,321]){
      ctx.fillStyle='#fff1b1'
      ctx.beginPath();ctx.ellipse(x,134,24,9,-.16,0,TAU);ctx.fill()
      ctx.fillStyle='#b9531d'
      ctx.beginPath();ctx.ellipse(x,134,17,6,-.16,0,TAU);ctx.fill()
    }
  })
  clouds.wrapS=T.RepeatWrapping
  return new T.MeshStandardMaterial({map:clouds,emissiveMap:clouds,emissive:0xffffff,
    roughness:.34,metalness:.33,emissiveIntensity:.14})
}
function orrery(g){
  g.name='orrery'
  cylinder(g,seal,.099,.026,.013)
  cylinder(g,brass,.091,.016,.028)
  cylinder(g,edge,.014,.162,.114)
  const globe=group(g,0,.224,0)
  const axis=group(globe)
  axis.rotation.z=.38
  const band=group(axis)
  mesh(band,new T.SphereGeometry(.078,40,24),satin(0x204271,.24,.61,.28))
  for(const a of [0,Math.PI/2]){
    mesh(band,new T.TorusGeometry(.078,.0018,6,64),brass).rotation.y=a
  }
  mesh(band,new T.SphereGeometry(.006,12,8),ice,.078,0,0)
  for(const y of [-.039,0,.039]){
    const radius=Math.sqrt(.078**2-y*y)
    mesh(band,new T.TorusGeometry(radius,.0024,6,48),brass,0,y,0).rotation.x=Math.PI/2
  }
  const satellites=[]
  for(const [r,tilt,angle,m] of [[.112,.45,.4,edge],[.139,1.16,-.24,brass],[.176,-.39,-.48,nickel]]){
    const orbit=group(globe)
    orbit.rotation.set(tilt,0,angle,'ZXY')
    mesh(orbit,new T.TorusGeometry(r,.004,8,64),m)
    const carrier=group(orbit)
    const planet=mesh(carrier,new T.SphereGeometry(m===edge?.012:.014,32,20),m===edge?ice:brass,r,0,0)
    if(m===nickel){
      planet.name='companion-planet'
      planet.material=amberPlanet()
    }
    satellites.push(carrier)
  }
  g.traverse(o=>{if(o.isMesh)o.userData.keepLocal=true})
  const outer=satellites[2],planet=outer.children[0]
  let lit=0
  return (time,focus=false,dt=0,instant=false)=>{
    band.rotation.y=time*.39
    satellites[0].rotation.z=time*.83+.22
    satellites[1].rotation.z=time*.48+2.61
    // One revolution per minute. Counter the carrier's roll before spinning
    // about the tilted polar axis, so the two rotations remain independent.
    const angle=1.13+time*TAU/60
    outer.rotation.z=angle
    planet.rotation.set(.24,time*TAU/16,-angle-.36,'ZXY')
    const k=instant?1:1-Math.exp(-dt*6)
    lit+=((focus?1:0)-lit)*k
    planet.scale.setScalar(1+.46*lit)
    planet.material.emissiveIntensity=.16+.64*lit
  }
}
function windowShelf(place){
  const stand=place(.924,.123)
  const tick=orrery(stand)
  const books=place(-.915,.117)
  for(const [base,w] of [[stand,.35],[books,.755]]){
    const shade=new T.MeshBasicMaterial({map:spill,color:0x00040b,transparent:true,opacity:.92,depthWrite:false})
    mesh(base,new T.PlaneGeometry(w,.32),shade,0,.001,0).rotation.x=-Math.PI/2
  }
  for(let i=0;i<3;i++){
    const log=group(books,i*.008,.034+i*.067,0)
    box(log,[webbing,cover,enamel][i],.39,.066,.177,0,0,0,.009)
    box(log,brass,.023,.06,.007,-.136,0,.089)
    box(log,edge,.137,.008,.006,.043,0,.089)
  }
  for(const x of [-.229,.248])box(books,frame,.034,.223,.195,x,.108,0,.008)
  return tick
}
function supplies(g){
  box(g,seal,.64,1.467,.073,0,1.402,.043,.021)
  for(const s of [-1,1]){
    box(g,frame,.046,1.481,.199,s*.306,1.402,.093,.014)
    for(const y of [.742,1.37,2.072])bolt(g,s*.306,y,.196)
  }
  for(const y of [.705,1.164,1.636,2.106]){
    box(g,steel,.596,.042,.226,0,y,.106,.011)
    box(g,edge,.586,.012,.022,0,y,.217)
    if(y>1)box(g,ice,.393,.009,.014,0,y-.023,.19)
  }
  caseBox(group(g,0,.728,.149),.505,.317,.147,cover)
  for(let j=0;j<3;j++){
    const y=1.239+j*.109
    box(g,j===1?cover:linen,.496,.111,.171,0,y,.159,.048)
    for(const s of [-1,1])box(g,webbing,.042,.114,.182,s*.155,y,.16,.011)
  }
  for(let i=-1;i<=1;i++)flask(group(g,i*.163,1.658,.154),i===0?ceramic:edge,.319+i*.035)
  box(g,steel,.594,.029,.026,0,1.789,.223,.007)
}

const spill=texture(128,128,c=>{
  const fall=c.createRadialGradient(64,64,0,64,64,64)
  fall.addColorStop(0,'#fff');fall.addColorStop(.49,'#ffffff5c');fall.addColorStop(1,'#ffffff00')
  c.fillStyle=fall;c.fillRect(0,0,128,128)
})
function pool(g,x,z,w,h,color,opacity){
  const mat=new T.MeshBasicMaterial({color,opacity,map:spill,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  mesh(g,new T.PlaneGeometry(w,h),mat,x,.002,z).rotation.x=-Math.PI/2
}

// Draw the lettering directly in the enamel atlas so that the name and
// the cut corners of the smaller legend stay identical on every client.
function archiveLettering(c){
  c.save()
  c.translate(0,129)
  const polygon=points=>{
    c.beginPath()
    for(const [x,y] of points)c.lineTo(x,y)
    c.closePath();c.fill()
  }
  // Two matching Mie ligatures with the same diagonal as the orbital mark.
  for(const x of [-179,10]){
    c.save();c.translate(x,0)
    c.fillStyle='#ddf5ff'
    polygon([[0,57],[0,0],[15,0],[39,27],[63,0],[78,0],[78,57],[64,57],
      [64,19],[42,44],[36,44],[14,19],[14,57]])
    c.fillRect(90,16,14,41)
    polygon([[90,0],[109,0],[102,10],[90,10]])
    polygon([[169,47],[163,57],[125,57],[115,47],[115,25],[125,15],[160,15],
      [169,24],[169,40],[129,40],[129,44],[132,47]])
    c.fillStyle='#10253c'
    polygon([[129,32],[129,28],[132,25],[153,25],[156,28],[156,32]])
    c.restore()
  }
  // Single-stroke technical alphabet. Values are in a 10-unit cap height.
  const letters={
    D:[8,[0,10,0,0,6,0,8,2,8,8,6,10,0,10]],
    i:[1,[.5,3,.5,10],[.5,0,.5,.6]],
    g:[7,[7,3,1.5,3,0,4.5,0,8,1.5,9.5,7,9.5],[7,3,7,11.5,5.5,13,1,13]],
    t:[5,[1,0,1,8.5,2.5,10,5,10],[0,3,5,3]],
    a:[7,[.5,3,5.5,3,7,4.5,7,10,1,10,0,9,0,7.5,1,6.5,7,6.5]],
    l:[2,[0,0,0,9,1,10,2,10]],
    L:[7,[0,0,0,10,7,10]],
    f:[5,[1,10,1,1.5,2.5,0,5,0],[0,3.5,5,3.5]],
    e:[7,[6.5,10,1.5,10,0,8.5,0,4.5,1.5,3,5.5,3,7,4.5,7,6.5,0,6.5]],
    A:[8,[0,10,0,2,2,0,6,0,8,2,8,10],[0,6,8,6]],
    r:[5,[0,10,0,4.5,1.5,3,5,3]],
    c:[6,[6,3,1.5,3,0,4.5,0,8.5,1.5,10,6,10]],
    h:[7,[0,0,0,10],[0,3,5.5,3,7,4.5,7,10]],
    v:[7,[0,3,3.5,10,7,3]],
    ' ':[3]
  }
  const legend=Array.from('Digital Life Archive',ch=>letters[ch])
  const width=legend.reduce((sum,[w])=>sum+w+3,0)-3
  c.translate(-167,79);c.scale(334/width,2.53)
  c.strokeStyle='#c0e8ff';c.lineWidth=1.64;c.lineCap='square';c.lineJoin='round'
  for(const [advance,...strokes] of legend){
    for(const path of strokes){
      c.beginPath()
      for(let i=0;i<path.length;i+=2)c.lineTo(path[i],path[i+1])
      c.stroke()
    }
    c.translate(advance+3,0)
  }
  c.restore()
}

// Physical mission badge between the two observation bays.
export function insignia(g,clock){
  // The crest is printed once. Only the eyes, orbital trace and illuminated
  // graduations are animated, in the same coordinates as the engraving.
  const art=texture(1024,1024,c=>{
    c.translate(512,512);c.scale(4/3,4/3)
    const pearl='#ddf5ff',gold='#efbd79'
    const enamel=c.createRadialGradient(-88,-203,0,0,0,384)
    enamel.addColorStop(0,'#23415f');enamel.addColorStop(1,'#061224')
    c.fillStyle=enamel;c.fillRect(-384,-384,768,768)
    c.lineCap='round';c.lineJoin='round'
    const oval=(x,y,w,h,angle,color,stroke=0)=>{
      c.beginPath();c.ellipse(x,y,w,h,angle,0,TAU)
      if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}
      else {c.fillStyle=color;c.fill()}
    }
    for(let i=0;i<72;i++){
      c.rotate(TAU/72)
      c.fillStyle=i%6?'#7194b4':gold
      c.fillRect(-2,339,4,i%6?11:22)
    }
    oval(0,0,323,323,0,'#8aadcb',4)
    oval(0,-49,266,89,-.33,'#cba66f',7)
    for(const [x,y,r] of [[168,-194,24],[-201,-128,14],[203,39,13]]){
      c.fillStyle=pearl;c.beginPath()
      for(let i=0;i<8;i++){
        const a=i*TAU/8,d=i%2?r*.28:r
        c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)
      }
      c.closePath();c.fill()
    }
    // Flat, soft-edged lamb. Keep the gold flight path behind the fleece.
    const wool='#fff3dc',cream='#ffe0bc',cocoa='#774e52'
    for(const s of [-1,1])oval(73*s,76,46,21,.39*s,cocoa)
    oval(0,-50,151,143,0,cream)
    for(let j=0;j<14;j++){
      const a=TAU*j/14
      oval(119*Math.cos(a),-52+109*Math.sin(a),45,44,0,wool)
    }
    oval(0,-53,146,137,0,wool)
    for(const s of [-1,1]){
      c.save();c.scale(s,1)
      c.beginPath();c.moveTo(57,-176)
      c.quadraticCurveTo(73,-207,97,-233)
      c.quadraticCurveTo(110,-239,104,-176)
      c.closePath();c.fillStyle='#ffad50';c.fill()
      c.beginPath();c.moveTo(108,-120)
      c.bezierCurveTo(122,-159,166,-156,207,-169)
      c.bezierCurveTo(210,-163,191,-84,125,-101)
      c.closePath();c.fillStyle=cocoa;c.fill()
      oval(161,-130,28,8,-.42,'#ac7170')
      oval(146,0,18,35,-.43,cocoa)
      c.restore()
    }
    oval(0,-76,115,84,0,'#845456')
    for(const s of [-1,1]){
      oval(74*s,-151,42,38,0,cream)
      oval(74*s,-155,42,38,0,wool)
      oval(80*s,-55,17,8,0,'#ea8c80')
      oval(85*s,6,47,35,-.53*s,wool)
      oval(40*s,17,42,30,0,wool)
    }
    oval(0,-169,53,43,0,cream);oval(0,-174,54,42,0,wool)
    c.strokeStyle='#ebbf98';c.lineWidth=7;c.beginPath()
    c.moveTo(4,-136);c.bezierCurveTo(33,-146,9,-183,-14,-163);c.stroke()
    c.strokeStyle='#331f2b';c.lineWidth=8;c.beginPath()
    c.moveTo(-17,-45);c.quadraticCurveTo(0,-29,17,-45);c.stroke()
    // Four-point star clasp.
    c.beginPath();c.moveTo(0,4);c.lineTo(25,29);c.lineTo(0,54);c.lineTo(-25,29)
    c.closePath();c.fillStyle='#844d36';c.fill()
    c.save();c.translate(0,29);c.rotate(Math.PI/4);c.fillStyle='#ffb236'
    c.fillRect(-11,-11,22,22);c.fillStyle='#fff7c1';c.fillRect(-8,-8,9,9);c.restore()
    oval(0,69,6,6,0,'#ad7144')
    archiveLettering(c)
  })
  // The backlit artwork has its own luminance. Keep the moving cabin
  // lights on the physical bezel, away from the tiny strokes and pupils.
  art.anisotropy=8
  const face=new T.MeshBasicMaterial({map:art})
  const offset={value:Math.random()*23}
  face.onBeforeCompile=s=>{
    s.uniforms.elapsed=clock
    s.uniforms.blinkSeed=offset
    s.fragmentShader='uniform float elapsed,blinkSeed;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=(vMapUv-.5)*vec2(768.,-768.);
      float footprint=max(length(dFdx(p)),length(dFdy(p)));
      float aa=clamp(footprint*.64,1.,26.);
      float detail=1.-smoothstep(3.,14.,footprint);
      outgoingLight=diffuseColor.rgb*vec3(.94,.96,1.)+vec3(.002,.006,.014);
      float interval=floor(elapsed/5.8);
      float pause=fract(sin(interval*4.13+blinkSeed)*832.3);
      float beat=mod(elapsed,5.8)-1.45-3.37*pause;
      float blink=1.-smoothstep(.019,.126,abs(beat));
      vec2 eye=vec2(abs(p.x)-47.,p.y+76.);
      float radius=mix(20.,4.,blink);
      float rise=blink*.019*eye.x*eye.x;
      float sd=(length(vec2(eye.x/15.,(eye.y-rise)/radius))-1.)*min(15.,radius);
      float cover=1.-smoothstep(-aa,aa,sd);
      vec3 honey=mix(vec3(1.,.51,.069),vec3(1.13,.92,.42),smoothstep(-6.,13.,eye.y));
      float shine=length(vec2(eye.x+sign(p.x)*4.,eye.y+7.));
      honey=mix(honey,vec3(1.36,1.28,1.15),1.-smoothstep(6.-aa,6.+aa,shine));
      outgoingLight=mix(outgoingLight,mix(honey,vec3(.054,.019,.03),blink),cover*(.36+.64*detail));
      float phase=elapsed*.61;
      vec2 sat=mat2(.946,-.324,.324,.946)*vec2(266.*cos(phase),89.*sin(phase))+vec2(0.,-49.);
      float pass=smoothstep(155.,207.,abs(sat.x));
      float dist=length(sat-p);
      outgoingLight+=vec3(1.54,.96,.41)*pass*(1.-smoothstep(10.-aa,10.+aa,dist)+.49*exp(-dist*.055));
      float tick=dot(normalize(p+.001),vec2(cos(phase),sin(phase)));
      float rim=smoothstep(317.,337.,length(p));
      outgoingLight+=vec3(.17,.65,.98)*rim*smoothstep(.78,1.,tick)*(.09+diffuseColor.r);
      // Isolate the name from the legend. Sample softer levels of the same
      // engraving for a halo that follows each stroke as the camera turns.
      vec2 word=vec2(p.x,p.y-157.5);
      float band=(1.-smoothstep(28.,49.,abs(word.y)))*(1.-smoothstep(179.,204.,abs(word.x)));
      float ink=mix(diffuseColor.g,smoothstep(.1,.69,diffuseColor.g),detail);
      float haze=textureLod(map,vMapUv,3.65).g*.63+textureLod(map,vMapUv,4.55).g*.37;
      float breathe=.5-.5*cos(elapsed*1.12+.71*sin(elapsed*.37));
      float shimmer=floor(elapsed/9.3);
      float offset=fract(sin(shimmer*1.87+blinkSeed)*324.73);
      float phaseX=(mod(elapsed,9.3)-offset*4.6)*202.-323.;
      float glint=exp(-pow(abs(word.x+.42*word.y-phaseX)/58.,2.));
      float strength=band*(.045+.31*breathe+.58*glint)*(.45+.55*detail);
      outgoingLight+=strength*(vec3(.56,.81,1.)*ink+
        vec3(.056,.34,.72)*max(0.,haze-.049)*(1.-ink));
      // Bake the diffuser in badge UV space. The falloff then stays
      // centred on the same strokes at every viewing distance.
      vec3 diffuser=textureLod(map,vMapUv,5.7).rgb;
      outgoingLight+=.078*max(diffuser-.047,0.);
      #include <opaque_fragment>
      // Opaque draw. Store zero screen-space bloom weight in the HDR target.
      gl_FragColor.a=0.;`)
  }
  const mount=group(g)
  mount.rotation.x=Math.PI/2
  const lip=new T.MeshStandardMaterial({color:0x99a7ba,metalness:.68,roughness:.49})
  const gold=new T.MeshStandardMaterial({color:0xd3a868,metalness:.63,roughness:.52})
  for(const [m,r,h,z] of [[black,.299,.043,.018],[lip,.289,.021,.048],[frame,.279,.022,.062]]){
    mesh(mount,new T.CylinderGeometry(r,r,h,128),m,0,z,0)
  }
  mesh(g,new T.CircleGeometry(.262,144),face,0,0,.078).name='mie-emblem'
  mesh(g,new T.TorusGeometry(.265,.0055,16,144),gold,0,0,.078)
  for(const s of [-1,1]){
    box(g,steel,.216,.022,.049,0,s*.442,.019,.008)
    box(g,ice,.141,.008,.007,0,s*.442,.044)
    panelGlow(g,0,s*.442,.050,.321,.077,0x89c8ed,.35)
  }
}

