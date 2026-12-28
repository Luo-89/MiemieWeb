import * as T from './vendor/three.module.min.js'
import {group,mesh,box,glow,steel,black,nickel,paint,TAU} from './hardware.js'
import {range} from './rhythm.js'
import {satin} from './equipment.js'

const V=(...xyz)=>new T.Vector3(...xyz)
const jade=paint(0x76ffdb)
const casing=satin(0x98aab8,.32,.58,.19)
const graphite=satin(0x233342,.38,.61,.077)
function projector(g){
  function turn(m,points){
    mesh(g,new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),72),m)
  }
  turn(black,[[0,0],[.308,0],[.326,.014],[.326,.061],[.29,.097],[.276,.32],[0,.365]])
  turn(nickel,[[.324,.024],[.331,.028],[.331,.041],[.325,.046]])
  turn(casing,[[.303,.086],[.313,.099],[.312,.125],[.28,.251],[.279,.269],[.293,.276]])
  turn(graphite,[[.295,.272],[.305,.286],[.305,.344],[.293,.361],[.244,.361],[.219,.326],[0,.326]])
  for(const [r,y,thickness,mat] of [[.319,.071,.004,jade],[.294,.276,.006,nickel],
    [.298,.353,.006,nickel],[.249,.36,.004,jade],[.206,.34,.009,steel],[.155,.349,.004,jade]]){
    mesh(g,new T.TorusGeometry(r,thickness,8,72),mat,0,y,0).rotation.x=Math.PI/2
  }
  for(let j=0;j<36;j++){
    const hub=group(g)
    hub.rotation.y=TAU*j/36
    box(hub,black,.023,.035,.007,0,.314,.305)
    if(j%6===0)box(hub,jade,.015,.013,.006,0,.314,.31)
    if(j%9===0)box(hub,steel,.041,.142,.023,0,.18,.297,.011).rotation.x=-.218
  }
  glow(g,0,.39,0,.86,.265,0x36ffce,.89)
  glow(g,0,.075,0,.89,.127,0x25bcba,.54)
}

// Each event belongs to one actual fan leaf. Its departure and the short
// glimmer in the receiver share a time and position, including on pause/seek.
function shedding(geo,tips,clock){
  const count=geo.attributes.position.count
  const anchor=new T.BufferAttribute(new Float32Array(count*3),3)
  const event=new T.BufferAttribute(new Float32Array(count*4),4)
  const pick=range(8109),positions=[],params=[]
  let start=.53
  // Give every fan its attachment point, including leaves that never fall.
  for(const {base,start,end} of tips){
    for(let j=start;j<end;j++)anchor.setXYZ(j,base.x,base.y,base.z)
  }
  tips=tips.filter(({base,size})=>base.x+base.z>-.08&&base.y>.67&&size>.096)
  const events=Math.min(64,tips.length)
  for(let i=0;i<events;i++){
    const [tip]=tips.splice(Math.floor(pick(0,tips.length)),1)
    const a=pick(-.21,1.91),radius=pick(.143,.199)
    const x=radius*Math.cos(a),z=radius*Math.sin(a)
    const duration=pick(1.62,2.32)+.94*tip.base.y
    for(let j=tip.start;j<tip.end;j++){
      event.setXYZW(j,start,duration,x,z)
    }
    for(let j=0;j<10;j++){
      positions.push(x,.006,z)
      params.push(start+duration-.049,pick(0,TAU),pick(.085,.176),pick(.48,.94))
    }
    start+=pick(2.27,5.67)
  }
  geo.setAttribute('stemPoint',anchor)
  geo.setAttribute('fallEvent',event)
  const uniforms={clock,cycle:{value:start+2}}
  const motes=new T.BufferGeometry()
  motes.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  motes.setAttribute('burst',new T.Float32BufferAttribute(params,4))
  const light=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 burst;
      uniform float clock,cycle;
      varying float intensity;
      void main(){
        float f=mod(clock-burst.x,cycle)/burst.w;
        if(f>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        vec3 p=position;
        float expand=1.-(1.-f)*(1.-f);
        p.xz+=vec2(cos(burst.y),sin(burst.y))*burst.z*.65*expand;
        p.y+=burst.z*expand*(1.15-.38*f);
        intensity=(1.-smoothstep(.02,.98,f))*smoothstep(0.,.09,f);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp(17.*projectionMatrix[1][1]/gl_Position.w,3.,26.);
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(.69,1.4,1.14,intensity*(exp(-13.*r)+.29*exp(-4.*r)));
        #include <colorspace_fragment>
      }`
  })
  return {uniforms,sparks:new T.Points(motes,light)}
}

// A single mesh with separate UV ranges for tapered wood and folded leaves.
// World-space movement is shared at the branch tips so leaves stay attached.
function canopy(root,clock){
  const random=range(317),pos=[],uv=[],index=[],tips=[]
  const add=(p,u,v)=>{pos.push(p.x,p.y,p.z);uv.push(u,v)}
  function quad(i,n){index.push(i,i+1,i+n,i+1,i+1+n,i+n)}
  const vertical=V(0,1,0)
  function branch(points,r0,r1){
    const curve=new T.CatmullRomCurve3(points)
    const n=points.length*(r0>.02?6:3),frames=curve.computeFrenetFrames(n,false)
    for(let i=0;i<=n;i++){
      const t=i/n,mid=curve.getPointAt(t)
      const stem=r0>.04
      const taper=stem?1+.45*Math.exp(-t*29)+.09*Math.sin(21*t):1
      const width=Math.max(.0024,r1+(r0-r1)*(1-t)**1.23*taper)
      for(let j=0;j<=7;j++){
        const a=j*TAU/7
        const r=width*(stem?1+.119*Math.cos(3*a+10*t):1)
        if(i<n&&j<7)quad(pos.length/3,8)
        add(mid.clone().addScaledVector(frames.normals[i],r*Math.cos(a))
          .addScaledVector(frames.binormals[i],r*Math.sin(a)),2+j/7,t)
      }
    }
    return curve
  }
  // The spreading axis lies along the corner diagonal. Keep the tree shallow
  // towards the aisle but let the silhouette arch over the sides of the base.
  const P=(u,h,d=0)=>{
    // Spread the upper forks and curl the tips away from both equipment racks.
    u*=1+.31*T.MathUtils.smoothstep(h,.31,.77)
    d+=(u<0?.211:.139)*T.MathUtils.smoothstep(Math.abs(u),.39,.88)
    return V(.7071*(u+d),h,.7071*(d-u))
  }
  function leaf(base,dir,size){
    const start=pos.length/3
    // A pleated fan on a slender petiole, with a notch between its two lobes.
    const side=V().crossVectors(vertical,dir).normalize().applyAxisAngle(dir,random(-1.28,1.28))
    const face=V().crossVectors(dir,side)
    const curl=random(-.25,.26),fan=random(.56,.87),tint=Math.floor(random(0,9))
    for(const [i,t] of [0,.22,.51,.81,1].entries()){
      for(let j=-5;j<=5;j++){
        const u=j/5,a=u*fan,r=Math.max(.018,t-.22)
        const l=r*(1-.17*(j===0?t:0)-.054*u*u+.019*Math.cos(j*3))
        const p=base.clone().addScaledVector(dir,size*(Math.min(.22,t)+l*Math.cos(a)))
          .addScaledVector(side,size*l*Math.sin(a))
          .addScaledVector(face,size*l*(curl*t+.16*u*u+.032*(j%2)))
        p.y-=size*.27*t*t
        if(i<4&&j<5)quad(pos.length/3,11)
        add(p,u*.5+.5,t+2*tint)
      }
    }
    tips.push({base,size,start,end:pos.length/3})
  }
  // A short bole divides into several ascending leaders. Each fork starts
  // on its parent spline so the transmitting fibres meet at the joint.
  const trunk=branch([P(0,0),P(-.025,.185,.009),P(-.014,.318,.016),
    P(.018,.417,.022),P(.048,.512,.036)],.053,.027)
  for(let j=0;j<5;j++){
    const a=j*TAU/5
    branch([trunk.getPointAt(.17),P(.049*Math.cos(a)-.014,.018,.055*Math.sin(a)),
      P(.11*Math.cos(a),-.028,.11*Math.sin(a))],.022,.006)
  }
  function fork(parent,t,r,end,points){
    return branch([parent.getPointAt(t),...points.map(p=>P(...p))],r,end)
  }
  const left=fork(trunk,.71,.034,.006,[[-.172,.512,.004],[-.29,.724,.01],[-.404,.896,.05],[-.56,1.071,.11]])
  const high=fork(trunk,.89,.026,.005,[[-.043,.703,-.085],[-.15,.97,-.132],[-.199,1.252,-.083],[-.316,1.461,-.028]])
  const middle=fork(trunk,1,.027,.006,[[.056,.818,.057],[.158,1.115,.028],[.139,1.424,.009],[.066,1.603,-.013]])
  const right=fork(trunk,.81,.031,.006,[[.204,.583,.081],[.338,.814,.086],[.422,1.027,.055],[.544,1.197,.075]])
  const near=fork(trunk,.94,.018,.003,[[.015,.742,.163],[-.046,1.006,.221],[-.199,1.214,.191]])
  // Uneven groups of short leafy shoots. Leave clear gaps between canopies.
  function spray(stem,count,spread=.126){
    const angle=random(0,TAU)
    for(let j=0;j<count;j++){
      const t=.49+.51*(j+random(.17,.99))/count
      const origin=stem.getPointAt(t),direction=stem.getTangentAt(t)
      const a=angle+j*2.39996+random(-.38,.38)
      const out=V(Math.cos(a),0,Math.sin(a)).addScaledVector(direction,.71).normalize()
      const tip=origin.clone().addScaledVector(out,spread*random(.61,1.12))
      tip.y+=random(.015,.118)
      const elbow=origin.clone().lerp(tip,.53).addScaledVector(direction,.023)
      elbow.y-=.023
      const twig=branch([origin,elbow,tip],.0046,.0024)
      const leaves=Math.floor(random(3,7))
      for(let k=0;k<leaves;k++){
        const bud=twig.getPointAt(.26+.74*k/(leaves-1))
        const b=a+k*2.4+random(-.42,.42)
        const v=V(Math.cos(b),random(-.19,1.39),Math.sin(b)).addScaledVector(out,.58)
        leaf(bud,v.normalize(),random(.073,.131))
      }
    }
  }
  const fans=[
    [left,.32,[[-.361,.653,.072],[-.56,.731,.12],[-.675,.854,.183]],4],
    [left,.58,[[-.381,1.02,.024],[-.445,1.232,.059]],4],
    [left,.75,[[-.54,.931,.112],[-.669,1.023,.184]],3],
    [high,.32,[[-.229,.946,-.101],[-.354,1.074,-.068]],3],
    [high,.61,[[-.088,1.277,-.11],[-.026,1.49,-.066]],5],
    [high,.75,[[-.364,1.335,.003],[-.472,1.386,.084]],3],
    [near,.37,[[-.143,.907,.189],[-.283,.979,.148]],3],
    [middle,.36,[[.246,1.073,-.039],[.288,1.269,-.084],[.25,1.474,-.036]],4],
    [middle,.58,[[.034,1.261,.137],[-.072,1.372,.182]],3],
    [middle,.8,[[.188,1.502,.117],[.243,1.55,.151]],3],
    [right,.27,[[.402,.727,.116],[.564,.782,.157],[.674,.935,.172]],5],
    [right,.47,[[.309,.996,.189],[.353,1.153,.215]],3],
    [right,.65,[[.531,.989,.081],[.646,1.114,.188]],3],
    [right,.74,[[.384,1.231,.103],[.422,1.408,.07]],4]
  ]
  for(const [parent,t,points,n] of fans){
    spray(fork(parent,t,.015-.008*t,.0015,points),n)
  }
  for(const stem of [left,high,middle,right,near])spray(stem,5,.119)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const {uniforms,sparks}=shedding(geo,tips,clock)
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    vertexShader:`
      attribute vec3 stemPoint;
      attribute vec4 fallEvent;
      uniform float clock,cycle;
      varying vec2 leafUV;
      varying vec3 n,v;
      varying float h,drift;
      mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        vec3 p=position;
        vec3 N=normal;
        drift=0.;
        // A gust crosses the crown diagonally. A leaf inherits the exact
        // stem displacement, then twists about its petiole with a small lag.
        vec3 root=uv.x<1.5?stemPoint:position;
        float wind=clock*1.32-dot(root,vec3(2.7,1.25,-1.9));
        float gust=.66+.23*sin(.44*wind+.38*clock)+.11*sin(wind*1.63);
        float bend=root.y*root.y*.0135*gust;
        vec2 shift=bend*vec2(sin(wind)+.29*sin(.67*wind+.16*clock),.61*cos(.87*wind));
        if(uv.x<1.5){
          float tip=mod(uv.y,2.);
          float seed=floor(uv.y*.5);
          float phase=wind*2.53+seed*1.18+.43*sin(.58*clock+seed);
          float flex=gust*(.13*sin(phase)+.048*sin(phase*1.81+seed));
          mat2 flutter=turn(flex*tip);
          p.xy=root.xy+flutter*(position.xy-root.xy);
          N.xy=flutter*N.xy;
          p.z+=tip*tip*gust*.009*cos(phase*.83);
        }
        p.xz+=shift;
        if(fallEvent.y>0.){
          float age=mod(clock-fallEvent.x,cycle);
          float f=min(1.,age/fallEvent.y);
          float arrive=smoothstep(.91,1.,f);
          if(f<1.){
            float phase=age*4.35+fallEvent.x;
            float swing=sin(f*3.141593);
            vec3 center=mix(stemPoint,vec3(fallEvent.z,0.,fallEvent.w),f*f*(2.-f));
            center.y=stemPoint.y*(1.-f*(.52+.48*f))+.035*swing*sin(phase);
            center.xz+=swing*(vec2(.078)+vec2(.094*sin(phase),.077*cos(phase*.75)));
            mat2 yaw=turn(f*5.+swing*sin(phase));
            mat2 roll=turn(swing*.96*sin(phase)+f*3.14);
            vec3 rel=position-stemPoint;
            rel.xz=yaw*rel.xz;rel.xy=roll*rel.xy;
            N.xz=yaw*N.xz;N.xy=roll*N.xy;
            p=center+rel*(1.-arrive)+(p-position)*(1.-smoothstep(0.,.23,f));
            drift=smoothstep(0.,.22,f)+arrive;
          }else{
            vec3 bud=stemPoint+vec3(shift.x,0.,shift.y);
            p=bud+(p-bud)*smoothstep(.45,2.6,age-fallEvent.y);
          }
        }
        leafUV=uv;
        h=p.y;
        n=normalMatrix*N;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        v=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 leafUV;
      varying vec3 n,v;
      varying float h,drift;
      uniform float clock;
      void main(){
        vec3 N=normalize(n);
        float rim=1.-abs(dot(N,normalize(v)));
        vec3 key=mat3(viewMatrix)*normalize(vec3(-.62,1.,-.38));
        float sweep=exp(-pow(abs(fract(h*.43-clock*.101)-.5)*25.,2.));
        float scan=sin(466.*h-clock*1.8)*(1.-smoothstep(.003,.014,fwidth(h)));
        vec3 light;
        float alpha;
        if(leafUV.x>1.5){
          float strand=pow(.5+.5*cos(leafUV.x*43.982+leafUV.y*5.),7.);
          // Let a subpixel twig carry the average light of its fibres.
          float fine=smoothstep(.032,.156,fwidth(leafUV.x));
          float fiber=mix(strand,.48,fine);
          float edge=rim*rim;
          float flow=pow(.5+.5*cos(leafUV.x*18.85+h*6.-clock*1.82),4.);
          float core=.08+.49*edge+.28*fiber+.16*flow+.24*sweep+.36*exp(-h*6.)+.07*fine;
          light=mix(vec3(.064,.83,.8),vec3(.61,1.,.56),smoothstep(.09,1.35,h))*core;
          alpha=.114+.51*edge+.148*fiber+.068*flow+.142*sweep+.075*exp(-h*3.)+.09*fine;
        }else{
          float t=mod(leafUV.y,2.),u=abs(leafUV.x*2.-1.);
          float seed=floor(leafUV.y*.5)/8.;
          float edge=smoothstep(.82,1.,u);
          float line=abs(fract(9.*u)-.5);
          float vein=(1.-smoothstep(.017,.089,line))*(1.-smoothstep(.13,.39,fwidth(line)));
          float lip=smoothstep(.8,1.,t);
          float gold=smoothstep(.29,1.04,seed*.67+t*.26+h*.117);
          vec3 base=mix(vec3(.029,.57,.431),vec3(.95,.84,.157),gold);
          float sun=.51+.49*abs(dot(N,key));
          float veins=.22*edge+.17*vein+.145*rim*rim+.52*lip;
          light=base*(.29+.6*t)*sun+mix(vec3(.19,.81,.62),vec3(1.,.91,.38),gold)*(veins+.29*sweep);
          alpha=.29+.10*seed+.29*lip+.18*edge+.18*sweep+.36*drift;
        }
        gl_FragColor=vec4(light*(1.+.17*scan)+vec3(.18,.65,.39)*drift,clamp(alpha*(1.+.16*scan),0.,1.));
        #include <colorspace_fragment>
      }`
  })
  const crown=mesh(root,geo,material,0,.357,0)
  crown.add(sparks)
  crown.scale.set(.88,1.045,.88)
  crown.name='botanical-projection'
}


export function projectedTree(root,clock){
  root.name='botanical-projector'
  projector(root)
  canopy(root,clock)
}
