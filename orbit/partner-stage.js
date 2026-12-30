import * as T from './vendor/three.module.min.js'

// Stars and orbit markers share one instanced layer. Offscreen margins
// keep wrapping invisible even on tall displays.
function skyLights(clock,aspect){
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{clock,aspect},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock,aspect;
      attribute vec4 lightData;
      varying vec2 local;
      varying vec3 light;
      varying float flare;
      float randomLevel(float n){
        return fract(sin(n*12.79)*4375.23);
      }
      void main(){
        vec2 p=lightData.xy;
        float phase=lightData.z,depth=lightData.w;
        float size;
        flare=0.;
        if(depth>=0.){
          // Interpolate between unrelated brightness targets instead of
          // pulsing the entire field at one frequency.
          float beat=phase+clock*(.50+.72*fract(phase*.17));
          float k=floor(beat);
          float flicker=mix(randomLevel(k),randomLevel(k+1.),smoothstep(0.,1.,fract(beat)));
          float velocity=(.0026+.0068*depth)*min(1.,aspect+.28);
          p.x=mod(p.x+clock*velocity,aspect+.04)-.02;
          p.y+=.009*sin(phase+clock*(.17+.12*depth));
          float r=max(1.4,aspect*1.55),dx=p.x-aspect*.5;
          float horizon=.565+r-sqrt(r*r-dx*dx);
          float fade=1.-smoothstep(horizon-.064,horizon+.015,p.y);
          float power=.11+.93*flicker*flicker;
          flare=smoothstep(.52,1.,depth);
          size=.0055+.006*depth+.0025*flare*flicker;
          light=mix(vec3(.37,.65,1.),vec3(.85,.87,1.),fract(phase*.323))
               *fade*power*(.26+.94*depth);
        }else{
          // Follow the upper arc of the same circle drawn on the sky map.
          float u=fract(phase-clock*depth);
          float x=u*aspect;
          float r=max(1.4,aspect*1.55)+.077;
          p=vec2(x,p.y-sqrt(r*r-(x-p.x)*(x-p.x)));
          size=.016;
          flare=.85;
          light=mix(vec3(.32,.7,1.),vec3(1.,.61,.23),step(.5,phase))
               *.62*smoothstep(0.,.07,min(u,1.-u));
        }
        local=position.xy;
        // Keep the front face winding when translating from canvas to NDC.
        p+=size*vec2(local.x,-local.y);
        gl_Position=vec4(2.*p.x/aspect-1.,1.-2.*p.y,.999,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      varying vec3 light;
      varying float flare;
      void main(){
        float d=dot(local,local);
        vec2 q=abs(local);
        float crossLight=exp(-min(q.x,q.y)*28.-max(q.x,q.y)*4.);
        float intensity=exp(-55.*d)+flare*(.23*exp(-5.*d)+.58*crossLight);
        gl_FragColor=vec4(light*intensity,1.);
        #include <colorspace_fragment>
      }`
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=-2
  function place(data){
    geometry.dispose()
    geometry.setAttribute('lightData',new T.InstancedBufferAttribute(new Float32Array(data),4))
    geometry.instanceCount=data.length/4
  }
  return {mesh,place}
}

// Project the sphere and its tilted equatorial plane in a small screen-space
// patch. The sky keeps its framing while the user turns or zooms the lamb.
function ringedPlanet(clock,aspect){
  const planet=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{clock,aspect},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float aspect;
      varying vec2 p;
      void main(){
        float unit=min(1.,aspect);
        // Ease away from the ears on tablets without a jump at a breakpoint.
        vec2 center=mix(vec2(.846*aspect,.781),vec2(.78*aspect,.725),smoothstep(1.32,1.82,aspect));
        const float angle=.36;
        p=3.25*position.xy;
        vec2 offset=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
        vec2 uv=(center+.061*unit*offset)/vec2(aspect,1.);
        gl_Position=vec4(uv*2.-1.,.998,1.);
      }`,
    fragmentShader:`
      uniform float clock;
      varying vec2 p;
      const float tilt=.265;
      float strand(float r,float radius,float w,float aa){
        return (1.-smoothstep(max(0.,w-aa),w+aa,abs(r-radius)))*min(1.,w/aa);
      }
      void main(){
        float d=length(p),edge=max(.001,fwidth(d)*.6);
        float disk=1.-smoothstep(1.-edge,1.+edge,d);
        float incline=sqrt(1.-tilt*tilt);
        vec3 sun=normalize(vec3(-.6,.83,-.17));
        vec3 amber=vec3(1.,.59,.26);
        vec2 ring=vec2(p.x,p.y/tilt);
        float r=length(ring),aa=max(.001,.55*fwidth(r));

        // Use spherical longitude to carry the wavy bands around the limb.
        vec3 n=vec3(p,sqrt(max(0.,1.-d*d)));
        float latitude=n.y*incline+n.z*tilt;
        float longitude=atan(n.x,n.z*incline-n.y*tilt+.00001)-clock*.29;
        float belt=latitude+.043*sin(3.*longitude+latitude*6.)+.021*sin(5.*longitude-latitude*8.);
        float clouds=.55*sin(18.*belt)+.23*sin(39.*belt+.7)+.18*sin(69.*belt);
        float day=smoothstep(-.36,.95,dot(n,sun));
        vec3 night=vec3(.011,.017,.057);
        vec3 surface=mix(night,vec3(.41,.185,.126),day);
        surface+=vec3(1.,.64,.35)*(.024+.086*day)*(.67+clouds);
        float rim=pow(1.-n.z,2.);
        surface+=vec3(1.,.69,.38)*(.7*day*day*day+.85*rim*day);
        surface+=vec3(.17,.17,.34)*rim;
        // The far half of the rings is occulted by the globe. A trailing
        // sweep of reflected light follows the ring plane around it.
        float dust=.14*strand(r,1.68,.247,aa)+.37*strand(r,1.71,.072,aa)
                  +.72*strand(r,1.49,.022,aa)+.62*strand(r,1.96,.021,aa)
                  +.33*strand(r,1.35,.018,aa);
        float azimuth=atan(ring.y,ring.x+.00001);
        float shine=pow(.5+.5*cos(azimuth-clock*.55+1.73),18.);
        vec3 point=vec3(p,-ring.y*incline);
        float alongRay=max(0.,dot(-point,sun));
        float shade=smoothstep(.85,1.11,length(point+alongRay*sun));
        float coverage=clamp(dust*(.79+.46*shine),0.,1.)*(p.y<0.?1.:1.-disk);
        vec3 gold=mix(amber,vec3(1.5,1.13,.68),shine)*(.32+.68*shade);
        float halo=.19*exp(-.66*d*d)+.08*exp(-4.*abs(d-1.));
        vec3 color=mix(amber*halo,surface,disk);
        float alpha=mix(halo,1.,disk);
        color=mix(color,gold,coverage);
        alpha=mix(alpha,1.,coverage);
        gl_FragColor=vec4(color/max(alpha,.0001),alpha);
        #include <colorspace_fragment>
      }`
  }))
  planet.frustumCulled=false
  planet.renderOrder=-1
  return planet
}

// The atmospheric gradient and orbit tracks only change with the viewport.
function sky(clock){
  const canvas=document.createElement('canvas')
  const ratio={value:1}
  const lights=skyLights(clock,ratio)
  const planet=ringedPlanet(clock,ratio)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  let aspect=0
  function resize(a){
    if(aspect===a)return
    // A WebGL texture's storage dimensions cannot change after first use.
    if(aspect)map.dispose()
    aspect=a
    ratio.value=a
    const w=canvas.width=Math.min(2048,Math.ceil(innerWidth*1.5))
    const h=canvas.height=Math.min(2048,Math.ceil(innerHeight*1.5))
    const c=canvas.getContext('2d')
    c.setTransform(w/a,0,0,h,0,0)
    let seed=431
    const random=()=>(seed=seed*16807%2147483647)/2147483647
    const tau=Math.PI*2
    function glow(x,y,r,stops){
      const g=c.createRadialGradient(x,y,0,x,y,r)
      stops.forEach(([t,color])=>g.addColorStop(t,color))
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
    }
    c.fillStyle='#050e20';c.fillRect(0,0,a,1)
    glow(a*.5,.5,.74,[[0,'#336695'],[.57,'#123256'],[1,'#06132800']])
    glow(a*.83,.28,.57,[[0,'#4d477a77'],[1,'#16173200']])
    const points=[]
    for(let i=0;i<(a+.04)*590;i++){
      points.push(random()*(a+.04),random()*.74-.01,random()*853,random()**6)
    }
    // Atmospheric limb, with several thin, slightly inclined orbital traces.
    const radius=Math.max(1.4,a*1.55)
    const y=.565+radius
    glow(a/2,y,radius+.17,[[0,'#061024'],[(radius-.22)/(radius+.17),'#091b37'],
      [(radius-.019)/(radius+.17),'#235184'],[radius/(radius+.17),'#77d6ff'],
      [(radius+.004)/(radius+.17),'#387aceaa'],[1,'#285acd00']])
    for(let i=0;i<3;i++){
      const cx=a*(.5-.21*i),cy=y+.03*i
      if(i===0)points.push(cx,cy,.09,-1/34)
      if(i===1)points.push(cx,cy,.69,-1/47)
      c.strokeStyle=['#87c8ff3b','#92c9ff70','#ffdda95c'][i];c.lineWidth=.00085
      c.beginPath();c.arc(cx,cy,radius+.077,0,tau);c.stroke()
    }
    lights.place(points)
    map.needsUpdate=true
  }
  return {map,resize,lights:lights.mesh,planet}
}

export function partnerStage(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.03,6)
  const clock={value:0},stars=sky(clock)
  scene.background=stars.map
  scene.add(stars.lights,stars.planet)
  const base=new T.Mesh(new T.PlaneGeometry(1.12,1.12),new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float clock;
      varying vec2 p;
      float r,aa;
      float ring(float radius,float w){
        return 1.-smoothstep(max(0.,w-aa),w+aa,abs(r-radius));
      }
      void main(){
        r=length(p);aa=fwidth(r)*.62;
        float a=atan(p.y,p.x);
        vec3 blue=vec3(.15,.68,1.2),gold=vec3(1.3,.72,.29);
        float lit=.35+.65*pow(abs(cos(a*3.+.61)),6.);
        vec3 c=vec3(.012,.042,.093)+vec3(.024,.059,.089)*lit;
        c+=blue*(.17*exp(-r*8.)+.21*exp(-abs(r-.265)*75.));
        c+=blue*(.19*ring(.214,.0009)+.65*ring(.256,.0009)+lit*ring(.266,.002));
        float sheen=smoothstep(.76,1.,cos(2.*a-.39*clock+.8));
        c+=blue*sheen*(.34*ring(.266,.002)+.047*exp(-abs(r-.266)*94.));
        c+=gold*(ring(.237,.001)*.63+ring(.29,.002)*step(.94,cos(6.*a)));
        float ticks=1.-smoothstep(.12,.32,abs(sin(96.*a)));
        c+=blue*(ring(.282,.005)*ticks*.59+ring(.309,.0009)*.49);
        c+=blue*(ring(.36,.0008)*.23+ring(.42,.001)*.12);
        gl_FragColor=vec4(c,1.-smoothstep(.272,.47,r));
        #include <colorspace_fragment>
      }`
  }))
  base.rotation.x=-Math.PI/2
  scene.add(base)
  const rim=new T.Mesh(new T.CylinderGeometry(.27,.266,.017,128,1,true),
    new T.MeshBasicMaterial({color:0x244468}))
  rim.position.y=-.009
  scene.add(rim)
  function frame(yaw,pitch,zoom,dt=0){
    clock.value+=Math.min(dt,.075)
    camera.aspect=innerWidth/innerHeight
    stars.resize(camera.aspect)
    const distance=1.085
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      .multiplyScalar(distance)
    camera.position.y+=.185
    camera.lookAt(0,.185,0)
    const short=innerHeight<=590
    camera.zoom=Math.min(short?.88:.925,camera.aspect*1.28)*zoom
    camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*(short?.026:innerWidth<=680?.012:.049),innerWidth,innerHeight)
    camera.updateMatrixWorld()
  }
  return {scene,camera,frame}
}
