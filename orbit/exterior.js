import * as T from './vendor/three.module.min.js'

// The outside bodies live beyond the hull, in the window's frame. Intersect
// their view rays with the rear aperture even in the mirrored floor pass.
const coordinates=`
  varying vec3 p,eye;
  uniform mat4 local;
`
const aperture=coordinates+`
  void clipPort(){
    if(eye.z<-.42)discard;
    vec2 q=mix(eye.xy,p.xy,(eye.z+.439)/(eye.z-p.z));
    if(length(max(abs(q)-vec2(.784,.406),0.))>.115)discard;
  }
`
export function exterior(port,clock){
  port.updateWorldMatrix(true,false)
  const local={value:port.matrixWorld.clone().invert()}
  let seed=9871
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // Each grain keeps its own velocity and depth. The three strata share
  // a drift direction, with most of the apparent speed due to parallax.
  const seeds=[],motion=[]
  for(const [depth,spread,rate,n] of [[1.1,2,.128,72],[3.1,4,.077,180],[7.1,6,.032,420]]){
    for(let i=0;i<n;i++){
      const z=depth+spread*random()
      seeds.push(random(),random()-.5,z)
      motion.push(rate*(.65+.72*random()),random()*.13-.035,.18+.82*random()**3)
    }
  }
  const grains=new T.BufferGeometry()
  grains.setAttribute('motion',new T.Float32BufferAttribute(motion,3))
  grains.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const haze=new T.Points(grains,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{local,clock},
    vertexShader:coordinates+`
      uniform float clock;
      attribute vec3 motion;
      varying float brightness;
      void main(){
        float z=position.z,width=6.+1.15*z;
        float u=fract(position.x-motion.x*clock/width);
        float x=(u-.5)*width;
        p=vec3(x+.36*z,position.y*(2.1+.19*z)+motion.y*x,-z);
        eye=(local*vec4(cameraPosition,1.)).xyz;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        // Keep the actual grain direction and angular speed, but test depth
        // at the glazing. Hull plates beyond the window must not cut the sky.
        float fraction=(eye.z+.427)/max(.001,eye.z-p.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(mix(eye,p,fraction),1.);
        float nearWeight=clamp(7./max(.1,-mv.z),.36,1.42);
        brightness=motion.z*nearWeight*smoothstep(.0,.16,min(u,1.-u));
        gl_PointSize=clamp((1.65+motion.z*1.55)*nearWeight,1.45,3.85);
      }`,
    fragmentShader:aperture+`
      varying float brightness;
      void main(){
        clipPort();
        vec2 d=gl_PointCoord-.5;
        float alpha=1.-smoothstep(.015,.22,dot(d,d));
        gl_FragColor=vec4(.32,.47,.72,alpha*.51*brightness);
        #include <colorspace_fragment>
      }`
  }))
  haze.frustumCulled=false
  port.add(haze)
}

// Spherical bodies at astronomical distance. The ray gives the same
// angular diameter and terminator from every camera and in the mirror.
export const planetShader=`
  float mottling(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec4 n=fract(sin(dot(i,vec2(17.1,93.7))+vec4(0.,17.1,93.7,110.8))*12419.);
    return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
  }
  vec3 body(vec3 skyColor,vec3 ray,float yaw,float pitch,float radius,vec3 albedo,float spin){
    vec3 axis=vec3(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch));
    vec3 right=vec3(cos(yaw),0.,sin(yaw));
    vec2 q=vec2(dot(ray,right),dot(ray,cross(right,axis)))/radius;
    float r=length(q),aa=clamp(fwidth(r),.004,.32);
    if(r>1.5||dot(axis,ray)<0.)return skyColor;
    vec3 N=vec3(q,sqrt(max(0.,1.-r*r)));
    vec3 L=normalize(vec3(-.91,.43,-.21));
    float sun=max(0.,dot(N,L));
    vec2 uv=vec2(atan(N.x,max(.001,N.z))+spin,N.y-.23*N.x);
    float cloud=mottling(uv*vec2(4.,17.));
    float bands=.65+.25*cloud+.13*mottling(uv*vec2(11.,54.)+cloud);
    vec3 lit=albedo*(.018+bands*pow(sun,.69))+
      vec3(.018,.052,.119)*max(0.,-N.y)*(.36+.64*r);
    float glow=exp(-abs(r-1.)*17.)*smoothstep(.04,.95,dot(q,L.xy));
    // The blue limb of Earth is in front of the distant night side.
    lit+=skyColor*vec3(.34,.43,.52)*(1.-sun);
    return mix(skyColor,lit,1.-smoothstep(1.-aa,1.+aa,r))+glow*albedo*.59;
  }
`

// A single orbital environment, sampled by world direction on both glazing
// meshes and by the mirrored camera. Only the ground moves under the stars.
export const orbitalSky=`
  uniform sampler2D sky;
  uniform float clock;
  varying vec3 P;
  ${planetShader}
  vec3 ground(float u,float h){
    float x=clamp(u,.002,.998);
    float limb=.46-.36*(x-.5)*(x-.5);
    return texture2D(sky,vec2(x,clamp(limb+.31*atan(7.6*h),.003,.997))).rgb;
  }
  void main(){
    vec3 d=normalize(P-cameraPosition);
    // Longitude increases to the right across the entire port wall.
    float lon=atan(-d.z,-d.x);
    float h=asin(clamp(d.y,-1.,1.))-.15+.105*(lon-.115)*(lon-.115);
    float u=.50+.32*atan(1.29*lon);
    vec3 stars=ground(u,h)*vec3(.71,.96,1.36)+vec3(.001,.003,.009);
    // Overlap two ends of the source strip, avoiding any backwards cycle.
    float track=.83*fract((.052+.389*lon-.0018*clock)/.83);
    vec3 surface=mix(ground(track+.83,h),ground(track,h),smoothstep(0.,.17,track));
    vec3 c=surface*mix(vec3(.43,.68,1.02),vec3(1.03,1.12,1.28),smoothstep(-.11,.01,h));
    c=mix(c,stars,smoothstep(.004,.043,h));
    c+=vec3(.057,.18,.42)*exp(-abs(h)*54.);
    c+=vec3(.32,.62,1.)*exp(-abs(h-.004)*145.-abs(lon-1.15)*8.);
    c=body(c,d,-.402,.053,.0136,vec3(.36,.524,.74),clock*.009);
    c=body(c,d,-.334,.041,.0058,vec3(.438,.406,.372),clock*.003);
    c=body(c,d,-1.942,.209,.039,vec3(.49,.63,.78),clock*.006);
    c=body(c,d,-2.667,.136,.016,vec3(.67,.59,.46),clock*.009);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`
