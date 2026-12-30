import {exterior,orbitalSky,pressureGlass} from './exterior.js'
import {ease} from './actuators.js'
import * as T from './vendor/three.module.min.js'
import {group,mesh,box,ring,disk,repeat,panelGlow,black,steel,night,blue,ice} from './hardware.js'
import {consolidate} from './laboratory.js'
import {satin,bolt} from './equipment.js'
import {transferWall,insignia} from './transfer.js'

const titanium=satin(0x6a7582,.35,.76,.097)
const gunmetal=satin(0x293341,.37,.66,.056)
const shadow=new T.MeshStandardMaterial({color:0x040810,roughness:.76})
const panel=new T.MeshStandardMaterial({color:0x222c3b,roughness:.48,metalness:.45})
// Soft contact at the machined edges, in each panel's local UVs.
panel.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 plate; varying vec3 W;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nplate=uv; W=(modelMatrix*vec4(position,1.)).xyz;')
  s.fragmentShader='varying vec2 plate; varying vec3 W;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 d=.5-abs(plate-.5);
    // Broad light pools on powder-coated metal. Keep the wall's diffuse
    // response independent of the small specular lobes of individual lamps.
    vec3 V=normalize(vViewPosition);
    float roughEdge=pow(1.-clamp(dot(V,normal),0.,1.),3.);
    vec3 base=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
    vec3 gloss=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
    float back=1.-smoothstep(-2.88,-2.26,W.z);
    float right=smoothstep(1.96,2.31,W.x);
    float along=dot(W.xz-vec2(3.212,-1.69),vec2(.66,.751));
    vec2 dist=max(abs(vec2(along,W.y-1.973))-vec2(.404,.54),vec2(0.));
    float recess=exp(-length(dist)*10.)*right;
    float y=W.y;
    float beneath=exp(-pow(abs((y-2.23)*2.65),2.));
    float key=exp(-pow(abs((W.x-1.36)*2.22),2.))*back;
    float cool=exp(-pow(abs((W.x+1.28)*1.88),2.))*back;
    float wash=exp(-pow(abs((along+.45)*1.69),2.))*right;
    float bounce=exp(-pow(abs((W.x-.4)*.77),2.)-pow(abs((y-1.29)*1.41),2.))*back;
    vec3 wall=vec3(.004,.007,.012)+base*.69+gloss*.51/(1.+gloss*11.);
    wall+=vec3(.031,.027,.024)*key*beneath;
    wall+=vec3(.008,.018,.039)*((wash+cool)*(.37+.63*beneath)+bounce*.61);
    wall+=vec3(.006,.013,.022)*roughEdge;
    wall+=vec3(.005,.009,.015)*smoothstep(.24,1.86,y);
    wall*=1.-.79*recess;
    // Shadow below the map and the vertical seams of the pressure shell.
    vec2 mapEdge=max(vec2(0.),abs(vec2(W.x-1.93,y-1.574))-vec2(.86,.508));
    wall*=1.-.68*exp(-length(mapEdge)*9.)*back;
    float bevel=min(d.x,d.y*2.);
    outgoingLight=wall*(.47+.34*smoothstep(.0,.041,bevel)+.19*smoothstep(.01,.216,bevel));
    // Darken the wall immediately behind monitor rails and load-bearing mounts.
    float sill=dot(W.xz-vec2(-2.97,-2.12),vec2(.7071,-.7071));
    float windowside=1.-smoothstep(-2.3,-1.9,W.x);
    vec2 gap=max(vec2(0.),abs(vec2(sill+.166,W.y-1.22))-vec2(.684,.176));
    float screens=exp(-length(gap)*12.);
    float rack=exp(-abs(W.y-.842)*10.);
    outgoingLight*=1.-windowside*(.71*screens+.76*rack);
    outgoingLight*=.62+.38*smoothstep(.08,.656,W.y);
    outgoingLight*=1.-.68*smoothstep(2.26,2.67,W.y);
    outgoingLight*=1.-.49*exp(-abs(W.y-1.036)*3.91)*smoothstep(2.02,3.27,W.x);
    // Recess behind the crest, grazing light from its two concealed strips.
    vec2 badge=vec2(W.z-.539,W.y-1.568);
    float leftWall=1.-smoothstep(-3.64,-3.45,W.x);
    float bezel=exp(-abs(length(badge)-.286)*22.);
    outgoingLight*=1.-leftWall*.83*bezel;
    float lamp=exp(-length(vec2(badge.x*6.8,(abs(badge.y)-.44)*10.)));
    outgoingLight+=leftWall*(lamp*vec3(.055,.122,.214)+vec3(.009,.029,.067)*
      exp(-length((badge-vec2(.72,.26))*vec2(2.9,1.87))));
    float garden=exp(-length((W-vec3(3.05,1.43,2.44))*vec3(2.7,1.2,2.7)));
    outgoingLight+=vec3(.004,.086,.066)*garden;
    #include <opaque_fragment>`)
}
function profile(w,h,r,c=0){
  const p=new T.Shape()
  const x=w/2,y=h/2
  p.moveTo(c+x-r,y)
  p.lineTo(c-x+r,y).absarc(c-x+r,y-r,r,Math.PI/2,Math.PI)
  p.lineTo(c-x,-y+r).absarc(c-x+r,-y+r,r,Math.PI,1.5*Math.PI)
  p.lineTo(c+x-r,-y).absarc(c+x-r,-y+r,r,1.5*Math.PI,Math.PI*2)
  p.lineTo(c+x,y-r).absarc(c+x-r,y-r,r,0,Math.PI/2)
  return p
}
function viewport(parent,earth,clock){
  // z=0 is the cabin lining. All of the retaining rings sit inside the hull.
  const port=group(parent,-.146,1.964,0)
  const plate=profile(2.204,1.367,.024,.146)
  const cut=profile(1.819,1.063,.13)
  plate.holes.push(cut)
  mesh(port,new T.ExtrudeGeometry(plate,{depth:.065,bevelEnabled:false,curveSegments:12}),panel,0,0,-.065)
  // One extrusion, three copies. Jamb width in the image comes from
  // parallax along the hull normal, not stepped-down apertures.
  const pitch=.139,depth=.102
  const frame=profile(1.825,1.069,.133)
  frame.holes.push(profile(1.714,.958,.078))
  const extrusion=new T.ExtrudeGeometry(frame,{depth,curveSegments:20,bevelSize:.009,bevelThickness:.009,bevelSegments:4})
  const seal=profile(1.826,1.07,.133)
  seal.holes.push(profile(1.731,.975,.087))
  const gasket=new T.ExtrudeGeometry(seal,{depth:.048,bevelEnabled:false,curveSegments:18})
  // The metal sees the bright limb through the back of the pressure window.
  const bevel=new T.ShaderMaterial({
    vertexShader:`varying vec3 p,n,v;
    void main(){
      p=position;n=normal;
      v=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-p;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec3 p,n,v;
    float bell(float x){return exp(-x*x);}
    void main(){
      vec3 N=normalize(n),R=reflect(-normalize(v),N);
      float s=p.z/${depth};
      float y=p.y+.196*p.x;
      float sky=bell(y*6.)+.71*bell((y+.243)*9.);
      float sill=max(0.,N.y);
      float inside=1.-abs(N.z);
      vec3 cold=vec3(.38,.61,1.), key=vec3(.77,.90,1.);
      vec3 c=vec3(.013,.024,.047)+cold*.022*bell((R.x-.48)*12.);
      c+=inside*(cold*(.073+.186*sky+.168*sill)+key*(.204*bell((s-.25)*6.)+.102*bell((s-.83)*12.)));
      c+=key*inside*sky*(.111+.477*bell((s-.353)*7.));
      c+=vec3(.22,.37,.63)*inside*bell((s-.873)*12.)*(1.-smoothstep(.08,.35,fwidth(s)));
      c+=key*(.27+.39*sky)*bell((abs(N.z)-.68)*6.);
      c*=.313+.687*smoothstep(-.042,.216,s);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  })
  // Keep these as individual mesh transforms during static geometry batching.
  const ribs=group(port)
  for(let i=0;i<3;i++){
    const z=-.018-i*pitch-depth
    const frameMesh=mesh(ribs,extrusion,bevel,0,0,z)
    frameMesh.name='viewport-frame-'+i
    frameMesh.userData.keepLocal=true
    mesh(port,gasket,shadow,0,0,z-.045)
  }
  const throat=profile(1.833,1.075,.131)
  throat.holes.push(profile(1.739,.983,.089))
  mesh(port,new T.ExtrudeGeometry(throat,{depth:.062,bevelEnabled:false,curveSegments:16}),shadow,0,0,-.062)
  // Sample the outside panorama along the world ray, independently of the
  // thickness and UVs of the inner glazing. The jambs occlude it in oblique views.
  const vista=new T.ShaderMaterial({
    uniforms:{sky:{value:earth},clock},
    vertexShader:`varying vec3 P;
    void main(){
      P=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
    fragmentShader:orbitalSky
  })
  const face=new T.ShapeGeometry(profile(1.816,1.06,.124),12)
  exterior(port,clock)
  mesh(port,face,vista,0,0,-.439).name='outside-view'
  mesh(port,face,pressureGlass,0,0,-.423).name='pressure-glass'
  // Integrate a pair of soft, finite light shafts along the viewing ray.
  // The strip at the aperture expands and falls off into the room.
  const scatter=new T.ShaderMaterial({
    uniforms:{clock:clock.sky},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide,
    vertexShader:`varying vec3 p,eye;
    void main(){
      p=position;
      eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`uniform float clock;varying vec3 p,eye;
    float bell(float x){return exp(-x*x);}
    void main(){
      vec3 ray=normalize(p-eye);
      vec3 farSide=(sign(ray)*vec3(1.23,.893,.949)-eye)/ray;
      float t=length(p-eye);
      float ds=max(0.,min(min(farSide.x,farSide.y),farSide.z)-t)/18.;
      float l=0.;
      for(int i=0;i<18;i++){
        vec3 a=eye+ray*(t+ds*(float(i)+.5))+vec3(.645,-.34,.948);
        vec2 q=a.xy-vec2(.572+.045*sin(clock*.22),-.506)*a.z;
        float w=.046+.029*a.z;
        float band=bell((q.y-.011)/w)+.86*bell((q.y+.31)/(.7*w));
        l+=ds*band*bell((q.x-.638)*8.9)*(1.-smoothstep(.1,.995,a.z));
      }
      gl_FragColor=vec4(.164,.453,1.,(1.08+.33*sin(.31*clock))*l*smoothstep(1.73,3.9,eye.z));
    }`
  })
  mesh(port,new T.BoxGeometry(2.46,1.786,1.898),scatter,.645,-.34,.948)
  box(parent,panel,2.195,1.128,.078,0,.72,-.04)
  box(parent,black,2.197,.027,.09,0,1.284,-.044)
  box(parent,titanium,2.14,.008,.022,0,1.273,.002)
}

function vent(g,x,y,z,w,h,n){
  box(g,gunmetal,w,h,.047,x,y,z,.018)
  box(g,shadow,w-.034,h-.034,.023,x,y,z+.018,.009)
  for(let j=0;j<n;j++)box(g,gunmetal,w-.064,.009,.017,x,y+(h-.069)*((j+.5)/n-.5),z+.032).rotation.x=-.49
  for(const side of [-1,1])bolt(g,x+side*(w/2-.012),y,z+.026)
}
function serviceBay(g,x){
  const bay=group(g,x,1.336,.026)
  box(bay,shadow,.453,2.287,.035,0,0,0,.016)
  for(const s of [-1,1]){
    box(bay,steel,.027,2.29,.11,s*.219,0,.039,.006)
    box(bay,gunmetal,.019,2.24,.103,s*.192,0,.023)
  }
  for(let i=0;i<3;i++){
    const pipe=group(bay,(i-1)*.102,0,.063)
    disk(pipe,i===0?steel:night,i===1?.048:.029,-.192,1.12)
    for(const y of [-.664,-.604,.204,.284]){
      disk(pipe,black,i===1?.058:.039,y,.041)
      disk(pipe,titanium,i===1?.056:.038,y+.019,.012)
    }
  }
  for(const y of [-.452,-.149,.092]){
    box(bay,gunmetal,.434,.061,.046,0,y,.129,.009)
    for(const side of [-1,1])bolt(bay,.181*side,y,.154)
  }
  for(const y of [-.929,.576,.951])vent(bay,0,y,.075,.396,.336,8)
}
function bulkhead(g,w,type){
  const corner=type==='side'&&g.position.x<0
  if(type!=='port'){
    box(g,black,corner?w/2:w,3.1,.155,corner?w/4:0,1.48,-.114)
    const n=Math.round(w/.79),span=w/n
    for(let i=corner?n/2:0;i<n;i++){
      const x=(i+.5)*span-w/2
      const bay=group(g,x,0,0)
      box(bay,gunmetal,span-.009,2.576,.061,0,1.406,-.033,.009)
      for(const [y,h] of [[.38,.432],[1.621,2.018]]){
        box(bay,panel,span-.022,h,.055,0,y,-.018,.014)
        for(const side of [-1,1])for(const t of [-1,1]){
          bolt(bay,side*(span*.5-.05),y+t*(h*.5-.039),.011)
        }
      }
      vent(bay,0,.379,.018,span*.68,.198,5)
      if(type==='side'&&i%3===1)serviceBay(g,x)
      else if(type==='side'||type==='back'&&i===3)vent(bay,0,2.341,.019,span-.149,.304,7)
    }
  }
  const trim=corner?1.92:0
  for(const [y,h,m,d] of [[.064,.132,gunmetal,.113],[.124,.016,titanium,.133],[.148,.025,black,.109],
    [2.667,.058,gunmetal,.124],[2.701,.022,titanium,.112],[2.799,.18,black,.124],[2.952,.138,night,.11]]){
    box(g,m,w-trim,h,d,trim/2,y,0)
  }
  const count=Math.round((w-trim)/.69),pitch=(w-trim)/count
  for(let i=0;i<count;i++){
    const p=group(g,(i+.5)*pitch-w/2+trim,2.781,.127)
    p.rotation.x=.765
    box(p,gunmetal,pitch-.012,.272,.112,0,0,0,.012)
    if(i%2===1)vent(p,0,0,.055,pitch-.087,.213,5)
    else{
      box(p,type==='port'?panel:steel,pitch-.045,.211,.04,0,0,.057,.009)
      for(const s of [-1,1])bolt(p,s*(pitch/2-.058),0,.078)
    }
  }
  const rib=group(g,w/2-(corner?.269:0),1.414,.027)
  box(rib,black,.128,2.826,.183,0,0,0,.029)
  for(const side of [-1,1])box(rib,steel,.027,2.821,.151,.046*side,0,.04,.008)
  for(const y of [-1.079,-.524,.586,1.096]){
    box(rib,gunmetal,.146,.111,.13,0,y,.062,.017)
    bolt(rib,0,y,.13)
  }
  box(rib,blue,.012,.173,.019,0,.841,.1)
  panelGlow(rib,0,.84,.116,.084,.348,0x3488ff,.44)
}

// The 420 grooves are less than a millimetre deep. Resolve the rib
// coverage on one physical annulus instead of stacking coplanar meshes.
function trench(g){
  const material=new T.ShaderMaterial({
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`varying vec2 tread;
      void main(){
        tread=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 tread;
      float stripe(float phase,float duty,float width){
        float dist=abs(fract(phase+.5)-.5);
        float a=min(.32,width*.5);
        float coverage=1.-smoothstep(duty*.5-a,duty*.5+a,dist);
        return mix(coverage,duty,smoothstep(.27,.93,width));
      }
      void main(){
        float r=length(tread),d=abs(r-1.517);
        float pixel=max(.00035,fwidth(r)*.52);
        float ticks=atan(tread.x,tread.y)*66.845076;
        // Tangent derivatives remain continuous across the polar seam.
        vec2 tangent=vec2(tread.y,-tread.x)*(66.845076/dot(tread,tread));
        float stepSize=max(.002,abs(dot(tangent,dFdx(tread)))+abs(dot(tangent,dFdy(tread))));
        float ribs=stripe(ticks,.265,stepSize);
        float index=stripe(ticks/15.,.047,stepSize/15.);
        vec3 base=vec3(.003,.006,.011)+ribs*vec3(.009,.012,.017)+index*vec3(.019,.023,.029);
        float channel=smoothstep(.036-pixel,.038+pixel,d);
        float trim=1.-smoothstep(.002-pixel,.002+pixel,abs(d-.049));
        float rim=1.-smoothstep(.003-pixel,.004+pixel,abs(d-.042));
        vec3 edge=vec3(.006,.011,.018)+vec3(.026,.036,.053)*rim+vec3(.079,.098,.133)*trim;
        gl_FragColor=vec4(mix(base,edge,channel),1.);
        #include <colorspace_fragment>
      }`
  })
  mesh(g,new T.RingGeometry(1.464,1.570,320),material,0,.0007,0).rotation.x=-Math.PI/2
}
export function structure(hall,earth,clock){
  const shell=group(hall)
  const section=(x,z,angle,w,type)=>{
    const g=group(shell,x,0,z)
    g.rotation.y=angle
    bulkhead(g,w,type)
    return g
  }
  section(0,-2.89,0,4.4,'back')
  viewport(section(-2.97,-2.12,Math.PI/4,2.2,'port'),earth,clock)
  const berth=section(2.97,-2.12,-Math.PI/4,2.2,'berth')
  const starboard=section(-3.737,.92,Math.PI/2,4.58,'side')
  // The emblem stays on the fixed lining when the rear hatch is cut away.
  insignia(group(starboard,.381,1.568,.013),clock)
  // Outer hull behind the recessed glazing, also seen in cutaway mode.
  box(starboard,panel,2.29,3.1,.07,-1.145,1.48,-.48)
  box(starboard,panel,.373,2.64,.095,-.184,1.324,-.051)
  box(starboard,steel,.041,2.613,.098,-.026,1.328,.003)
  section(3.737,.92,-Math.PI/2,4.58,'side')
  serviceBay(berth,.885)
  for(const side of [-1,1]){
    const rail=group(berth,.259+side*.419,1.899,.032)
    box(rail,gunmetal,.054,1.297,.105,0,0,0,.011)
    box(rail,titanium,.015,1.202,.021,0,0,.052)
    for(const y of [-.544,.018,.538]){
      box(rail,black,.078,.081,.083,0,y,.032,.012)
      bolt(rail,0,y,.079)
    }
  }
  repeat(shell,32,(g,i)=>{
    for(const r of [1.114,1.538,2.35]){
      box(g,black,.086,.109,.294,0,2.896,r)
      box(g,steel,.078,.031,.211,0,2.84,r,.008)
      box(g,gunmetal,.045,.008,.18,0,2.823,r)
    }
    const panel=group(g,0,2.9,2.695)
    box(panel,gunmetal,.493,.052,.261,0,0,0,.009)
    if(i%3===0){
      box(panel,shadow,.384,.017,.2,0,-.023,0)
      for(let j=-6;j<=6;j++)box(panel,steel,.014,.023,.187,j*.027,-.027,0)
    }else{
      box(panel,titanium,.467,.017,.227,0,-.023,0)
      for(const s of [-1,1])box(panel,black,.012,.009,.068,s*.208,-.034,0)
    }
  })
  // Recess the grate below the wheel track, leaving the machined face flush.
  trench(shell)
  consolidate(shell)
  // Only the hatch and its surround are cut away for the entrance shot.
  // Keep the two wings in a separate batch, even when materials match.
  const entry=group(hall,0,0,3.19),sides=group(hall,0,0,3.19)
  entry.rotation.y=sides.rotation.y=Math.PI
  entry.userData.articulated=sides.userData.articulated=true
  transferWall(entry,clock,vent,serviceBay,earth,sides)
  consolidate(entry)
  consolidate(sides)
  return entry
}

// The stowed assembly sits in a recessed light well. Evaluate the soft sources
// in mount coordinates so the two return lights stay put as the eye moves.
function armFinish(frame,color,roughness,gain){
  const m=new T.MeshStandardMaterial({color,roughness,metalness:.68})
  m.onBeforeCompile=shader=>{
    shader.uniforms.well={value:frame}
    shader.uniforms.gain={value:gain}
    shader.vertexShader='uniform mat4 well; varying vec3 localP;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlocalP=(well*modelMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader=`
      varying vec3 localP;
      uniform mat4 well;
      uniform float gain;
      float fall(float x){return exp(-x*x);}
      float softBox(vec3 reflected,vec3 toLamp,vec2 size){
        vec3 center=normalize(toLamp);
        vec3 side=normalize(cross(center,vec3(0.,1.,0.)));
        vec2 q=vec2(dot(reflected,side),dot(reflected,cross(side,center)));
        return exp(-dot(q/size,q/size))*smoothstep(.12,.84,dot(reflected,center));
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 n=mat3(well)*inverseTransformDirection(normal,viewMatrix);
      vec3 v=mat3(well)*inverseTransformDirection(normalize(vViewPosition),viewMatrix);
      vec3 r=reflect(-v,n);
      vec3 p=localP;
      float width=.105+roughness*.46;
      vec3 key=vec3(1.,.904,.816), fill=vec3(.47,.685,1.);
      vec3 env=key*softBox(r,vec3(.57,.86,1.21)-p,vec2(.65,width))*1.54;
      env+=fill*softBox(r,vec3(-1.62,.37,1.45)-p,vec2(width,.77))*.92;
      env+=vec3(.97,.97,1.)*.71*softBox(r,vec3(1.65,.16,.63)-p,vec2(width,.62));
      env+=fill*.27*softBox(r,vec3(-.41,-.82,.95)-p,vec2(.56,.28));
      // Light falls off inside the two rail slots and under the pivot flanges.
      float depth=smoothstep(.025,.286,p.z);
      float hood=.47+.53*smoothstep(-.36,.42,p.y);
      vec2 a=vec2(mod(p.x,.35)-.175,p.y);
      float front=smoothstep(.19,.22,p.z);
      vec2 delta=a-mix(vec2(.033,.038),vec2(-.019,.084),front);
      delta.y=abs(delta.y)-mix(.313,.2545,front);
      float hub=length(delta);
      float shade=1.-.577*fall((hub-.063)*28.)*(1.-smoothstep(.176,.181,p.z-.105*front));
      shade*=1.-.49*(1.-front)*fall((a.x+.027)*8.)*smoothstep(-.4,-.28,a.y);
      shade*=.83+.17*fall((p.y-.152)*5.);
      shade*=.83+.17*smoothstep(.024,.047,hub);
      shade*=.43+.57*smoothstep(.035,.195,p.z);
      shade*=1.-.26*fall((a.y+.329)*21.);
      vec3 ambient=reflectedLight.directDiffuse*.55+reflectedLight.indirectDiffuse*.94;
      vec3 c=ambient*.82+diffuseColor.rgb*(.078+.177*hood+.083*n.y+.044*n.z);
      c+=.42*reflectedLight.indirectSpecular+env*gain*(.46+.51*depth)*(.59+.41*hood);
      c+=vec3(.025,.118,.31)*fall((p.y-.433)*17.)*fall(a.x*8.)*max(.0,n.y);
      c+=vec3(.52,.681,.91)*gain*.27*fall((r.y-.42)*6.)*hood;
      c+=vec3(.114,.19,.32)*gain*fall((r.y+.39)*5.);
      outgoingLight=c*shade/(1.+.42*c);
      #include <opaque_fragment>`)
  }
  return m
}
export function foldedArms(hall){
  const g=group(hall,3.212,2.009,-1.69)
  g.name='cradle-arm-dock'
  g.rotation.y=-.85
  g.updateWorldMatrix(true,false)
  const frame=g.matrixWorld.clone().invert()
  const trim=armFinish(frame,0xb6bfcd,.272,.837)
  const casing=armFinish(frame,0x959ba7,.39,.318)
  const forged=armFinish(frame,0x687181,.361,.384)
  const lining=armFinish(frame,0x303844,.45,.147)
  const seal=armFinish(frame,0x0e151f,.56,.036)
  const indicator=new T.MeshBasicMaterial({color:0x629ace})
  box(g,lining,.793,1.073,.16,0,0,-.051,.06)
  box(g,seal,.753,1.021,.145,0,0,-.032,.054)
  // Turn the shroud, insulator, dished face and central bearing separately.
  const turned=(m,points)=>[m,new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),64)]
  const bearing=[
    turned(trim,[[.065,-.049],[.069,-.047],[.071,-.042],[.071,.034],[.07,.038],[.067,.042],[.063,.044],[.053,.044]]),
    turned(seal,[[.061,.043],[.06,.046],[.058,.047],[0,.047]]),
    turned(forged,[[.05,.046],[.048,.05],[.042,.051],[.035,.049],[.022,.048],[0,.048]]),
    turned(trim,[[.025,.048],[.022,.052],[.018,.053],[.015,.051]]),
    turned(lining,[[.017,.05],[.013,.054],[0,.056]])]
  const modules=[]
  function shaft(parent,x,y,z,length,face){
    const p=group(parent,x,y,z)
    p.rotation.z=-face*Math.PI/2
    disk(p,lining,.057,0,length)
    const cover=group(p,0,length/2,0)
    for(const [mat,shape] of bearing)mesh(cover,shape,mat)
    ring(cover,indicator,.042,.051,.0016,.26,2.7)
  }
  // Fixed-length overlapping stages. The middle sleeve travels half the
  // stroke. The far clevis stays on the last stage, even during reversals.
  function slide(parent,x,span,sign){
    const tube=group(parent,x,0,0)
    const sections=[]
    for(let j=0;j<3;j++){
      const sleeve=group(tube)
      const w=.087-j*.017,d=.103-j*.018
      const len=span-.05
      box(sleeve,[forged,trim,lining][j],w,len,d,0,sign*span*.5,0,.013)
      box(sleeve,seal,w+.003,.021,d+.003,0,sign*(span-.038),0,.006)
      box(sleeve,casing,w-.015,len-.069,.007,0,sign*span*.49,d*.5,.003)
      box(sleeve,trim,.005,len-.116,.003,w*.24,sign*span*.49,d*.5+.004,.001)
      consolidate(sleeve)
      sections.push(sleeve)
    }
    return length=>{
      sections[1].position.y=sign*(length-span)*.5
      sections[2].position.y=sign*(length-span)
    }
  }
  const cushion=new T.MeshStandardMaterial({color:0x7690a5,roughness:.71,metalness:.03})
  cushion.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 padPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n padPos=position;')
    s.fragmentShader='varying vec3 padPos;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=smoothstep(.03,.055,padPos.y);
      float rib=.5+.5*cos(padPos.x*333.);
      outgoingLight*=.69+.23*edge+.064*rib;
      #include <opaque_fragment>`)
  }
  function saddle(parent,head){
    const pad=group(parent)
    pad.name=head?'head-support':'torso-support'
    const w=head?.176:.282,d=head?.174:.212
    // A rounded occipital recess for the head, a longer shallow trough
    // along the spine for the body. Each shell has a continuous rolled lip.
    const contour=(r,a)=>{
      const u=Math.cos(a),v=Math.sin(a)
      const power=head?.94:.64
      const side=Math.sign(v)*Math.abs(v)**power
      const y=head?.043*r*r*(.89+.18*u):.034*(side*r)**2+.006*r*r
      return [w*.5*r*Math.sign(u)*Math.abs(u)**power,y,d*.5*r*side]
    }
    const rows=[[.001,.029],[.25,.029],[.48,.029],[.7,.029],[.82,.029],[.91,.03],[.967,.028],[.992,.024],[1,.016],[1,.01],[.984,.006],[.951,.003],[.82,-.004],[.5,-.012],[.001,-.014]]
    const geo=new T.BufferGeometry(),verts=[],indices=[]
    for(const [i,[r,offset]] of rows.entries())for(let k=0;k<64;k++){
      const [x,y,z]=contour(r,k*Math.PI/32)
      verts.push(x,y+offset,z)
      if(i===rows.length-1)continue
      const a=i*64+k,b=i*64+(k+1)%64
      indices.push(a,b,a+64,b,b+64,a+64)
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    for(const [start,n,material] of [[0,8,0],[8,1,1],[9,5,2]])geo.addGroup(start*384,n*384,material)
    mesh(pad,geo,[cushion,trim,forged])
    box(pad,lining,w*.51,.026,d*.54,0,-.016,0,.011)
    // Offset the support below its hinge to clear the rear rail and keep
    // the cushion close to the mattress without lowering the bearing.
    const keel=group(pad,0,.027,-.085)
    keel.rotation.x=Math.atan2(.078,.15)
    box(keel,forged,.044,.023,.176,0,0,0,.009)
    box(keel,trim,.031,.005,.143,0,.013,0,.002)
    box(pad,lining,.052,.029,.046,0,.066,-.154,.009)
    pad.position.y=-.078
    return pad
  }
  for(const side of [-1,1]){
    const well=group(g,.183*side,0,.042)
    box(well,lining,.298,.944,.091,0,-.018,0,.041)
    box(well,seal,.277,.902,.085,0,-.017,.016,.039)
    box(well,ice,.091,.01,.01,0,.457,.072)
    box(well,forged,.213,.12,.191,0,-.361,.119,.027)
    disk(well,seal,.097,-.298,.036).position.z=.148
    disk(well,trim,.089,-.275,.019).position.z=.148
    box(well,indicator,.11,.008,.007,0,-.37,.216,.003)
    modules.push({well,side})
  }
  consolidate(g)
  for(const m of modules){
    const {well,side}=m
    const head=side===1
    const yaw=group(well,0,-.267,.148)
    yaw.name='cradle-yaw'
    yaw.userData.articulated=true
    box(yaw,forged,.15,.102,.126,0,.049,0,.023)
    const shoulder=group(yaw,0,.073,0)
    const upper=slide(shoulder,side*.094,.515,1)
    shaft(shoulder,side*.045,0,0,.142,side)
    const elbow=group(shoulder,0,.515,0)
    const lower=slide(elbow,0,.438,-1)
    shaft(elbow,side*.045,0,0,.142,side)
    const wrist=group(elbow,0,-.438,0)
    shaft(wrist,0,0,0,.075,side)
    const turntable=group(wrist)
    const rest=saddle(turntable,head)
    const runners=[]
    for(let i=0;i<(head?1:4);i++){
      const runner=group(turntable)
      const w=.059-i*.009,len=head?.055:.12
      box(runner,forged,w,.026-i*.003,len,0,-.012,len*.5,.006)
      box(runner,trim,w-.009,.004,len-.018,0,.002-i*.0015,len*.5,.002)
      runners.push(runner)
    }
    // Resolve the two landing centres in the actual mattress frame.
    // The body wrist stays behind the rail. Only its telescopic palm spans it.
    Object.assign(m,{yaw,shoulder,elbow,wrist,upper,lower,turntable,rest,runners,head})
  }
  function calibrate(bed){
    bed.updateWorldMatrix(true,false)
    for(const m of modules){
      const {head,yaw}=m
      const span=head?.198:.51
      const point=bed.localToWorld(new T.Vector3(head?.132:-.138,.151,-span))
      const local=yaw.parent.worldToLocal(point).sub(yaw.position)
      const bearing=Math.atan2(local.x,local.z)
      Object.assign(m,{span,bearing,distance:Math.hypot(local.x,local.z),
        drop:local.y-.073,align:bed.rotation.y-g.rotation.y-bearing})
    }
  }
  return {dock:g,calibrate,update(value,rock=0){
    for(const m of modules){
      const {head,yaw,shoulder,elbow,wrist,upper,lower,turntable,rest,runners}=m
      const t=value-(head?0:.024)
      const unfold=ease(t,0,.34),extend=ease(t,.16,.54)
      const pitch=ease(t,.06,.39)
      const orient=ease(t,.48,.693)
      const reach=ease(t,.636,.802)
      const descend=ease(t,head?.59:.625,.968)
      // Solve both links from the moving wrist target, not interpolated angles.
      const a=head?.895:.92, b=.438+((head?.76:.86)-.438)*descend
      // Follow the head and torso at their own mattress coordinates.
      // The two contact heights move in opposition about the centre pin.
      const roll=rock*descend
      const x=head?.132:-.138,dy=.151+.244
      const dx=x*(Math.cos(roll)-1)-dy*Math.sin(roll)
      const h=-.08+(m.drop+.08)*descend+x*Math.sin(roll)+dy*(Math.cos(roll)-1)
      // Resolve the horizontal arc in the shoulder's radial frame. Cancel
      // the resulting yaw at the wrist so both pads stay along the bed.
      const along=m.distance-dx*Math.sin(m.align),across=dx*Math.cos(m.align)
      const delta=Math.atan2(across,along),distance=Math.hypot(along,across)
      const r=Math.hypot(distance,h)
      const q=Math.atan2(distance,h)-Math.acos(T.MathUtils.clamp((a*a+r*r-b*b)/(2*a*r),-1,1))
      const p=Math.atan2(distance-a*Math.sin(q),h-a*Math.cos(q))-Math.PI
      const u=.515+(a-.515)*extend
      const alpha=1.164*unfold+(q-1.164)*extend
      const beta=-.552-.432*unfold+(p+.984)*extend
      yaw.rotation.y=m.bearing*unfold+delta
      shoulder.rotation.x=alpha
      elbow.position.y=u
      elbow.rotation.x=beta-alpha
      upper(u);lower(b)
      wrist.position.y=-b
      wrist.rotation.x=1.42*(1-pitch)-beta
      turntable.rotation.y=m.align*orient-delta
      turntable.rotation.z=roll
      const stroke=head?0:(m.span-.274)*reach
      runners.forEach((runner,i)=>runner.position.z=stroke*i/3)
      rest.position.z=head?m.span:.274+stroke
    }
  }}
}
