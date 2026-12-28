import {ease} from './actuators.js'
import {telemetry} from './motion.js'
import * as T from './vendor/three.module.min.js'
import {group,mesh,box,ring,disk,repeat,texture,glow,panelGlow,touchGeometry,black,ice,blue,TAU} from './hardware.js'
import {chamber} from './devices.js'
import {infant} from './infant.js'

import {finish,glassLayer,hoseFinish} from './optics.js'
const V=(...p)=>new T.Vector3(...p)
const chrome=finish(0xc4c4c4,1.31), steel=finish(0x85858a,1.07), carbon=finish(0x272932,.20)
const silver=finish(0xadacad,.87), enamel=finish(0xd6d6dc,.74,1), rim=finish(0x51545c,.68)
function turn(parent,material,profile,segments=128){
  return mesh(parent,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),segments),material)
}
function band(root,m,r,y,h,b=.006,segments=128){
  if(touchGeometry)segments=Math.min(segments,r<.08?28:r<.16?48:r<.4?80:r<.71?104:128)
  const a=y-h/2,c=y+h/2
  b=Math.min(b,h*.27,r*.21)
  return turn(root,m,[[0,a],[r-2*b,a],[r-b,a],[r-.27*b,a+.27*b],[r,a+b],
    [r,a+b*1.45],[r,c-b*1.45],[r,c-b],[r-.27*b,c-.27*b],[r-b,c],[r-2*b,c],[0,c]],segments)
}
function tube(root,m,path,r,n=48,radial=12){
  return mesh(root,new T.TubeGeometry(path,n,r,radial),m)
}
const boltShape=new T.CylinderGeometry(.008,.008,.004,12)
const hexShape=new T.CylinderGeometry(.0045,.0045,.0045,6)
function screw(root,x,y,z){
  mesh(root,boltShape,chrome,x,y,z).rotation.x=Math.PI/2
  mesh(root,hexShape,black,x,y,z+.0005).rotation.x=Math.PI/2
}
function studRing(g,r,y,n){
  repeat(g,n,k=>screw(k,0,y,r),Math.PI/n)
}
// Only rigid opaque components are joined. Keep pick targets, transparent
// layers and the animated particle model in distinct scene graph branches.
export function consolidate(root){
  root.updateWorldMatrix(true,true)
  const inv=root.matrixWorld.clone().invert(),sets=new Map()
  root.traverse(o=>{
    if(!o.isMesh||o.userData.keepLocal||o.material.transparent||!o.geometry.attributes.normal)return
    if(!sets.has(o.material))sets.set(o.material,[])
    sets.get(o.material).push(o)
  })
  for(const [m,set] of sets){
    if(set.length<3)continue
    // Allocate the final buffers once. Cloning each mesh and expanding
    // every float into a growing JS array spikes memory on small phones.
    let vertices=0,indices=0
    for(const {geometry:g} of set){
      vertices+=g.attributes.position.count
      indices+=g.index?.count??g.attributes.position.count
    }
    const joined=new T.BufferGeometry()
    for(const name of ['position','normal','uv']){
      const size=name==='uv'?2:3
      joined.setAttribute(name,new T.BufferAttribute(new Float32Array(vertices*size),size))
    }
    const Index=vertices>=65535?Uint32Array:Uint16Array
    const idx=new Index(indices)
    const mat=new T.Matrix4(),normal=new T.Matrix3()
    let base=0,offset=0
    for(const o of set){
      const g=o.geometry,count=g.attributes.position.count
      mat.multiplyMatrices(inv,o.matrixWorld)
      normal.getNormalMatrix(mat)
      for(const [name,dst] of Object.entries(joined.attributes)){
        const start=base*dst.itemSize
        dst.array.set(g.attributes[name].array,start)
        if(name==='uv')continue
        const slice=new T.BufferAttribute(dst.array.subarray(start,start+count*3),3)
        if(name==='position')slice.applyMatrix4(mat)
        else slice.applyNormalMatrix(normal)
      }
      if(g.index){
        for(const i of g.index.array)idx[offset++]=base+i
      }else{
        for(let i=0;i<count;i++)idx[offset++]=base+i
      }
      base+=count
      o.removeFromParent()
    }
    joined.setIndex(new T.BufferAttribute(idx,1))
    mesh(root,joined,m)
  }
}

function pedestal(root){
  band(root,carbon,1.017,.068,.13,.019)
  band(root,steel,1.044,.09,.062)
  ring(root,chrome,1.038,.11,.004)
  band(root,black,.991,.35,.486,.014)
  band(root,rim,1.006,.146,.027)
  band(root,carbon,1.037,.552,.052)
  band(root,black,1.104,.587,.061)
  band(root,steel,1.138,.613,.033)
  band(root,silver,1.166,.663,.075,.008)
  ring(root,chrome,1.16,.698,.0035)
  // One continuous sloped touch surface, set inside the bright machined lip.
  turn(root,steel,[[1.151,.697],[1.144,.703],[.799,.755],[.766,.756],[0,.756]])
  ring(root,carbon,1.131,.706,.004)
  ring(root,chrome,.79,.755,.004)
  band(root,carbon,.694,.76,.018)
  band(root,rim,.645,.776,.022)
  band(root,rim,.625,.791,.012,.003)
  ring(root,steel,.619,.796,.003)
  ring(root,rim,.684,.77,.002)
  band(root,carbon,.378,.799,.016,.003)
  ring(root,steel,.365,.806,.003)
  for(const angle of [0,Math.PI]){
    const g=group(root)
    g.rotation.y=angle
    box(g,carbon,.626,.302,.133,.067,.325,1.01,.029)
    box(g,steel,.408,.262,.076,0,.333,1.057,.024)
    box(g,black,.378,.243,.054,0,.333,1.074,.014)
    for(let i=-10;i<=10;i++)box(g,steel,.0023,.226,.004,i*.0177,.333,1.102)
    for(let i=-6;i<=6;i++)box(g,steel,.369,.0022,.003,0,.333+i*.0184,1.105)
    box(g,silver,.159,.26,.053,.284,.333,1.062,.015)
    box(g,carbon,.079,.012,.006,.28,.42,1.09,.002)
    box(g,black,.067,.032,.006,.293,.254,1.091,.003)
    for(const x of [.222,.344])for(const y of [.227,.438])screw(g,x,y,1.089)
    for(const y of [.104,.528]){
      box(g,carbon,.193,.042,.138,0,y,.997,.014)
      box(g,chrome,.15,.024,.012,0,y,1.064,.006)
      box(g,ice,.118,.01,.012,0,y,1.072,.003)
      panelGlow(g,0,y,1.086,.26,.063,0x499eff,.82)
    }
    for(let j=0;j<2;j++){
      const line=group(g)
      line.rotation.y=-.413+j*.096
      const h=.194+j*.088
      const bend=new T.CurvePath()
      bend.add(new T.LineCurve3(V(0,.568,1.049),V(0,h+.065,1.049)))
      bend.add(new T.CubicBezierCurve3(V(0,h+.065,1.049),V(0,h+.028,1.049),V(.028,h,1.049),V(.065,h,1.049)))
      bend.add(new T.LineCurve3(V(.065,h,1.049),V(.223-j*.092,h,1.049)))
      tube(line,silver,bend,.03,38,20)
      for(const y of [.484,.434,h+.072])band(group(line,0,0,1.049),steel,.036,y,.03,.003,24)
      const plug=group(line,.181-j*.092,h,1.049)
      plug.rotation.z=-Math.PI/2
      band(plug,rim,.039,0,.049,.004,24)
    }
    const port=group(g)
    port.rotation.y=.566
    box(port,carbon,.355,.344,.11,0,.333,1.008,.053)
    const socket=group(port,0,.335,1.036)
    socket.rotation.x=Math.PI/2
    socket.scale.set(.79,.84,1.012)
    for(const [m,r,y,h] of [[silver,.164,.023,.06],[black,.156,.056,.023],[steel,.149,.089,.06],[chrome,.135,.121,.02],[carbon,.114,.132,.016],[rim,.091,.141,.013]]){
      band(socket,m,r,y,h,.005,64)
    }
    ring(socket,steel,.078,.148,.003)
    for(const x of [-.14,.14])for(const y of [.202,.468])screw(port,x,y,1.064)
    for(const [a,w,mat] of [[-.686,.344,silver],[-1.137,.438,steel],[.996,.405,steel],[1.439,.346,rim]]){
      const panel=group(g)
      panel.rotation.y=a
      box(panel,carbon,w+.042,.344,.126,0,.338,1.002,.032)
      box(panel,mat,w,.292,.044,0,.333,1.07,.021)
      box(panel,steel,w-.052,.225,.013,0,.333,1.091,.009)
      box(panel,mat,w-.063,.213,.013,0,.333,1.093,.009)
      for(const x of [-1,1])for(const y of [.213,.455])screw(panel,x*(w/2-.022),y,1.092)
      if(a<-.9||a>1){
        box(panel,black,w+.01,.085,.065,0,.34,1.108,.018)
        box(panel,steel,w*.44,.073,.071,0,.34,1.128,.012)
        for(const y of [.15,.518])box(panel,steel,w+.018,.044,.139,0,y,1.024,.012)
      }else box(panel,rim,w*.65,.018,.006,0,.265,1.1,.003)
    }
  }
}

// Sweep a closed asymmetric section along the meridian. The shell wraps
// around the window on both faces and narrows to meet the crown.
function armor(root,side){
  // A cubic spline keeps curvature continuous as the highlights pass the
  // waist and shoulder. The last coordinate is the half-width of the rib.
  const knots=[
    [.433,.792,.083],[.459,.918,.086],[.602,1.065,.079],[.697,1.219,.076],
    [.704,1.392,.079],[.609,1.613,.078],[.454,1.765,.061],[.259,1.826,.011]
  ].map(p=>V(...p))
  function axis(t){
    const f=t*(knots.length-1),i=Math.min(knots.length-2,Math.floor(f)),b=f-i,a=1-b
    const before=i?knots[i-1]:knots[0].clone().multiplyScalar(2).sub(knots[1])
    const after=knots[i+2]||knots[i+1].clone().multiplyScalar(2).sub(knots[i])
    return V().addScaledVector(before,a*a*a/6)
      .addScaledVector(knots[i],(4-6*b*b+3*b*b*b)/6)
      .addScaledVector(knots[i+1],(4-6*a*a+3*a*a*a)/6)
      .addScaledVector(after,b*b*b/6)
  }
  const section=[[-1,0],[-.998,.649],[-.967,.813],[-.876,.914],[-.77,.966],[-.56,.992],
    [-.26,1],[.145,.976],[.513,.898],[.762,.739],[.916,.524],[.983,.27],[1,0]]
  const shape=[...section,...section.slice(1,-1).reverse().map(([x,z])=>[x,-z]),section[0]]
  const curve=new T.CatmullRomCurve3(shape.slice(0,-1).map(([x,z])=>V(x,0,z)),true)
  function point(t,i,depth){
    const {x:u,z:v}=curve.getPoint(i/(shape.length-1))
    // The diagonal shoulder and lower join follow the same skin on both sides.
    t-=u*(.087*Math.exp(-(((t-.662)/.166)**2))+.026*Math.exp(-(((t-.248)/.13)**2)))*Math.sin(Math.PI*t)
    const p=axis(t),tan=axis(Math.min(t+.001,1)).sub(axis(Math.max(0,t-.001)))
    tan.z=0
    tan.normalize()
    const inset=depth<1?Math.min(.009,p.z*.45):0
    const offset=(p.z-inset)*u
    const w=(.147+.029*Math.sin(Math.PI*t)-.108*Math.pow(t,6))*depth
    return V(side*(p.x+tan.y*offset),p.y-tan.x*offset,v*w)
  }
  function patch(t0,t1,i0,i1,mat,depth){
    const steps=Math.ceil((t1-t0)*(touchGeometry?80:112)),sub=touchGeometry?3:4,cols=(i1-i0)*sub+1
    const coords=[],uv=[],idx=[],normals=[]
    for(let j=0;j<=steps;j++)for(let col=0;col<cols;col++){
      const i=i0+col/sub,t=t0+(t1-t0)*j/steps
      const tangent=point(Math.min(1,t+.0008),i,depth).sub(point(Math.max(0,t-.0008),i,depth))
      const across=point(t,i+.017,depth).sub(point(t,i-.017,depth))
      const n=across.cross(tangent).normalize().multiplyScalar(side)
      normals.push(...n.toArray())
      const p=point(t,i,depth)
      // Roll the cut edges into the gasket instead of leaving open strips.
      const join=(j===0&&t0>0)||(j===steps&&t1<1)
      if(join)p.addScaledVector(n,-.00135)
      coords.push(...p.toArray())
      uv.push(curve.getPoint(i/(shape.length-1)).x,t)
      const k=j*cols+col
      if(j&&col)idx.push(k-cols-1,k-1,k,k-cols-1,k,k-cols)
    }
    if(side>0)idx.reverse()
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(idx)
    mesh(root,geo,mat)
  }
  const last=shape.length-1
  patch(0,1,0,last,carbon,.963)
  // Dark shock mount between the crystal and its enamel frame.
  const seal=new T.CatmullRomCurve3(Array.from({length:63},(_,i)=>{
    const t=.045+.9*i/62
    return point(t,2,.963).add(V(-side*.014,0,-.031))
  }))
  tube(root,carbon,seal,.0215,76,12)
  for(const [bottom,top] of [[0,.246],[.25,.66],[.664,1]]){
    patch(bottom,top,4,last-4,enamel,1)
    patch(bottom,top,3,4,chrome,1)
    patch(bottom,top,last-4,last-3,chrome,1)
  }
  for(const i of [2,last-2]){
    const path=new T.CatmullRomCurve3(Array.from({length:41},(_,n)=>point(n/40,i,.963)))
    tube(root,rim,path,.004,72,8)
  }
  for(const t of [.248,.662,1]){
    const path=new T.CatmullRomCurve3(shape.map((_,i)=>point(t,i,1)))
    tube(root,t===1?silver:rim,path,.00152,88,8)
  }
  // Close the exposed upper end of each armor leaf at the crown.
  const lid=shape.map((_,i)=>point(1,i,1))
  const cap=[]
  for(let i=1;i<lid.length-2;i++)cap.push(...lid[0].toArray(),...lid[i].toArray(),...lid[i+1].toArray())
  const tip=new T.BufferGeometry()
  tip.setAttribute('position',new T.Float32BufferAttribute(cap,3))
  tip.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(cap.length*2/3),2))
  tip.computeVertexNormals()
  mesh(root,tip,new T.MeshStandardMaterial({color:0x677489,metalness:.78,side:T.DoubleSide}))
  // Recessed graphite insert at the lower outer edge of each support.
  const strip=[]
  for(let j=0;j<=28;j++){
    const f=j/28,mid=.203+.245*f,taper=Math.pow(Math.sin(Math.PI*f),.68)
    for(const index of [8.37-.567*taper,8.37+.63*taper]){
      const v=point(mid,index,1.024)
      v.x+=side*.0017
      v.z+=.0015
      strip.push(...v.toArray())
    }
  }
  const insert=new T.BufferGeometry(),indices=[]
  for(let i=0;i<56;i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3)
  if(side<0)indices.reverse()
  insert.setAttribute('position',new T.Float32BufferAttribute(strip,3))
  insert.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(strip.length*2/3),2))
  insert.setIndex(indices)
  insert.computeVertexNormals()
  mesh(root,insert,new T.MeshStandardMaterial({color:0x0a1726,metalness:.63,roughness:.4,side:T.DoubleSide}))
  const foot=group(root,side*.431,.795,0)
  band(foot,carbon,.118,.0005,.024).scale.z=1.58
  band(foot,steel,.11,.014,.008,.003).scale.z=1.6
}



function windowShell(root){
  const arc=new T.SplineCurve([[.343,.812],[.415,.895],[.515,1.028],[.582,1.169],
    [.601,1.298],[.579,1.448],[.529,1.568],[.463,1.663],[.332,1.746]].map(p=>new T.Vector2(...p)))
  const geo=new T.LatheGeometry(arc.getPoints(touchGeometry?48:72),touchGeometry?112:144)
  geo.scale(1,1,.84)
  for(const rear of [true,false]){
    mesh(root,geo,glassLayer(rear)).renderOrder=rear?1:10
  }
}

function ports(root){
  for(const high of [false,true]){
    const p=group(root,0,high?1.591:.939,0)
    if(high)p.rotation.x=Math.PI
    for(const [m,r,y,h] of [[carbon,.262,-.029,.064],[steel,.267,-.043,.034],[chrome,.258,-.015,.018],
      [rim,.245,-.003,.014],[carbon,.285,-.077,.029],[steel,.33,-.102,.038],[chrome,.336,-.123,.013],
      [carbon,.352,-.143,.032],[silver,.369,-.158,.029],[steel,.344,-.18,.027]]){
      band(p,m,r,y,h,.004)
    }
    studRing(p,.268,-.043,16)
    studRing(p,.37,-.158,24)
    ring(p,carbon,.336,-.123,.004)
    ring(p,steel,.363,-.148,.003)
    ring(p,rim,.268,-.069,.003)
    ring(p,chrome,.244,-.005,.0035)
    disk(p,black,.228,.005,.009)
    for(const [r,m] of [[.216,blue],[.201,ice],[.177,rim],[.116,blue],[.052,ice]])ring(p,m,r,.011,.0023)
    glow(p,0,.024,.122,.444,.124,0x329cff,.99)
    glow(p,0,.026,.182,.229,.044,0x48baff,1)
  }
  for(const side of [-1,1])armor(root,side)
  windowShell(root)
}

// All hose ends and couplers share the mounting planes of both manifolds.
const lowerFace=1.812,upperFace=2.685
function plumbing(root,clock){
  const hub=group(root,.07,0,0)
  for(const [m,r,y,h] of [[carbon,.734,2.939,.12],[steel,.694,2.884,.034],[rim,.633,2.853,.047],
    [black,.581,2.817,.04],[silver,.559,2.776,.063],[chrome,.554,2.745,.014],
    [carbon,.518,2.719,.043],[steel,.458,2.695,.012]]){
    band(hub,m,r,y,h)
  }
  studRing(hub,.559,2.776,32)
  band(hub,carbon,.533,upperFace+.016,.044)
  band(hub,silver,.553,upperFace+.033,.051,.009)
  studRing(hub,.553,upperFace+.027,32)
  ring(hub,chrome,.546,upperFace+.008,.003)
  band(hub,steel,.511,upperFace+.004,.019)
  ring(hub,chrome,.501,upperFace-.005,.0025)
  // The lower plate overlaps the cap and captures the two shoulder tabs.
  band(root,carbon,.349,1.774,.035)
  band(root,steel,.338,1.79,.029)
  band(root,chrome,.327,1.803,.013,.003)
  band(root,rim,.32,lowerFace-.006,.012,.002)
  for(const s of [-1,1]){
    const latch=group(root,s*.298,1.802,0)
    box(latch,carbon,.099,.047,.152,0,.001,0,.012)
    box(latch,steel,.087,.023,.157,0,.028,0,.006)
    box(latch,carbon,.026,.004,.096,0,.04,0,.001)
    screw(latch,0,0,.077)
  }
  // Coupler coordinates, intermediate bend, and ceiling take-off. All tangents
  // at the sockets are vertical. Separate routing planes keep hoses clear.
  const runs=[
    [-.221,1.913,-.066, -.69,2.226,-.09, -.269,-.087,.034],
    [-.125,1.929,.074, -.446,2.177,.091, -.121,.069,.037],
    [-.044,1.917,-.145, -.239,2.139,-.161, .024,-.126,.034],
    [.016,2.046,.116, .132,2.293,.11, .211,.095,.039],
    [.15,1.978,.065, .278,2.261,.08, .369,.047,.041],
    [.224,1.955,-.096, .419,2.209,-.122, .499,-.086,.029]
  ]
  runs.forEach(([x,y,z,bx,by,bz,tx,tz,r],i)=>{
    const power=i===3||i===4
    const start=V(x,y,z),end=V(tx,upperFace-.093,tz),mid=V(bx,by,bz)
    const tangent=i<3?V(0,i===0?.276:.195,0):V(.123,.112,0)
    const path=new T.CurvePath()
    const axis=V(0,1,0)
    // Straight insertion sections keep the tube inside its ferrule before bending.
    path.add(new T.LineCurve3(start.clone().addScaledVector(axis,-.036),start))
    path.add(new T.CubicBezierCurve3(start,V(x,y+(i===0?.22:power?.097:.14),z),mid.clone().sub(tangent),mid))
    const tail=V(tx,end.y-(i===0?.029:power?.066:.052),tz)
    path.add(new T.CubicBezierCurve3(mid,mid.clone().add(tangent),V(tx,i===0?2.424:power?2.383:2.341,tz),tail))
    path.add(new T.LineCurve3(tail,end.clone().addScaledVector(axis,.036)))
    // Store the local path direction for anisotropic highlights. The sheath
    // has a continuous ridged profile, so the ribs cannot lift off at bends.
    const count=touchGeometry?(power?270:80):(power?360:152),radial=touchGeometry?20:32
    const jacket=new T.TubeGeometry(path,count,r,radial)
    const axisData=[],pos=jacket.attributes.position,norm=jacket.attributes.normal
    for(let k=0;k<=count;k++){
      const d=jacket.tangents[k],u=k/count
      const rib=power?.00153*(.5+.5*Math.cos(2*Math.PI*45*u)):0
      for(let j=0;j<=radial;j++){
        const a=k*(radial+1)+j
        axisData.push(d.x,d.y,d.z)
        if(power)pos.setXYZ(a,pos.getX(a)+rib*norm.getX(a),pos.getY(a)+rib*norm.getY(a),pos.getZ(a)+rib*norm.getZ(a))
      }
    }
    jacket.setAttribute('runAxis',new T.Float32BufferAttribute(axisData,3))
    const line=mesh(root,jacket,hoseFinish(power,clock,i))
    line.name='overhead-run-'+i
    line.userData.keepLocal=true
    for(const top of [false,true]){
      const p=group(root,...(top?end:start).toArray())
      if(top)p.rotation.x=Math.PI
      const length=top?upperFace-end.y:start.y-lowerFace
      // Each spigot penetrates the flange and is surrounded by a stepped seal.
      band(p,rim,r*1.16,-length/2-.006,length+.028,.003,40)
      band(p,carbon,r*1.68,-length+.002,.031,.004,40)
      band(p,silver,r*1.57,-length+.015,.023,.003,40)
      band(p,steel,r*1.31,-length+.034,.022,.002,40)
      band(p,carbon,r*1.27,top?-.033:-.035,top?.014:.022,.002,40)
      band(p,chrome,r*1.49,-.009,.039,.004,48)
      band(p,carbon,r*1.16,.011,.014,.002,40)
      if(length>.15)band(p,chrome,r*1.41,-.081,.034,.003,40)
    }
  })
}

export function island(root,clock,profile,bpm){
  const structure=group(root)
  const base=group(structure)
  base.scale.set(1.089,.842,1.089)
  pedestal(base)
  const vessel=group(structure,0,-.2,0)
  vessel.scale.set(1.088,1.095,1.088)
  ports(vessel)
  const conduits=group(structure,0,-.019,0)
  conduits.scale.set(1.048,1,1.048)
  plumbing(conduits,clock)
  // Cull the overhead manifold independently when looking down at the
  // console. Keep the original transforms and the same material groups.
  if(touchGeometry){
    consolidate(base)
    consolidate(vessel)
    consolidate(conduits)
  }else consolidate(structure)
  const column=group(root,0,.665,0)
  column.scale.set(.199,.201,.199)
  chamber(column,clock,bpm)
  const child=group(column,0,2.59*.33-.235,0)
  child.scale.setScalar(.67)
  return infant(child,profile,bpm,clock)
}

// The same signal language is used for the recessed glass and projections.
function signal(i,floating){
  return texture(768,floating?480:384,(g,w,h)=>{
    if(floating)g.scale(1,1.25)
    h=384
    g.beginPath()
    g.roundRect(3,3,w-6,h-6,34)
    const bg=g.createLinearGradient(0,0,w,h)
    bg.addColorStop(0,'#102e4b')
    bg.addColorStop(.31,'#061629')
    bg.addColorStop(.6,'#0c2943')
    bg.addColorStop(1,'#06121e')
    g.fillStyle=bg
    g.fill()
    g.strokeStyle='#98cef1';g.lineWidth=floating?6:3.25;g.stroke()
    g.clip()
    g.fillStyle=floating?'#83d1fc20':'#83d1fc0a'
    for(let x=0;x<w;x+=48){
      g.fillRect(x,0,2,h)
      g.fillRect(0,x,w,2)
    }
    g.strokeStyle='#94e1ff';g.fillStyle='#caeeff'
    g.shadowColor='#168dff';g.shadowBlur=floating?14:6
    const line=coords=>{
      g.beginPath()
      coords.forEach(([x,y])=>g.lineTo(x,y))
      g.stroke()
    }
    if(i===1&&floating){
      for(let j=0;j<3;j++){
        g.beginPath()
        g.ellipse(384,192,157,80,j*Math.PI/3,0,TAU)
        g.stroke()
      }
    }else if(i===2){
      const path=Array.from({length:13},(_,n)=>[72+n*52,312-18*n-4*Math.sin(n*.57)])
      line(path)
      for(const [x,y] of path){
        g.beginPath();g.arc(x,y,floating?11:6,0,TAU);g.fill()
      }
    }
    if(!floating){
      const sheen=g.createLinearGradient(0,0,w,.48*h)
      sheen.addColorStop(0,'#88bbee00')
      sheen.addColorStop(.35,'#88bbee06')
      sheen.addColorStop(.55,'#88bbee38')
      sheen.addColorStop(.62,'#88bbee00')
      g.fillStyle=sheen
      g.fillRect(0,0,w,h)
      g.fillStyle='#caeeff'
      g.font='21px monospace'
      g.fillText(['PULSE    /    DEMO','SPECTRUM','GROWTH    /    LOG'][i],58,65)
      for(let j=0;j<20;j++)g.fillRect(530+j*9,56,3,j%5?7:12)
      if(!i)for(const x of [77,690]){
        for(const y of [98,279]){
          line([[x-19,y-7],[x-19,y+12],[x+19,y+12],[x+19,y-7]])
          for(let j=0;j<3;j++)g.fillRect(x-13+j*11,y-12,5,5+j*4)
        }
      }
    }
  })
}

// Map a rounded slab onto the cone so even the glass edge follows the slope.
function tile(root,m,arc,depth,lift){
  // The middle of the cone is straight along the radius. Spend the rows
  // at its rounded corners, retaining the same UVs and screen resolution.
  const g=touchGeometry?new T.PlaneGeometry(1,1,arc>.5?64:32,12):new T.PlaneGeometry(1,1,80,36)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    let y=p.getY(i)*depth
    if(touchGeometry){
      const t=Math.abs(p.getY(i))*2
      y=Math.sign(y)*((depth*.5-.022)*Math.min(1,2*t)+.022*Math.max(0,2*t-1))
      g.attributes.uv.setY(i,.5+y/depth)
    }
    const r=.963-y
    const a=Math.max(0,Math.abs(y)-depth/2+.022)
    const u=p.getX(i)*(arc-2*(.022-Math.sqrt(Math.max(0,.022**2-a*a))))
    p.setXYZ(i,Math.sin(u)*r,.703+(1.144-r)*.151+lift,Math.cos(u)*r)
  }
  g.computeVertexNormals()
  mesh(root,g,m)
}
export function instrumentDeck(parent,clock,bpm){
  const root=group(parent)
  root.scale.set(1.089,.842,1.089)
  for(const [i,angle,span] of [[0,0,.938],[1,-.665,.343],[2,.665,.343]]){
    const frame=group(root)
    frame.rotation.y=angle
    tile(frame,silver,span,.319,.0018)
    tile(frame,carbon,span-.012,.3,.0035)
    tile(frame,rim,span-.024,.28,.005)
    tile(frame,telemetry(new T.MeshBasicMaterial({map:signal(i,false),color:0x95c7ea}),clock,bpm,['pulse','spectrum','trend'][i]),span-.034,.262,.007)
  }
  const emitters=[]
  // Projection frames use the unscaled world coordinates of the circular deck.
  // Their +Z axes point strictly outwards, independent of the viewing direction.
  for(const [i,azimuth,radius,width] of [[0,-51.6,1.088,.381],[1,-34,.831,.319],[2,51.6,1.088,.414]]){
    const mount=group(parent)
    mount.rotation.y=T.MathUtils.degToRad(azimuth)
    const height=width*10/16
    const support=group(mount,0,.842*(.703+(1.144-radius/1.089)*.151),radius)
    const r=i===1?.04:.054
    band(support,carbon,r,.006,.021,.003,48)
    ring(support,chrome,r*.92,.016,.003)
    disk(support,blue,r*.69,.017,.005)
    const source=glow(support,0,.039,0,.175,.115,0x459eff,.62)
    const beam=mesh(support,new T.CylinderGeometry(.08,.008,.097,32,1,true),new T.MeshBasicMaterial({color:0x58b9ff,opacity:.13,transparent:true,blending:T.AdditiveBlending,depthWrite:false}),0,.066,0)
    beam.scale.z=.48
    const pane=mesh(support,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
      map:signal(i,true),transparent:true,opacity:.86,depthWrite:false,side:T.DoubleSide
    }),0,.105+height/2,0)
    const wake={value:0}
    emitters.push({source,beam,wake})
    telemetry(pane.material,clock,bpm,['pulse','orbit','trend'][i],wake)
    pane.name='hologram-'+i
    pane.renderOrder=9
  }
  return (strength,delay=.108)=>{
    emitters.forEach(({source,beam,wake},i)=>{
      const t=strength-i*delay
      source.material.opacity=.32+.42*ease(t,0,.34)
      beam.material.opacity=.04+.094*ease(t,.08,.43)
      wake.value=ease(t,.17,.78)
    })
  }
}
