import {range} from './rhythm.js'
import * as T from './vendor/three.module.min.js'
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js'
import { Reflector } from './vendor/Reflector.js'

export const TAU = Math.PI*2
// Filter only the reflected light when the normal turns substantially
// within a pixel. Flat faces retain their detail and contrast.
export const metalAA=`
  vec3 variation=fwidth(normal);
  float resolved=1./(1.+46.*dot(variation,variation));
  vec3 specularSum=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
  vec3 broadReturn=vec3(.045,.057,.078)*(.14+.86*sqrt(diffuseColor.g))*metalnessFactor;
  vec3 limited=specularSum/(1.+(1.-resolved)*4.8*specularSum);
  outgoingLight+=mix(broadReturn,limited,.35+.65*resolved)-specularSum;
`
function alloy(color,roughness=.29,metalness=.72){
  const m=new T.MeshStandardMaterial({color,roughness,metalness})
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',metalAA+'\n#include <opaque_fragment>')
  }
  return m
}
export const paint=color=>new T.MeshBasicMaterial({color})
export const nickel=alloy(0xa9b4bf), steel=alloy(0x475567), night=alloy(0x17202e,.36,.49)
export const black=alloy(0x050a13,.54,.21), bronze=alloy(0xdb9861,.32,.6)
export const ice=paint(0xb0dfff), blue=paint(0x569ed2), ink=paint(0x20608c), gold=paint(0xffcb83)
export function place(parent,o,x=0,y=0,z=0) {
  parent.add(o)
  o.position.set(x,y,z)
  return o
}
export const group=(parent,...p)=>place(parent,new T.Group(),...p)
export const mesh=(parent,geo,mat,...p)=>place(parent,new T.Mesh(geo,mat),...p)
const boxShape=new T.BoxGeometry()
// Trim only small fittings on touch devices. Keep the large silhouettes
// at full density and never switch topology mid-flight.
export const touchGeometry=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches
function divisions(radius,full){
  if(!touchGeometry||radius>.22)return full
  return radius<.016?16:radius<.032?24:radius<.05?32:radius<.105?40:64
}
export function box(parent,mat,w,h,d,x,y,z,round=0) {
  if(round){
    const segments=touchGeometry&&Math.min(round,w/2,h/2,d/2)<=.011?1:2
    return mesh(parent,new RoundedBoxGeometry(w,h,d,segments,round),mat,x,y,z)
  }
  const m=mesh(parent,boxShape,mat,x,y,z)
  m.scale.set(w,h,d)
  return m
}
export function disk(parent,mat,r,y,h,top=r) {
  return mesh(parent,new T.CylinderGeometry(top,r,h,divisions(Math.max(top,r),96)),mat,0,y,0)
}
export function ring(parent,mat,r,y,t=.012,start=0,length=TAU) {
  const m=mesh(parent,new T.TorusGeometry(r,t,6,Math.ceil(divisions(r,112)*length/TAU)),mat,0,y,0)
  m.rotation.x=-Math.PI/2
  m.rotation.z=start
  return m
}
export function repeat(parent,count,fn,start=0) {
  for(let i=0;i<count;i++) {
    const g=group(parent)
    g.rotation.y=i*TAU/count+start
    fn(g,i)
  }
}
export function texture(w,h,draw) {
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  draw(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
const halo=texture(128,128,g=>{
  const grad=g.createRadialGradient(64,64,0,64,64,64)
  for(const [t,a] of [[0,1],[.08,.73],[.23,.35],[.55,.09],[1,0]]) grad.addColorStop(t,'rgba(255,255,255,'+a+')')
  g.fillStyle=grad
  g.fillRect(0,0,128,128)
})
export function glow(parent,x,y,z,w,h,color=0x329fff,opacity=.6) {
  const s=place(parent,new T.Sprite(new T.SpriteMaterial({map:halo,color,opacity,blending:T.AdditiveBlending,depthWrite:false})),x,y,z)
  s.scale.set(w,h,1)
  s.renderOrder=8
  return s
}
// Flush indicators need a halo parallel to the housing. A camera-facing
// sprite would cut through the panel as the camera moves past it.
export function panelGlow(parent,x,y,z,w,h,color,opacity){
  const material=new T.MeshBasicMaterial({map:halo,color,opacity,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false})
  const light=mesh(parent,new T.PlaneGeometry(w,h),material,x,y,z)
  light.renderOrder=8
  light.userData.ignoreHit=true
  return light
}
// A batch of rectangular emitters. The padded quads let even a sliver
// smaller than one pixel cover both neighbouring samples. Integrate
// each axis separately so a long light doesn't fade along its length.
const diffuser=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
  vertexShader:`
    varying vec2 coord;
    varying vec3 tint;
    void main(){
      coord=uv;tint=color;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec2 coord;
    varying vec3 tint;
    void main(){
      vec2 span=max(fwidth(coord),vec2(.002));
      vec2 overlap=min(coord+.5*span,vec2(.5))-max(coord-.5*span,vec2(-.5));
      vec2 weight=clamp(overlap/span,0.,1.);
      gl_FragColor=vec4(tint,weight.x*weight.y);
      #include <colorspace_fragment>
    }`
})
export function lightBars(parent,bars){
  const pos=[],uv=[],rgb=[],idx=[]
  for(const [mat,w,h,x,y,z] of bars){
    const i=pos.length/3
    const u=.5+Math.min(1.,h/w),v=.5+Math.min(1.,w/h)
    for(const [a,b] of [[-u,-v],[u,-v],[u,v],[-u,v]]){
      pos.push(x+a*w,y+b*h,z)
      uv.push(a,b)
      rgb.push(mat.color.r,mat.color.g,mat.color.b)
    }
    idx.push(i,i+1,i+2,i,i+2,i+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(idx)
  const lights=mesh(parent,geo,diffuser)
  lights.userData.ignoreHit=true
  return lights
}
// Reuse the batched quads and their existing spill. Each bar has four
// vertices; adjust linear radiance without changing the shared material.
export function indicator(bars,spill){
  const rgb=bars.geometry.attributes.color.setUsage(T.DynamicDrawUsage)
  const base=rgb.array.slice(),intensity=spill.material.opacity
  const previous=new Float32Array(rgb.count/4).fill(1)
  return levels=>{
    let peak=0,changed=false
    for(let i=0;i<previous.length;i++){
      const value=typeof levels==='number'?levels:levels[i]
      peak=Math.max(peak,value)
      if(Math.abs(value-previous[i])<.004)continue
      previous[i]=value
      for(let k=i*12;k<i*12+12;k++)rgb.array[k]=base[k]*value
      changed=true
    }
    if(changed)rgb.needsUpdate=true
    spill.material.opacity=intensity*peak
  }
}
export function lamp(parent,x,y,z,color,intensity,distance) {
  return place(parent,new T.PointLight(color,intensity,distance,1.6),x,y,z)
}
export function room(scene,clock,renderer) {
  // The studio light cards are also visible in the machined metal.
  const env=texture(1024,512,g=>{
    g.fillStyle='#102235';g.fillRect(0,0,1024,512)
    for(const [y,h,c] of [[64,100,'#437496'],[120,14,'#f0faff'],[219,12,'#77cfff'],[290,6,'#5386ad'],[380,15,'#a6cfff']]) {
      g.fillStyle=c;g.fillRect(0,y,1024,h)
    }
    for(let i=0;i<12;i++){
      g.fillStyle=['#f3faff','#7995b6','#050a0e'][i%3]
      g.fillRect(i*86,120,i%2?42:16,146)
    }
  })
  env.mapping=T.EquirectangularReflectionMapping
  scene.environment=env
  scene.environmentIntensity=.61
  scene.add(new T.HemisphereLight(0xd9e9ff,0x616779,.365))
  place(scene,new T.DirectionalLight(0xffecd3,1.629),-6,8,4)
  place(scene,new T.DirectionalLight(0xc3dfff,1.33),5,3,-5)
  lamp(scene,0,1.2,.23,0x3689ff,.55,1.3)
  const daylight=lamp(scene,-2.736,1.89,-1.795,0x9dcbff,4.64,3.935)
  const berth=lamp(scene,2.22,1.65,-.75,0x96bbff,1.368,3.6)
  const service=lamp(scene,-1.11,2.46,-1.78,0x79baff,1.33,2.48)
  lamp(scene,1.25,2.37,-2.09,0xfff2e7,.991,2.22)
  lamp(scene,1.586,2.659,-.184,0xffe3c9,.526,1.236)
  const floor=new Reflector(new T.CircleGeometry(8.07,128),{
    textureWidth:1,textureHeight:1,multisample:0,
    shader:{...Reflector.ReflectorShader,
      vertexShader:Reflector.ReflectorShader.vertexShader
        .replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec3 world;')
        .replace('vUv = textureMatrix', 'world=(modelMatrix*vec4(position,1.)).xyz; vUv = textureMatrix'),
      fragmentShader:`
      uniform highp sampler2D tDiffuse;
      uniform vec3 bot;
      uniform float clock;
      varying vec4 vUv;
      varying vec3 world;
      float bell(float x){return exp(-x*x);}
      float grain(vec2 st){
        vec3 a=fract(vec3(st.xyx)*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z)-.5;
      }
      // Mirror a finite fixture across the floor. The rough finish spreads
      // the light along the incident ray, including during sideways moves.
      float returnLight(vec3 source,float width,float span){
        vec2 ray=cameraPosition.xz-source.xz;
        float range=max(.01,length(ray));
        vec2 along=ray/range;
        vec2 hit=source.xz+ray*(source.y/(source.y+max(.025,cameraPosition.y)));
        vec2 delta=world.xz-hit;
        float dist=dot(delta,along);
        float crossRay=dot(delta,vec2(-along.y,along.x));
        float blur=width*(1.+.13*abs(dist));
        float stretch=span*clamp(range/(source.y+max(.04,cameraPosition.y))*.36,.37,1.47);
        // Outside both Gaussian lobes the contribution is below a
        // display step. Skip the occlusion and three exponents there.
        if(abs(dist)>3.5*stretch||abs(crossRay)>8.*blur)return 0.;
        // Attenuate light occluded by the central equipment.
        vec2 path=world.xz-source.xz;
        vec2 closest=source.xz+path*clamp(-dot(source.xz,path)/max(dot(path,path),.0001),0.,1.);
        float visible=smoothstep(.94,1.155,length(closest));
        return visible*bell(dist/stretch)*(.875*bell(crossRay/blur)+.125*bell(.41*crossRay/blur));
      }
      float noise(vec2 p){
        vec2 d=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(d),grain(d+vec2(1,0)),f.x),
                   mix(grain(d+vec2(0,1)),grain(d+1.),f.x),f.y);
      }
      void main(){
        vec2 p=vUv.xy/max(vUv.w,.0001);
        float r=length(world.xz);
        vec3 v=normalize(cameraPosition-world);
        float grazing=pow(clamp(1.-v.y,0.,1.),3.);
        float footprint=length(fwidth(world.xz));
        float coarse=noise(world.xz*14.1)*(1.-smoothstep(.028,.078,footprint));
        float breakup=coarse*.62+noise(world.xz*73.)*(1.-smoothstep(.003,.013,footprint));
        // Blur the live mirror in linear light. The broad lobe uses smaller
        // mip levels to keep distant fixtures from splitting into copies.
        float rough=.66+.28*coarse+.08*breakup;
        vec2 size=vec2(textureSize(tDiffuse,0));
        float scale=clamp(size.y/576.,.68,1.55);
        float lod=max(1.42,.79+1.39*rough+.78*grazing+log2(scale));
        vec2 texel=scale/size;
        p+=texel*vec2(1.43,2.99)*breakup;
        vec2 stepUV=vec2(0.,texel.y*3.74*(.36+rough+grazing));
        // Integrate the shoulder of the reflected strip in two symmetric
        // pairs. The centre stays crisp while the distant lobe is band-limited.
        vec3 c=textureLod(tDiffuse,p,lod-.6).rgb*.30;
        c+=.218*(textureLod(tDiffuse,p+stepUV,lod+.46).rgb+textureLod(tDiffuse,p-stepUV,lod+.46).rgb);
        c+=.132*(textureLod(tDiffuse,p+2.38*stepUV,lod+1.15).rgb+textureLod(tDiffuse,p-2.38*stepUV,lod+1.15).rgb);
        float fresnel=.187+.611*grazing;
        vec3 col=c*vec3(.864,.904,.989)*fresnel+vec3(.0047,.0085,.0141);
        vec3 warm=vec3(1.,.918,.872),blue=vec3(.184,.488,1.);
        float skirt=smoothstep(1.057,1.245,r);
        // Fixture positions are in metres, independent of the view and zoom.
        col+=warm*.542*returnLight(vec3(-2.096,.745,-2.396),.061,1.49);
        col+=warm*.378*returnLight(vec3(2.024,.777,-2.39),.054,1.22);
        col+=warm*.229*returnLight(vec3(3.289,.519,-.91),.065,.864);
        col+=warm*.178*returnLight(vec3(-2.33,.289,-.858),.064,.252);
        col+=blue*.251*returnLight(vec3(-3.17,.703,-1.79),.084,1.058);
        col+=blue*.211*returnLight(vec3(2.218,.68,-1.987),.067,1.17);
        col+=blue*.162*returnLight(vec3(-1.695,.705,-1.781),.078,.74);
        col+=blue*(.083+.034*sin(clock*.31))*returnLight(vec3(-2.74,1.905,-1.927),.296,1.33);
        col+=warm*.444*returnLight(vec3(0.,.087,1.162),.055,.35);
        for(int i=-1;i<=1;i+=2){
          float side=float(i);
          col+=blue*.224*returnLight(vec3(.671*side,.118,1.01),.048,.297);
          col+=warm*.188*returnLight(vec3(1.084*side,.179,.557),.039,.314);
          col+=blue*.086*returnLight(vec3(1.217*side,.161,-.169),.098,.453);
        }
        col+=vec3(.026,.312,.923)*returnLight(bot,.069,.28)*.772;
        col+=vec3(.014,.022,.042)*bell((r-1.52)*9.);
        // Micromachined hex tread. Antialias and fade where the cells
        // disappear below the pixel footprint at shallow viewing angles.
        vec2 st=world.xz*17.5;
        vec2 grid=vec2(1.,1.73205);
        vec2 s1=mod(st,grid)-grid*.5,s2=mod(st+grid*.5,grid)-grid*.5;
        vec2 cell=dot(s1,s1)<dot(s2,s2)?s1:s2;
        vec2 hex=abs(cell);
        float edge=max(hex.x,dot(hex,vec2(.5,.866025)));
        // Measure across the seam in unfolded coordinates. The wrapped
        // hex distance itself has a zero derivative at the groove centre.
        float cellSize=length(fwidth(st));
        float fw=clamp(cellSize*.37,.012,.19);
        float atten=1.-smoothstep(.18,.54,cellSize);
        float line=smoothstep(.476-fw,.489+fw,edge)*min(1.,.041/fw);
        float facet=grain(floor((st-cell)*4.+.5));
        float groove=.071*facet-.418*line+.119*bell((edge-.425)*23.);
        col*=skirt*(.99+atten*groove+.117*breakup);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`}
  })
  const target=floor.getRenderTarget(),mirror=target.texture
  const drawMirror=floor.onBeforeRender
  target.scissorTest=true
  floor.onBeforeRender=function(renderer,scene,camera){
    // Match the canvas orientation, including portrait phones. The fixed
    // pixel ceiling keeps DPR changes from increasing reflection cost.
    const buffer=renderer.getRenderTarget()
    const w=buffer?.width??renderer.domElement.width,h=buffer?.height??renderer.domElement.height
    const ratio=Math.min(1,Math.sqrt((touchGeometry?397312:589824)/(w*h)))
    target.setSize(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)))
    // Only rays below the horizon can strike the deck. Leave a guard
    // band for distortion, trilinear taps and the largest reflection mip.
    const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements
    let top=1
    if(camera.isPerspectiveCamera&&Math.abs(m[1])<1e-5&&m[5]>.001){
      // The opaque wall plinths hide the far side of the floor disk.
      // Bound its visible extent in camera-forward metres. Keep a margin
      // beyond every wall and the entry cutaway for exterior shots.
      const fx=-m[8],fz=-m[10]
      const extentZ=fz>0?3.54:3.12
      const reach=(3.96*Math.abs(fx)+extentZ*Math.abs(fz)-fx*m[12]-fz*m[14])/m[5]
      const depth=reach*m[5]+m[13]*m[9]
      if(depth<=0)return
      top=.5*(1.-p[9]+p[5]*(m[9]*reach-m[5]*m[13])/depth)
      if(top<=0)return
    }
    target.scissor.set(0,0,target.width,Math.min(target.height,Math.ceil(top*target.height)+52))
    drawMirror.call(this,renderer,scene,camera)
  }
  if(renderer&&!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float')){
    mirror.type=T.UnsignedByteType
  }
  mirror.generateMipmaps=true
  mirror.minFilter=T.LinearMipmapLinearFilter
  floor.material.uniforms.clock=clock.sky
  floor.material.uniforms.bot={value:new T.Vector3()}
  floor.rotation.x=-Math.PI/2
  scene.add(floor)
  const soft=new T.Color(0xbdd7fa)
  const cool=new T.Color(0x96bbff)
  const pick=range(),a=pick(.11,.191),b=pick(.231,.319),c=pick(.13,.23)
  return (time,focus,rack,cot)=>{
    // Smooth phase modulation keeps time moving forwards, even at the trough.
    const t=time+1.72*Math.sin(a*time)+.71*Math.sin(b*time)
    clock.sky.value=t
    const local=time+1.52*Math.sin(c*time)
    // Link the changing window spill to the shafts and floor reflection.
    const sun=Math.sin(.31*t)
    daylight.intensity=4.64+sun*.87
    daylight.position.x=-2.736+.23*Math.sin(.22*t)
    daylight.position.y=1.89+.094*sun
    service.intensity=1.33+.33*Math.sin(.39*local)+.76*rack
    service.position.x=-1.11+.264*Math.sin(.234*local)
    berth.intensity=1.368+.20*Math.sin(.35*local)+.22*focus+.31*cot
    berth.color.copy(cool).lerp(soft,focus)
  }
}
// Batch identical rigid parts without changing the animated hierarchies.
export function batch(root) {
  root.updateWorldMatrix(true,true)
  const inverse=root.matrixWorld.clone().invert(), buckets=new Map()
  root.traverse(obj=>{
    // A child screen may already own a batch. Re-batching it as a single
    // unit cube would discard its individual LED transforms.
    if(obj.isInstancedMesh||obj.geometry!==boxShape||obj.material.transparent) return
    for(let p=obj;p&&p!==root;p=p.parent)if(p.userData.articulated)return
    if(!buckets.has(obj.material)) buckets.set(obj.material,[])
    buckets.get(obj.material).push(obj)
  })
  for(const [mat,list] of buckets) {
    if(list.length<3) continue
    const instances=new T.InstancedMesh(boxShape,mat,list.length)
    list.forEach((item,i)=>{
      instances.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,item.matrixWorld))
      item.removeFromParent()
    })
    root.add(instances)
  }
}
