import * as T from './vendor/three.module.min.js'
import {airlock} from './airlock.js'

// One probe for the fixed cabin and a depth atlas for the rigid machinery.
// Neither pass is repeated while the visitor is orbiting the exhibit.
const light={
  cabin:{value:null}, shadows:{value:null}, lightVP:{value:[]}, toward:{value:[]}
}
export function lightStation(renderer,scene,pod,controls){
  const map=new T.WebGLCubeRenderTarget(384,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const camera=new T.CubeCamera(.08,14,map)
  camera.position.set(0,1.18,0)
  const floor=scene.children.find(o=>o.isReflector)
  const hidden=[floor,pod,controls].filter(Boolean)
  hidden.forEach(o=>o.visible=false)
  camera.update(renderer,scene)
  hidden.forEach(o=>o.visible=true)
  light.cabin.value=map.texture
  const size=Math.min(640,Math.floor(renderer.capabilities.maxTextureSize/4)),w=4*size,h=2*size
  const atlas=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)})
  atlas.depthTexture.compareFunction=T.LessEqualCompare
  atlas.depthTexture.minFilter=atlas.depthTexture.magFilter=T.LinearFilter
  const pass=new T.Scene(), depth=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide})
  pod.updateWorldMatrix(true,true)
  pod.traverse(o=>{
    if(!o.isMesh||o.material.transparent)return
    const caster=new T.Mesh(o.geometry,depth)
    caster.matrixAutoUpdate=false
    caster.matrix.copy(o.matrixWorld)
    pass.add(caster)
  })
  const sun=new T.OrthographicCamera(-1.94,1.94,1.94,-1.94,.1,8.1)
  const center=new T.Vector3(0,1.38,0)
  const target=renderer.getRenderTarget(),auto=renderer.autoClear
  renderer.setRenderTarget(atlas)
  renderer.autoClear=false
  renderer.clear()
  for(let i=0;i<8;i++){
    const t=i*Math.PI/4+.11
    const d=new T.Vector3(Math.sin(t),i%2?1.36:.27,Math.cos(t)).normalize()
    sun.position.copy(center).addScaledVector(d,4.1)
    sun.lookAt(center)
    sun.updateMatrixWorld()
    light.toward.value.push(d)
    light.lightVP.value.push(new T.Matrix4().multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse))
    atlas.viewport.set(i%4*size,Math.floor(i/4)*size,size,size)
    renderer.setRenderTarget(atlas)
    renderer.render(pass,sun)
  }
  renderer.autoClear=auto
  renderer.setRenderTarget(target)
  light.shadows.value=atlas.depthTexture
  depth.dispose()
  return ()=>{
    map.dispose()
    atlas.dispose()
    light.cabin.value=light.shadows.value=null
    light.toward.value.length=light.lightVP.value.length=0
  }
}

const vertexShader=`
  #include <common>
  varying vec3 P,N;
  varying vec2 surfaceUV;
  void main(){
    surfaceUV=uv;
    P=(modelMatrix*vec4(position,1.)).xyz;
    N=inverseTransformDirection(normalMatrix*normal,viewMatrix);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`
const shared=`
  varying vec3 P,N;
  varying vec2 surfaceUV;
  uniform samplerCube cabin;
  float bell(float x){return exp(-x*x);}
  float strip(float x,float radius,float fade){return 1.-smoothstep(radius,radius+fade,abs(x));}
  float fresnel(float c){return pow(1.-clamp(c,0.,1.),5.);}
  // Project the reflected ray to a finite cabin instead of treating the
  // ceiling lights and walls as if they were infinitely far away.
  vec3 probe(vec3 r,float blur){
    vec3 center=vec3(0.,1.18,0.);
    vec3 planes=mix(vec3(-3.73,.01,-2.89),vec3(3.73,2.85,3.37),step(vec3(0.),r));
    vec3 t=(planes-P)*mix(vec3(-1.),vec3(1.),step(vec3(0.),r))/max(abs(r),vec3(.00001));
    float reach=max(.04,min(min(t.x,t.y),t.z));
    return textureLod(cabin,P+reach*r-center,blur).rgb;
  }
`
const contactLight=`
    uniform highp sampler2DShadow shadows;
    uniform mat4 lightVP[8];
    uniform vec3 toward[8];
    float illumination(vec3 n){
      float blocked=0.,total=.001;
      for(int i=0;i<8;i++){
        float weight=dot(n,toward[i]);
        if(weight<=0.)continue;
        vec3 ndc=(lightVP[i]*vec4(P+n*.005,1.)).xyz*.5+.5;
        vec2 uv=(ndc.xy+vec2(float(i%4),float(i/4)))*vec2(.25,.5);
        float bias=.00093+.0007*(1.-weight);
        vec3 sampleAt=vec3(uv,ndc.z-bias);
        vec3 offset=vec3(.00061,.00121,0.);
        // The rough floor already integrates a wide kernel. Keep the
        // four-tap shadow for the direct view only. The atlas has one level.
        float coverage;
        if(cameraPosition.y<0.)coverage=textureLod(shadows,sampleAt,0.);
        else coverage=.25*(textureLod(shadows,sampleAt+offset.xzz,0.)+textureLod(shadows,sampleAt-offset.xzz,0.)
                         +textureLod(shadows,sampleAt+offset.zyz,0.)+textureLod(shadows,sampleAt-offset.zyz,0.));
        blocked+=weight*(1.-coverage);
        total+=weight;
      }
      return 1.-.74*blocked/total;
    }
`
// Project the broad room sources into the plane across the hose. This
// preserves a continuous lengthwise highlight through each double bend.
export function hoseFinish(power,clock,index){
  return new T.ShaderMaterial({
    uniforms:{...light,power:{value:power},clock,offsetRun:{value:index*.382}},
    vertexShader:'attribute vec3 runAxis; varying vec3 T;\n'+vertexShader.replace(
      'surfaceUV=uv;', 'surfaceUV=uv; T=mat3(modelMatrix)*runAxis;'),
    fragmentShader:shared+contactLight+`
    varying vec3 T;
    uniform bool power;
    uniform float clock,offsetRun;
    float lineSource(vec3 ray,vec3 tangent,vec3 lamp,float spread){
      vec3 l=normalize(lamp-P);
      vec3 a=ray-dot(ray,tangent)*tangent,b=l-dot(l,tangent)*tangent;
      float span=max(.0001,length(a)*length(b));
      float facing=clamp(dot(a,b)/span,-1.,1.);
      float variation=min(.45,length(fwidth(ray))*.376);
      float width=sqrt(spread*spread+variation*variation);
      return exp((facing-1.)/(width*width))*smoothstep(.08,.52,span)
        *spread/width*(.43+.57*max(0.,dot(ray,l)));
    }
    void main(){
      vec3 axis=normalize(T);
      vec3 n=normalize(N),eye=normalize(cameraPosition-P);
      float u=surfaceUV.x,phase=u*45.;
      float visible=1.-smoothstep(.22,.84,fwidth(phase));
      float ao=illumination(n);
      float rib=0.;
      if(power){
        rib=visible*cos(6.2831853*phase);
        n=normalize(n+.114*visible*sin(6.2831853*phase)*axis);
      }
      vec3 ray=reflect(-eye,n);
      float edge=fresnel(dot(n,eye));
      float wrap=.5+.5*dot(n,normalize(vec3(-2.88,2.35,1.49)-P));
      float top=.5+.5*dot(n,normalize(vec3(1.67,2.84,.21)-P));
      float insertion=smoothstep(.034,.123,min(u,1.-u));
      float key=lineSource(ray,axis,vec3(-2.73,2.31,1.316),power?.254:.136);
      float glint=lineSource(ray,axis,vec3(-2.73,2.31,1.316),.055);
      float returnSide=lineSource(ray,axis,vec3(2.441,2.831,.484),.179);
      float under=lineSource(ray,axis,vec3(.1,1.31,.237),.174);
      vec3 shine=probe(ray,power?4.07:3.27);
      vec3 c;
      if(power){
        c=vec3(.009,.009,.012)*(.71+wrap+.44*top);
        c+=vec3(1.,.861,.747)*(.069*key+.107*glint);
        c+=vec3(.05,.061,.088)*returnSide+.063*shine;
        c+=vec3(.021,.034,.058)*(edge+under*.32);
        c*=.953+.157*rib-.41*visible*bell((rib+1.)*4.5);
      }else{
        c=vec3(.0019,.024,.062)*(.31+.84*wrap+.26*top);
        c+=vec3(.003,.033,.073)*wrap*wrap+.182*shine;
        c+=vec3(.34,.663,1.)*(.178*key+.41*glint+.064*returnSide);
        c+=vec3(.055,.167,.31)*(edge*.724+.298*under);
        c+=vec3(.001,.008,.023)*bell((dot(n,eye)-.74)*8.);
        float ceiling=bell((ray.y-.6)*12.);
        float topRim=lineSource(ray,axis,vec3(-1.04,2.83,-.63),.103);
        c+=vec3(.72,.879,1.)*(.143*ceiling+.222*topRim)*smoothstep(.14,.88,wrap);
        c+=vec3(.135,.286,.48)*bell((dot(n,eye)-.32)*14.)*.29;
        // The clear jacket keeps its fixed highlights. Advect the inner
        // stream along the centreline, from the manifold towards the pod.
        float a=6.2831853*surfaceUV.y;
        float path=u+offsetRun+clock*(.174+.017*sin(offsetRun*4.));
        float flow=6.2831853*path;
        float depth=clamp(dot(n,eye),0.,1.);
        float core=depth*depth;
        float swirl=sin(a*2.+flow*3.)+.53*sin(a*3.-flow*2.);
        float current=.5+.5*cos(flow*3.+1.1*swirl);
        float lens=bell((depth-.72)*11.);
        float fade=1.-smoothstep(.05,.5,fwidth(u)*9.);
        float caustic=bell((sin(a*2.+swirl+flow*7.)-.58)*4.);
        c*=1.-.175*insertion*core*(1.-current);
        c+=insertion*(vec3(.003,.052,.106)*core*(current+.34*swirl+.21)
          +vec3(.02,.123,.21)*fade*caustic*(lens*.46+core*.65)*current);
        // Refraction at short inclusions. Periodic circumferential
        // coordinates keep the back of each bend seamless.
        float travel=path*6.;
        float cell=floor(travel);
        float lane=a+2.4*cell+offsetRun*6.+.24*sin(flow);
        vec2 q=vec2((fract(travel)-.5)*17.,sin(lane)*8.4);
        float size=.53+.18*cos(cell*3.7);
        float coverage=1.-smoothstep(.03,.21,fwidth(u)*6.);
        float pocket=bell((length(q)-size)*2.45)*smoothstep(.2,.7,cos(lane))*clamp(.61+.58*q.y,.15,1.);
        c+=vec3(.085,.224,.325)*coverage*insertion*core*pocket;
      }
      c*=(.38+.62*insertion)*(1.-.195*smoothstep(2.42,2.612,P.y))*(.34+.66*ao);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  })
}

export function finish(color,polish,ceramic=0){
  return new T.ShaderMaterial({
    uniforms:{...light,tint:{value:new T.Color(color)},polish:{value:polish},ceramic:{value:ceramic}},
    vertexShader,
    fragmentShader:shared+contactLight+`
    uniform vec3 tint;
    uniform float polish,ceramic;
    float hash(vec2 p){
      vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z)-.5;
    }
    // Continuous, band-limited lathe marks. Average the cuts into the
    // base roughness before they become thinner than the pixel footprint.
    float brushed(vec2 st){
      vec2 p=floor(st),u=fract(st);
      u=u*u*(3.-2.*u);
      float a=mix(hash(p),hash(p+vec2(1,0)),u.x);
      float b=mix(hash(p+vec2(0,1)),hash(p+1.),u.x);
      return mix(a,b,u.y)*(1.-smoothstep(.31,1.5,fwidth(st.x)));
    }
    // Directional lobe of a long diffused fixture in room coordinates.
    float bank(vec3 r,vec3 toLight,vec3 axis,float w,float h){
      vec3 L=normalize(toLight);
      vec3 side=normalize(cross(L,axis));
      vec2 q=vec2(dot(side,r)/w,dot(cross(side,L),r)/h);
      return exp(-dot(q,q))*smoothstep(.28,.85,dot(L,r));
    }
    vec3 coatedShell(vec3 n,vec3 v,vec3 r,float ao){
      float s=sign(P.x);
      float u=surfaceUV.x,t=surfaceUV.y;
      float grazing=fresnel(dot(n,v));
      vec3 cool=vec3(.38,.652,1.),warm=vec3(1.,.886,.792);
      vec3 key=normalize(vec3(-2.97,2.22,-1.5)-P);
      vec3 sky=normalize(vec3(s*1.8,2.78,1.16)-P);
      vec3 up=vec3(0.,1.,0.);
      float wrap=.5+.5*dot(n,sky);
      vec3 enamel=tint*(vec3(.042,.045,.057)+.154*wrap*wrap+.087*abs(n.z)
        +cool*.18*max(dot(n,key),0.)+.066*max(n.y,0.));
      float lip=bell((u+.647)*13.);
      float shoulder=smoothstep(.44,.805,t);
      float outside=smoothstep(.16,.97,u);
      // Separate clear-coat and satin lobes, with a dark return towards the floor.
      vec3 rail=vec3(-s*1.61,1.92,2.73)-P;
      vec3 spec=warm*(bank(r,rail,up,.243,.842)*.238+bank(r,rail,up,.061,.74)*.321);
      spec+=cool*.479*bank(r,vec3(-2.94,2.1,-2.05)-P,up,.228,.455);
      spec+=vec3(.83,.91,1.)*.254*bank(r,vec3(s*2.48,2.83,.82)-P,up,.25,.76);
      spec+=cool*.183*bank(r,vec3(s*2.28,1.2,1.9)-P,up,.21,.823);
      spec+=warm*.252*bank(r,vec3(-s*.91,.43,1.7)-P,up,.121,.68);
      spec+=probe(r,3.89)*.236+probe(r,5.68)*.255;
      vec3 c=enamel+spec+vec3(.123,.235,.381)*grazing;
      c+=warm*(.309*lip+.078*bell((u+.49)*3.6))*(.69+.31*wrap);
      c+=cool*outside*(.039+.177*shoulder)*(.5+.5*max(dot(n,sky),0.));
      c+=vec3(.245,.526,1.)*bell((u-.592)*6.)*shoulder*.53;
      c+=warm*.107*bell((t-.062)*6.1)*bell((u+.48)*3.);
      c*=.62+.38*smoothstep(.01,.108,t);
      c*=.826+.149*abs(n.y);
      c+=warm*.32*bell((u+.718)*39.)*(.31+.69*wrap);
      c+=vec3(.115,.281,.61)*bell((t-.7)*6.)*outside*(.54+.46*wrap);
      c*=.86+.14*smoothstep(.003,.012,min(abs(t-.248),abs(t-.662)));
      c*=.26+.74*ao;
      return c/(1.+.35*c);
    }
    void main(){
      vec3 n=normalize(N),v=normalize(cameraPosition-P),r=reflect(-v,n);
      if(ceramic>.5){
        gl_FragColor=vec4(coatedShell(n,v,r,illumination(n)),1.);
        #include <colorspace_fragment>
        return;
      }
      float edge=fresnel(dot(n,v));
      float axial=smoothstep(.68,.94,abs(n.y));
      float rho=length(P.xz);
      float ao=illumination(n);
      float key=max(0.,dot(n,normalize(vec3(-.65,.88,.42))));
      float fill=max(0.,dot(n,normalize(vec3(.65,.24,-.84))));
      // Directional brush marks around the spindle, filtered at subpixel scales.
      float sweep=atan(P.z,P.x);
      float cut=mix(P.y,rho,axial);
      float hair=brushed(vec2(cut*606.,sweep*8.));
      float fine=brushed(vec2(cut*1640.,sweep*23.));
      float satin=brushed(vec2(cut*169.,sweep*3.));
      float grain=(satin*.043+hair*.109+fine*.153)*(1.-ceramic);
      float panel=abs(atan(r.x,r.z));
      float spread=.118+.116*(1.32-polish)+.31*abs(r.y)*abs(r.y);
      float u=atan(r.x,r.z)+grain*.061;
      float anisotropy=.011*hair+.005*satin;
      r.y+=anisotropy;
      vec3 warm=vec3(1.,.846,.736),cold=vec3(.47,.686,1.);
      // Vertical strip lights plus a soft return from the opposite bulkhead.
      vec3 cards=warm*(1.44*bell((u-.026)/spread)+.59*bell((u-.072)*3.35))
           +cold*(1.2*bell((u+1.22)*6.)+.71*bell((u+.71)*12.)+1.27*bell((u-2.41)*7.))
           +vec3(.96,.924,.898)*(1.42*bell((u-1.53)*10.)+.56*bell((u-1.33)*5.)+bell((u+2.71)*9.));
      cards*=.185+.815*bell((r.y+.045)*1.37);
      cards+=cold*(.86*bell((r.y-.73)*18.)+.52*bell((r.y+.49)*26.));
      cards+=warm*1.09*bell((r.y-.52)*13.)*bell((panel-1.15)*3.);
      // Planar faces see the surrounding lights at different positions.
      vec2 q=P.xz+r.xz*.47;
      vec3 top=vec3(.128,.141,.184)+cold*(1.36*bell((q.x+.48)*10.)+.64*bell((q.x-.68)*13.))
                +warm*(1.6*bell((q.x-.025)*11.)+.61*bell((abs(q.x)-.43)*10.));
      cards=mix(cards,top,axial*.81);
      float deck=smoothstep(.48,.59,P.y)*(1.-smoothstep(.67,.774,P.y));
      float beam=bell((q.x-.015)*15.)+.61*bell((abs(q.x)-.41)*13.);
      cards+=deck*(warm*beam*1.031+cold*.78*bell((q.x+.31)*19.))*axial;
      cards+=vec3(.43,.66,1.)*deck*bell((abs(P.x)-1.17)*12.);
      float hologram=bell((P.x-1.)*11.)+bell((P.x+1.08)*11.)+bell((P.x+.84)*13.);
      cards+=axial*deck*(cold*hologram*1.47*bell(P.z*2.9)
        +warm*.67*bell((abs(P.x)-.93)*11.)*bell((P.z-.62)*4.));
      cards+=warm*1.24*deck*axial*bell((abs(q.x)-.544)*13.);
      float collar=bell((P.y-.737)*11.)+bell((P.y-1.628)*9.);
      cards+=warm*1.24*bell((u-.05)*6.6)*collar;
      // Average the strip lights over tightly curved collars and fittings.
      vec3 cone=fwidth(n);
      float sharp=1./(1.+32.*dot(cone,cone));
      cards=mix(vec3(.26,.29,.35)*(.7+.3*axial),cards,sharp);
      vec3 env=probe(r,2.21+1.69*(1.31-polish)+1.4*(1.-sharp));
      vec3 c=tint*(.04+.076*key+.068*fill+env*.94);
      float roll=.5+.5*dot(n,normalize(vec3(-.16,.79,.53)));
      c+=cards*(tint*.82+.018)*polish*(.64+.36*roll);
      // Blue window and warm ring-light reflections on the satin shoulders.
      c+=vec3(.064,.141,.261)*polish*bell((u+.986)*3.2)*bell((r.y-.14)*2.6);
      c+=warm*tint*polish*.27*bell((r.y-.34)*10.)*bell((abs(u)-1.86)*3.);
      c+=edge*vec3(.08,.151,.26)*polish;
      // Lower access plates are brushed in a different direction to the lathed rings.
      if(P.y<.461 && P.y>.144 && rho>1.093){
        float access=smoothstep(.96,1.,abs(n.z));
        c*=1.-access*.72;
        float spot=bell((P.y-.317)*10.)+.26*bell((P.y-.367)*31.);
        c*=.47+.63*spot;
        c+=tint*warm*spot*(.41*bell((P.x+.65)*10.)+.73*bell((P.x-.678)*19.));
        c+=vec3(.053,.079,.128)*bell((P.x+.816)*11.)*smoothstep(.025,.22,tint.g);
        c+=vec3(.12,.15,.21)*bell((P.x-.99)*11.)*smoothstep(.025,.22,tint.g);
      }
      if(P.y<.455 && P.y>.137 && rho>1.03){
        float pipe=bell((P.x+.407)*16.)*smoothstep(.71,1.02,P.z);
        c+=tint*warm*.57*pipe*bell((r.y-.19)*5.);
        c*=1.-.53*bell(P.x*5.2)*smoothstep(1.123,1.187,P.z);
      }
      // Socket collars sit under the distributor and behind the crown lip.
      float socket=smoothstep(1.78,1.88,P.y)*(1.-smoothstep(2.61,2.67,P.y));
      c*=1.-socket*.204;
      float overhead=smoothstep(2.526,2.651,P.y);
      c+=overhead*tint*(1.-axial)*polish*(.189+warm*.857*bell((u-.04)*5.7)
        +cold*.55*bell((u+1.44)*6.));
      c+=warm*tint*.67*bell((u-.012)*5.)*bell((P.y-1.723)*13.);
      c+=cold*.29*tint*bell((u+1.311)*7.)*bell((P.y-1.687)*13.);
      float sides=bell((abs(P.x)-.872)*12.)*bell((P.z-.69)*4.);
      c*=1.-deck*.51*sides*axial;
      c*=1.-.346*axial*smoothstep(.68,.723,P.y)*(1.-smoothstep(.746,.794,P.y));
      c+=cold*deck*axial*.192*hologram*bell(P.z*3.);
      // The cap shoulders pick up the inner emitter through both optical layers.
      float flange=bell((P.y-.77)*21.)+bell((P.y-1.58)*19.);
      c+=warm*bell((u-.065)*6.5)*flange*.576*polish;
      float ledge=bell((P.y-.631)*14.)*axial;
      float feet=length(vec2(abs(P.x)-.474,P.z*.58));
      c*=1.-.8*ledge*bell(feet*6.4);
      c*=1.-.68*bell((P.y-.47)*14.)*(1.-smoothstep(1.1,1.21,rho));
      c*=1.-.46*bell((P.y-.116)*15.);
      c*=(.174+.826*ao)*(1.+grain);
      c+=vec3(.01,.098,.32)*bell((rho-.27)*8.)*bell((P.y-1.19)*4.4);
      // Preserve a small white core in the glints without clipping the broad highlights.
      c=c/(1.+.32*c);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  })
}

// Both faces transmit the scene. The outer laminate has two close reflections
// separated by the refracted view direction through the thin glass wall.
export function glassLayer(rear){
  return new T.ShaderMaterial({
    uniforms:{...light},transparent:true,depthWrite:false,side:rear?T.BackSide:T.FrontSide,
    vertexShader,fragmentShader:shared+`
      vec3 reflection(vec3 r,float blur){
        float u=abs(atan(r.x,r.z)),y=r.y+.114;
        float face=strip(u-1.61,.087,.048+blur)*strip(y-.56,.061,.041+blur);
        float haze=bell((u-1.73)*4.)*bell((y-.56)*6.5);
        float line=strip(u-1.87,.024,.038)*strip(y-.59,.187,.10);
        float arch=bell((y-.41)*14.)*strip(u-1.19,.31,.31);
        float slot=strip(u-2.02,.044,.062)*strip(y+.43,.11,.073);
        vec3 c=probe(r,1.48+blur*36.)*vec3(.167,.238,.34)*(.061+.939*smoothstep(.49,1.62,u));
        // Soft opposite window and a narrow dark divider in the reflected rail.
        float port=bell((r.x+.786)*5.)*bell((r.z+.53)*5.)*bell((y-.31)*7.1);
        c+=vec3(.037,.104,.208)*port;
        c+=vec3(.037,.087,.184)*bell((u-2.19)*12.)*bell((y-.16)*2.04);
        c+=vec3(.184,.305,.47)*bell((u-2.061)*57.)*strip(y-.16,.22,.21);
        c+=vec3(.042,.089,.151)*bell((y-.759)*35.)*strip(u-1.35,.43,.17);
        c+=vec3(.29,.516,1.)*(face*1.014+line*.236+haze*.248);
        c+=vec3(.26,.54,1.)*(slot*.448+arch*.044+bell((y+.61)*11.)*bell((u-1.74)*5.)*.16);
        c+=vec3(.25,.49,.98)*(.196*bell((u-2.46)*32.)+.131*bell((u-2.33)*23.));
        return c;
      }
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        float d=clamp(abs(dot(v,n)),0.,1.);
        float f=.04+.96*fresnel(d);
        vec3 r=reflect(-v,n);
        vec3 bent=refract(-v,gl_FrontFacing?n:-n,.677);
        // The far coating on the curved laminate reflects about a slightly
        // different normal. Path length grows as incidence becomes oblique.
        vec3 facing=gl_FrontFacing?n:-n;
        float thick=.014/max(.45,-dot(bent,facing));
        vec3 along=bent-facing*dot(bent,facing);
        vec3 innerN=normalize(facing+along*thick*vec3(1.89,2.34,2.16));
        vec3 echo=refract(reflect(bent,innerN),-facing,1.477);
        vec3 secondary=dot(echo,echo)>.1?normalize(echo):r;
        vec3 shine=reflection(r,0.)*.79+reflection(secondary,.039)*(.26-.17*f);
        // Grazing rays pick up the cold edge seal and a return from the base.
        float grazing=smoothstep(.48,.95,1.-d);
        shine+=vec3(.015,.048,.121)*grazing*(.31+.69*bell((P.y-1.27)*4.));
        shine+=vec3(.006,.017,.043)*bell((P.y-.91)*26.)*bell((d-.577)*5.);
        shine+=vec3(.064,.155,.35)*bell((d-.64)*61.)*bell((P.y-1.581)*16.);
        shine+=vec3(.015,.034,.064)*bell((d-.697)*31.)*bell((P.y-1.23)*2.2);
        float rim=bell((d-.381)*84.)+.43*bell((d-.494)*76.);
        shine+=vec3(.132,.302,.74)*rim*(.24+.9*bell((P.y-.91)*13.)+.83*bell((P.y-1.55)*9.));
        shine*=.14+.86*smoothstep(.836,1.026,P.y);
        `+(rear?`
          float alpha=.536+.257*f;
          vec3 c=vec3(.0016,.0018,.0033)+probe(bent,2.83)*.021+shine*.049;
        `:`
          float alpha=.015+.71*f;
          vec3 c=vec3(.001,.0016,.0026)+shine*(.845+.721*f)+vec3(.004,.011,.036)*f;
        `)+`
        float coverage=min(1.,alpha+max(max(c.r,c.g),c.b)*.89);
        gl_FragColor=vec4(c/coverage,coverage);
      }`
  })
}

// Resolve multisampled metal edges in linear light. Coarser mip levels feed
// the small halos around the emitter and specular glints, with no history buffer.
export function lens(renderer,supersample=1){
  const size=new T.Vector2()
  // Retain energy above display white through the lens pass, including
  // MSAA. On devices without float MSAA retain the antialiased sRGB path.
  const gl=renderer.getContext()
  // On tile-based mobile GPUs keep depth and HDR colour in the same
  // single-sample target. Use the high DPI buffer and lens filter for AA.
  const mobile=matchMedia('(pointer:coarse)').matches
  const samples=mobile?0:Math.min(4,renderer.capabilities.maxSamples)
  const hdr=renderer.extensions.has('EXT_color_buffer_float') &&
    (!samples||gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES).includes(samples))
  const frame=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    samples,generateMipmaps:true,
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    colorSpace:hdr?T.LinearSRGBColorSpace:T.SRGBColorSpace,
    minFilter:T.LinearMipmapLinearFilter
  })
  const door=airlock()
  const nearLayer=new T.WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const final=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const filter=new T.ShaderMaterial({
    defines:{BASE_LOD:Math.log2(supersample).toFixed(5),SINGLE_SAMPLE:samples===0?1:0},
    depthTest:false,depthWrite:false,
    uniforms:{sceneLight:{value:frame.texture},depthMap:{value:frame.depthTexture},
      clip:{value:new T.Vector2()},pixelStep:{value:new T.Vector2()},foreground:{value:nearLayer.texture},opening:{value:0}},
    vertexShader:`varying vec2 st;
    void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 st;
    uniform highp sampler2D sceneLight,foreground;
    uniform float opening;
    uniform highp sampler2D depthMap;
    uniform vec2 clip,pixelStep;
    float distanceToLens(vec2 uv){
      float z=texture2D(depthMap,clamp(uv,0.,1.)).r;
      return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
    }
    // Paired samples cancel planar slopes. Reject differences larger than
    // the local contact radius so silhouettes don't pick up dark outlines.
    float contact(){
      float center=distanceToLens(st);
      float shade=0.;
      vec2 v=vec2(.9848,.17365);
      float scale=clamp(4.6/center,.52,2.4);
      // Keep the same shadow radius on touch GPUs using five pairs of
      // depth taps. Spend the saved bandwidth on resolving silhouette steps.
      const int pairs=SINGLE_SAMPLE==1?5:7;
      for(int i=0;i<pairs;i++){
        float t=float(i)*(6./float(pairs-1));
        float radius=2.8+t*t*.684;
        vec2 delta=v*radius*scale*pixelStep;
        float reach=radius*.012;
        vec2 dz=(center-vec2(distanceToLens(st+delta),distanceToLens(st-delta)))/reach;
        vec2 d=clamp(dz*2.2,-1.,1.)*(1.-smoothstep(vec2(.59),vec2(1.92),abs(dz)));
        shade+=max(0.,d.x+d.y-.039);
        v=mat2(.362,.932,-.932,.362)*v;
      }
      return 1.-min(.5,shade*(.672/float(pairs)));
    }
    vec3 radiance(vec2 uv,float lod){
      vec3 rgb=textureLod(sceneLight,uv,lod).rgb;
      if(any(isnan(rgb))||any(isinf(rgb)))return vec3(0.);
      return clamp(rgb,0.,32.);
    }
    void main(){
      // Resolve the full HDR footprint before mapping highlights to the
      // display. Keep bloom and edge filtering in output-pixel units.
      // Opaque backlit markings provide their own local diffusion. Use
      // their coverage to avoid pumping as bright text crosses mip cells.
      vec4 center=textureLod(sceneLight,st,BASE_LOD);
      vec3 x=any(isnan(center.rgb))||any(isinf(center.rgb))?vec3(0.):clamp(center.rgb,0.,32.);
      float lensWeight=clamp(center.a,0.,1.);
      vec3 glow=radiance(st,2.+BASE_LOD)*.52+radiance(st,3.45+BASE_LOD)*.31
               +radiance(st,4.75+BASE_LOD)*.17;
      // Smooth subpixel specular spikes on bevels without carrying history
      // through a camera move or softening larger features of the displays.
      vec2 texel=exp2(BASE_LOD)/vec2(textureSize(sceneLight,0));
      vec3 east=radiance(st+vec2(texel.x,0),BASE_LOD),west=radiance(st-vec2(texel.x,0),BASE_LOD);
      vec3 north=radiance(st+vec2(0,texel.y),BASE_LOD),south=radiance(st-vec2(0,texel.y),BASE_LOD);
      vec3 ew=east+west,ns=north+south;
      vec3 around=(ew+ns)*.25;
      float peak=dot(x-max(ew,ns)*.5,vec3(.25,.63,.12));
      vec3 c=mix(x,around,.136+.434*smoothstep(.024,.42,peak));
      #if SINGLE_SAMPLE
        // Trace high-contrast steps along their tangent on single-sample
        // touch GPUs. Keep flat fields and narrow isolated marks sharp.
        const vec3 luma=vec3(.25,.63,.12);
        float edge=dot(abs(x-around),luma);
        c=mix(c,around,.24*smoothstep(.013,.096,edge));
        vec2 tangent=vec2(dot(north-south,luma),dot(west-east,luma));
        float slope=max(abs(tangent.x),abs(tangent.y));
        if(slope>.015){
          // Bias the search toward the long axis of a stair step. A
          // straight edge then sees only its own colour on either side.
          vec2 axis=tangent/slope;
          vec2 span=1.31*texel*axis*abs(axis);
          vec3 line=.5*(radiance(st+span,BASE_LOD)+radiance(st-span,BASE_LOD));
          float strength=smoothstep(.015,.082,slope)*smoothstep(.002,.025,edge);
          vec3 limit=1.43*(around-x);
          c=mix(c,x+clamp(line-x,min(limit,vec3(0.)),max(limit,vec3(0.))),.61*strength);
        }
      #endif
      c=mix(c,radiance(st,1.12+BASE_LOD),.059);
      c*=mix(1.,contact(),lensWeight);
      c+=min(max(glow-.062,0.),vec3(.83))*(.233*lensWeight);
      c+=min(max(radiance(st,5.5+BASE_LOD)-.108,0.),vec3(.67))*(.067*lensWeight);
      if(opening>0.){
        vec4 door=textureLod(foreground,st,1.04)*.536+textureLod(foreground,st,1.82)*.404+textureLod(foreground,st,3.09)*.06;
        c=c*(1.-door.a*opening)+door.rgb*opening;
      }
      float radial=dot(st-.5,st-.5);
      // Let the key light separate satin reflections from the blue fill.
      // The toe remains open slightly above black; highlights roll off smoothly.
      float Y=dot(c,vec3(.2126,.7152,.0722));
      c=mix(c,vec3(Y),.072);
      c*=mix(vec3(.85,.881,.912),vec3(1.094,1.041,.98),smoothstep(.018,.231,Y));
      c*=1.028-.982*radial;
      // Soft shoulder, with a little colour crossover at the luminous cores.
      c=mix(c,vec3(dot(c,vec3(.21,.72,.07))),.142*smoothstep(.61,1.94,Y));
      c=c*(1.157*c+.061)/(c*(.786*c+.505)+.086);
      vec3 lift=max(c-.79,0.);
      c=min(c,vec3(.79))+.212*lift/(.212+lift);
      c+=vec3(.00067,.001,.00198);
      c*=vec3(1.07,1.018,1.);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)/220.;
    }`
  })
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),filter)
  screen.frustumCulled=false
  final.add(screen)
  function expose(scene,eye){
    renderer.getDrawingBufferSize(size)
    frame.setSize(size.x*supersample,size.y*supersample)
    filter.uniforms.clip.value.set(eye.near,eye.far)
    filter.uniforms.pixelStep.value.set(1/size.x,1/size.y).multiplyScalar(size.y/941)
    renderer.setRenderTarget(frame)
    renderer.render(scene,eye)
    // A cutaway outside the entrance sightline keeps the walk-around path clear.
    const {x,y,z}=eye.position
    const offAxis=Math.hypot(x,(y-1.684)*1.4)
    const visibility=(1-T.MathUtils.smoothstep(offAxis,.065,.674))*
      T.MathUtils.smoothstep(z,3.73,4.51)*(1-T.MathUtils.smoothstep(z,5.75,6.418))*
      (1-T.MathUtils.smoothstep(eye.aspect,1.837,2.18))
    filter.uniforms.opening.value=visibility
    if(visibility>0){
      door.environment=scene.environment
      door.environmentIntensity=.354
      nearLayer.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
      renderer.setRenderTarget(nearLayer)
      const alpha=renderer.getClearAlpha()
      renderer.setClearAlpha(0)
      renderer.render(door,eye)
      renderer.setClearAlpha(alpha)
    }
    renderer.setRenderTarget(null)
    renderer.render(final,camera)
  }
  expose.releaseTargets=()=>{
    frame.dispose()
    nearLayer.dispose()
  }
  return expose
}
