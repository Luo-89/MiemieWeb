import * as T from './vendor/three.module.min.js'

// Convert the original model's screen coordinates to the chamber's local space.
export function infant(chamber, profile, bpm, clock) {
  const {dots,heart} = MiePreview.infantCloud(76000)
  const spin = new T.Group(), pose = new T.Group()
  chamber.add(spin)
  spin.add(pose)
  pose.rotation.z = T.MathUtils.degToRad(profile.tiltDegrees)
  pose.scale.setScalar(.00364)
  pose.position.x = -.123
  const uniforms = { clock, pulse:{value:0}, pixels:{value:1} }
  const model = new T.BufferGeometry()
  const buffer = new T.InterleavedBuffer(dots,8)
  for(const [name,dim,offset] of [['position',3,0],['normal',3,3],['tone',1,6],['seed',1,7]]) {
    model.setAttribute(name,new T.InterleavedBufferAttribute(buffer,dim,offset))
  }
  const common = `
    uniform float clock, pulse, pixels;
    varying vec3 light;
    vec4 projectPoint(vec3 p){
      p.x += 3.*sin(2.*clock)*exp(-dot(p.xy,p.xy)/12500.);
      return projectionMatrix*modelViewMatrix*vec4(p.x,-p.y,p.z,1.);
    }
    // Cull before computing a perspective point diameter. A sideways
    // glance can put the entire point cloud across the eye plane.
    bool outside(vec4 clip){
      return clip.w<.08 || any(greaterThan(abs(clip.xy),vec2(1.35*clip.w)));
    }
    void hidePoint(){
      gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=1.;
      light=vec3(0.);
    }`
  function points(geometry,vertexShader,fragmentShader,order,add=true) {
    const m = new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
      blending:add?T.AdditiveBlending:T.NormalBlending,
      vertexShader:common+vertexShader,
      fragmentShader:`varying vec3 light;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float r=dot(p,p);
          if(r>=.25)discard;
          ${fragmentShader}
        }`})
    const cloud=new T.Points(geometry,m)
    cloud.renderOrder=order
    // Position attributes use the original portrait coordinates. Culling
    // must use the recentered positions produced by the vertex shader.
    geometry.boundingSphere=new T.Sphere(new T.Vector3(),geometry===model?580:140)
    pose.add(cloud)
  }
  const surface=`
    attribute float seed,tone;
    void main(){
      vec3 p=position-vec3(406.,625.,0.);
      float f=abs(seed);
      if(seed<0.) p+=normal*(4.+4.*sin(2.*clock+f*321.));
      gl_Position=projectPoint(p);
      if(outside(gl_Position)){hidePoint();return;}
      vec3 n=normalize(normalMatrix*vec3(normal.x,-normal.y,normal.z));
      float rim=pow(max(0.,1.-abs(n.z)),2.);
      float key=max(0.,dot(n,vec3(.62,.67,.4)));
      float fill=max(0.,dot(n,vec3(-.51,.44,.74)));
      float k=pixels*projectionMatrix[1][1]/gl_Position.w;
      float face=smoothstep(410.,490.,position.x)*(1.-smoothstep(500.,560.,position.y));`
  points(model,surface+`
      if(seed<0.||n.z<0.){hidePoint();return;}
      light=(vec3(.005,.044,.098)+vec3(.041,.19,.43)*(.53*key*key+.32*fill*fill+1.71*rim)
         +vec3(.095,.19,.27)*face*fill)*max(.38,tone*tone);
      gl_PointSize=clamp(k*17.,2.2,48.);
    }`, 'gl_FragColor=vec4(light*light,.85*exp(-10.*r));',3,false)
  points(model,surface+`
      float flash=.8+.2*sin(721.*f+(1.1+f*2.)*clock);
      float glow=(.057+rim*1.23+.081*key*key+.067*fill)*tone*flash*smoothstep(-.13,.13,n.z);
      float mist=step(f,.11), spark=smoothstep(.967,1.,f);
      light=mix(vec3(.03,.41,1.),vec3(.35,.81,1.),f*.63)*glow;
      light*=mix(.26+.42*f+.4*spark,.14,mist)*min(1.,k*4.9);
      gl_PointSize=clamp(k*mix(2.3+3.*f+6.*rim+spark,24.,mist),1.08,64.);
    }`, 'gl_FragColor=vec4(light*vec3(.33,.49,.73)*(.8*exp(-16.*r)+exp(-60.*r)),1.);',4)
  const core=new T.BufferGeometry()
  const beats=new T.InterleavedBuffer(heart,4)
  core.setAttribute('position',new T.InterleavedBufferAttribute(beats,3,0))
  core.setAttribute('heat',new T.InterleavedBufferAttribute(beats,1,3))
  points(core,`
    attribute float heat;
    void main(){
      gl_Position=projectPoint(vec3(-11.,-26.,-21.)+position*(1.+pulse*.18));
      if(outside(gl_Position)){hidePoint();return;}
      float k=pixels*projectionMatrix[1][1]/gl_Position.w;
      gl_PointSize=clamp(k*(heat<0.?174.:13.),1.5,192.);
      light=vec3(1.,.34,.072)*(.76+pulse)*(heat<0.?.014:heat*.35);
    }`,'gl_FragColor=vec4(light*exp(-15.*r),1.);',5)
  return (seconds,height,yaw)=>{
    spin.rotation.y=yaw-.51+.07*Math.sin(seconds*.52)
    spin.position.y=2.59+.042*Math.sin(seconds*1.5)
    uniforms.pixels.value=height*.00364/2
    uniforms.pulse.value=MiePreview.pulsePower(seconds*bpm/60%1)
  }
}
