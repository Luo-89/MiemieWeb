import * as T from './vendor/three.module.min.js'
import {place,group,mesh,box,ring,glow,panelGlow,lightBars,night,black,nickel,steel,ice,blue,ink,gold,batch} from './hardware.js'

export function chamber(root,clock,bpm) {
  const ripple=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock,rate:{value:bpm/60}},
    vertexShader:`varying vec2 local;
      void main(){
        local=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 local;
      uniform float clock,rate;
      void main(){
        float t=fract(clock*rate-.18);
        float r=length(local);
        float d=r-(.11+t*.96);
        float intensity=smoothstep(0.,.09,t)*(1.-smoothstep(.48,.97,t));
        float glow=exp(-d*d*53.)*.44+exp(-d*d*1150.)*.91;
        gl_FragColor=vec4(.18,.74,1.32,intensity*glow);
        #include <colorspace_fragment>
      }`
  })
  const wave=mesh(root,new T.RingGeometry(.04,1.09,96),ripple,0,.934,0)
  wave.rotation.x=-Math.PI/2
  wave.renderOrder=4
  glow(root,0,.864,0,1.12,.46,0x5ddfff,1)
  glow(root,0,4.3,0,2.25,1.38,0x418dff,.36)
  const glass=new T.CylinderGeometry(1.219,1.219,3.6,128,1,true)
  for (const back of [true,false]){
    const glassMat=new T.ShaderMaterial({
      side:back?T.BackSide:T.FrontSide,transparent:true,depthWrite:false,blending:back?T.NormalBlending:T.AdditiveBlending,
      uniforms:{clock},
      vertexShader:`
        varying vec3 n,v;
        varying vec2 st;
        void main(){
          n=normalMatrix*normal;
          vec4 mv=modelViewMatrix*vec4(position,1.);
          v=-mv.xyz;
          st=uv;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        varying vec2 st;
        #include <common>
        varying vec3 n,v;
        uniform float clock;
        float bell(float x){return exp(-x*x);}
        void main(){
          float d=clamp(abs(dot(normalize(n),normalize(v))),0.,1.);
          float y=clamp(st.y,0.,1.);
          float cap=pow(abs(2.*y-1.),9.);
          vec3 N=normalize(n),V=normalize(v);
          vec3 worldR=inverseTransformDirection(reflect(-V,N),viewMatrix);
          float u=dot(N,vec3(V.z,0.,-V.x))/max(length(V.xz),.00001);
          float ray=.68+.18*sin(34.*u+clock*.56)+.12*sin(67.*u-clock*.33);
          vec3 c=vec3(.0);
          ${back?`
            c=vec3(.021,.052,.094)+vec3(.017,.113,.22)*(ray*(.11+.61*y*y)+.41*(1.-d)+.47*cap);
            c+=vec3(.26,.77,1.)*bell(u*4.)*cap;
            c+=vec3(.046,.32,.67)*bell(u*6.)*(pow(y,6.)+.7*pow(1.-y,7.));
          `:`
            c=vec3(.62,.77,1.)*(.68*pow(1.-d,3.)+cap*.24);
            c+=vec3(.53,.83,1.)*(.073*bell((u+.78)*17.)+.28*bell((u+.92)*70.)+.23*bell((u-.94)*65.)+.076*bell((u-.87)*34.))*(.85+.15*sin(y*5.));
            // The inner quartz tube catches the same ceiling strips as the
            // outer laminate. Only the blue caustic remains on the fluid.
            float a=atan(worldR.x,worldR.z);
            float returnLight=bell((a+1.63)*14.)+.81*bell((a-1.57)*16.);
            float sliver=bell((a+1.76)*36.)+.7*bell((a-1.68)*34.);
            c+=vec3(.39,.61,.93)*(.135*returnLight+.179*sliver)*(.22+.78*cap+.4*bell((y-.798)*5.));
            c+=vec3(.17,.55,.97)*.06*ray*pow(y,4.);
            c+=vec3(.49,.77,1.)*(.41*bell((abs(u)-.87)*53.)*bell((y-.936)*14.)+.53*bell((abs(u)-.96)*82.));
          `}
          gl_FragColor=vec4(pow(max(c,vec3(0.)),vec3(1.95)),${back?'.83':'1.'});
        }`
    })
    mesh(root,glass,glassMat,0,2.595,0).renderOrder=back?2:7
  }
  batch(root)
}

// Reveal the plotted data from its lower edge without stretching labels.
// The glass stays at the same 16:9 aspect and world position during the lift.
export function projectedChart(parent,map){
  const amount={value:0}
  const glass=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide})
  glass.onBeforeCompile=shader=>{
    shader.uniforms.lift=amount
    shader.fragmentShader='uniform float lift;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        vec2 q=min(vMapUv,1.-vMapUv)*vec2(1.77778,1.);
        float edge=min(q.x,q.y);
        float outline=1.-smoothstep(.002,.005,edge);
        float bracket=1.-smoothstep(.052,.055,max(q.x,q.y));
        outgoingLight+=vec3(.21,.55,.83)*outline*(.39+bracket);
        float height=1.19*lift-.09;
        diffuseColor.a=(.94+.05*outline)*(1.-smoothstep(-.08,.08,vMapUv.y-height));
        #include <opaque_fragment>
      `)
  }
  const pane=mesh(parent,new T.PlaneGeometry(1.252,.70425),glass,0,1.4,1.18)
  pane.name='display'
  pane.renderOrder=10
  return t=>{amount.value=t;pane.visible=t>.001}
}

export function monitor(root,map) {
  const w=3.15,h=w*.5625
  const y=2.52
  const frame=group(root,0,y,0)
  frame.rotation.x=-.045
  box(frame,night,w+.235,h+.25,.25,0,0,-.085,.1)
  box(frame,nickel,w+.172,h+.173,.109,0,0,.035,.051)
  box(frame,black,w+.141,h+.142,.103,0,0,.058,.046)
  mesh(frame,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),0,0,.112).name='display'
  const bars=[]
  for(const s of [-1,1]){
    box(frame,steel,.102,h*.48,.266,s*(w/2+.11),0,-.034,.034)
    bars.push([ice,.016,h*.29,s*(w/2+.116),0,.109])
    panelGlow(frame,s*(w/2+.116),0,.112,.165,h*.69,0x329fff,.57)
    bars.push([blue,w*.28,.013,s*w*.335,-h*.5-.04,.126])
    for(const k of [-1,1]){
      bars.push([ice,.117,.013,s*(w*.5-.045),k*(h*.5+.011),.123])
      bars.push([ice,.013,.109,s*(w*.5+.008),k*(h*.5-.04),.123])
    }
  }
  for(let i=-2;i<=2;i++)bars.push([i===0?gold:ink,.036,.016,.062*i,-h*.5-.04,.125])
  lightBars(frame,bars)
}

