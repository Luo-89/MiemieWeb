// Keep the static labels and grids in their original textures. Only add light
// in device UV space, before Three applies tone mapping and output encoding.
function overlay(material,clock,key,fragment,rate,wake){
  material.customProgramCacheKey=()=> 'station-motion-'+key
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{stationTime:clock,beatRate:{value:rate}})
    if(wake)shader.uniforms.activation=wake
    shader.fragmentShader=`
      uniform float stationTime,beatRate,activation;
      float soft(float x){return exp(-x*x);}
      float segment(vec2 p,vec2 a,vec2 b){
        vec2 edge=b-a;
        vec2 d=p-a-edge*clamp(dot(p-a,edge)/dot(edge,edge),0.,1.);
        return dot(d,d);
      }

    `+shader.fragmentShader.replace('#include <opaque_fragment>',fragment+'\n#include <opaque_fragment>')
  }
  return material
}

// Sweep over five beats. The cursor crosses the R peak at the warm pulse
// inside the vessel (phase .18). Fade the trace until the next sweep.
const pulse=`
  float x=(p.x-74.)/124.;
  float head=mod(stationTime*beatRate+.44,5.);
  float age=mod(head-x,5.);
  // Distance to each segment keeps near-vertical peaks connected when
  // the display occupies only a few dozen pixels at an oblique angle.
  vec2 q=vec2(fract(x)*124.,p.y-192.);
  float amplitude=83.+13.*cos(floor(x)*3.141593);
  vec2 a=vec2(22.,0.),b=vec2(37.,-12.),c=vec2(51.,0.);
  vec2 d=vec2(58.,14.),e=vec2(76.88,-amplitude),f=vec2(84.,37.);
  vec2 g=vec2(91.,0.),h=vec2(106.,-17.),j=vec2(119.,0.);
  float dist=min(segment(q,vec2(0.),a),segment(q,a,b));
  dist=min(dist,min(segment(q,b,c),segment(q,c,d)));
  dist=min(dist,min(segment(q,d,e),segment(q,e,f)));
  dist=min(dist,min(segment(q,f,g),segment(q,g,h)));
  dist=min(dist,min(segment(q,h,j),segment(q,j,vec2(124.,0.))));
  float width=3.1+min(8.,.39*length(fwidth(p)));
  float line=exp(-dist/(width*width))+.21*exp(-dist/245.);
  float gate=smoothstep(0.,.06,min(x,5.-x));
  float intensity=.36+.92*exp(-1.55*age)+.55*soft(min(age,5.-age)*16.);
  light+=gate*line*intensity;
`

const spectrum=`
  float x=(p.x-96.)/26.;
  float j=floor(x);
  float h=93.+54.*sin(j*.31+stationTime*3.)+28.*sin(j*1.86-stationTime*4.6)
              +31.*cos(j*.7+stationTime*1.5);
  light+=step(0.,j)*step(j,21.)*soft((fract(x)-.5)*4.)
        *smoothstep(-4.,4.,293.-p.y)*smoothstep(-4.,4.,p.y-264.+h);
`
export function telemetry(material,clock,bpm,mode,wake){
  const patterns={pulse,spectrum,orbit:'',trend:''}
  const fragment=`
    vec2 p=vec2(vMapUv.x,1.-vMapUv.y)*vec2(768.,384.);
    float light=0.;
    ${patterns[mode]}
    outgoingLight+=vec3(.39,1.01,1.57)*light;
    ${wake?`
      float revealed=1.-smoothstep(-.17,.17,vMapUv.y+.18-1.36*activation);
      outgoingLight*=mix(.55,1.18,revealed);
      diffuseColor.a*=mix(.61,1.,revealed);
    `:''}
  `
  return overlay(material,clock,mode+(wake?'-projection':''),fragment,bpm/60,wake)
}
