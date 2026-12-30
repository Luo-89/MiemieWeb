import * as T from './vendor/three.module.min.js'
import {moods,paintMood} from './emotions.js?v=1'

// Actor-space joint matrices stay separate from the ship transform.
export const scale=1.27
const matrices={value:[]}, tint={value:new T.Vector3()},spill={value:new T.Vector3()}
const fibers=[], mobile=matchMedia('(pointer:coarse),(max-width:640px)').matches
let rig
const eyeShadow={value:1}
const paper=document.createElement('canvas');paper.width=384;paper.height=224;
const ink=paper.getContext('2d'),faceMap=new T.CanvasTexture(paper);
faceMap.colorSpace=T.SRGBColorSpace;faceMap.generateMipmaps=false;faceMap.minFilter=T.LinearFilter;
let lastFace='';
// These animated details belong to the face texture, not the GLB tracks.
const expressive=new Set(['Dizzy','Downcast','Cry','Laugh'])
function feeling(name,t,amount,smile,shut){
 const laugh=name==='Laugh',cry=name==='Cry',sad=cry||name==='Downcast',tau=2*Math.PI;
 const oval=(x,y,w,h,c)=>{ink.fillStyle=c;ink.beginPath();ink.ellipse(x,y,w,h,0,0,tau);ink.fill()};
 const arc=(x,y,w,bend)=>{ink.beginPath();ink.moveTo(x-w,y);ink.quadraticCurveTo(x,y+bend,x+w,y);ink.stroke()};
 for(const [x,y,dir] of [[-26.4,185.9,-1],[26.4,185.9,1]]){
   ink.save();ink.translate(x,y);
   const glow=ink.createRadialGradient(0,0,0,0,0,15);
   glow.addColorStop(0,'rgba(255,128,109,'+amount*(laugh?.66:.33)+')');
   glow.addColorStop(1,'rgba(255,144,127,0)');
   ink.save();ink.translate(8*dir,-12);ink.scale(1,.56);ink.fillStyle=glow;ink.fillRect(-15,-15,30,30);ink.restore();
   if(name==='Dizzy'){
     ink.rotate(dir*t*4.3);ink.beginPath();
     for(let k=0;k<=64;k++){
       const r=.6+k*.145,a=k*.196;
       ink.lineTo(Math.cos(a)*r,Math.sin(a)*r)
     }
     ink.lineWidth=3.9;ink.strokeStyle='#653423';ink.stroke();
     ink.lineWidth=2.05;ink.strokeStyle='#ffe091';ink.stroke()
   }else{
     if(sad){
       ink.save();ink.translate(0,(shut?7:12)+Math.sin(6*t)*.4);ink.rotate(-dir*.43);
       ink.globalAlpha=amount;ink.lineWidth=1.95;arc(0,0,5.9,2);ink.restore()
     }
     if(shut)arc(0,0,7.6,laugh?9:-6);
     if(sad&&(!shut||cry)){
       oval(dir*2,shut?-3.3:-6.4,4.2,1.55,'rgba(138,216,255,'+amount*.85+')');
       oval(dir*3,shut?-3:-6,1.48,.61,'rgba(244,252,255,'+amount+')')
     }
     if(cry&&shut){
       const f=(t*1.12+(dir>0?.37:0))%1;
       ink.globalAlpha=amount*Math.min(1,f*8,(1-f)*5);
       const u=dir*(4+2*f),v=-4-19*f*f;
       oval(u,v,1.85,2.7,'#86d4f4');oval(u-.41,v+.89,.77,1,'#efffff')
     }
   }
   ink.restore()
 }
 ink.save();ink.translate(0,165.3);
 if(laugh){
    const w=9+7*(smile-1),h=4+20*(smile-1);
    ink.fillStyle='#401e2a';ink.beginPath();ink.moveTo(-w,3);ink.quadraticCurveTo(0,-.6,w,3);
    ink.bezierCurveTo(w*.89,-h,-w*.88,-h,-w,3);ink.fill();ink.clip();
    oval(0,-.77*h,8.7,5.4,'#ff9785')
 }else if(sad){
   const h=cry?1.1+.8*Math.sin(15*t):0;
   arc(0,-2,6,5+h);
   if(cry)oval(0,-1.3,4.4,h,'#44212a')
 }else{
   ink.beginPath();
   for(let i=-8;i<=8;i++)ink.lineTo(i,1.23*Math.sin(i*.72+t*6));
   ink.stroke()
 }
 ink.restore()
}
function expression(b,clip,time,blend){
 const eyelid=b.Blink_L.scale.y, smile=b.Mouth.scale.x;
 const shut=eyelid<.32, happy=smile>1.085, oh=smile<.81, sleepy=smile<.97&&!oh;
 const joy=Math.round(Math.max(0,smile-1)*28);

 const amount=blend*T.MathUtils.smoothstep(Math.min(time,clip.duration-time),.17,.56);
 const mood=amount>.23&&(clip.pose||expressive.has(clip.name))?clip.name:'';
 // The eyes and drops keep moving even when the blink and mouth tracks hold.
 const tick=Math.floor(time*24);
 const key=mood?mood+tick+shut+joy:[shut,joy,oh,sleepy,happy].join();
 const open=!shut&&mood!=='Dizzy';
 for(const m of rig.eyes)m.visible=open;
 eyeShadow.value=open?T.MathUtils.smoothstep(eyelid,.32,.96):0;
 rig.mouth.visible=!mood&&!oh&&!happy;
 if(lastFace===key)return;
 lastFace=key;
 // Canvas coordinates in the rest projection, mm, +Y up, projected onto Face.
 ink.setTransform(1,0,0,1,0,0);ink.clearRect(0,0,384,224);
 ink.setTransform(3,0,0,-3,192,3*210);
 ink.lineCap='round';ink.lineWidth=2.05;ink.strokeStyle='#41222a';
 if(mood){
   if(clip.pose)paintMood(ink,mood,tick/24,amount,shut)
   else feeling(mood,tick/24,amount,smile,shut)
   faceMap.needsUpdate=true;return
 }
 for(const [x,y] of [[-26.4,185.9],[26.4,185.9]]){
   const dir=x<0?-1:1;
   if(happy||sleepy||oh){
     ink.save();ink.translate(x+dir*9,y-14);ink.scale(1,.59);
     let g=ink.createRadialGradient(0,0,0,0,0,14);
     g.addColorStop(0,'rgba(255,137,121,'+(sleepy?.24:.18+joy*.032)+')');
     g.addColorStop(1,'rgba(255,110,89,0)');ink.fillStyle=g;ink.fillRect(-15,-15,30,30);ink.restore()
   }
   if(shut){
     ink.beginPath();ink.moveTo(x-7,y);ink.quadraticCurveTo(x,y+(happy?7:-5.2),x+7,y);ink.stroke();
   }
 }
 ink.fillStyle='#401f26';ink.save();ink.translate(0,165.6);
 if(oh){ink.beginPath();ink.ellipse(0,0,3.7,4.6,0,0,Math.PI*2);ink.fill()}
 if(happy){
   const w=8+joy*.23;
   ink.beginPath();ink.moveTo(-w,2.6);ink.quadraticCurveTo(0,.6,w,2.6);
   ink.bezierCurveTo(w*.68,-8-joy*.4,-w*.68,-8-joy*.4,-w,2.6);ink.fill();
   ink.clip();ink.fillStyle='#e59181';ink.beginPath();ink.ellipse(0,-8.2,6,4.6,0,0,Math.PI*2);ink.fill()
 }
 ink.restore();faceMap.needsUpdate=true
}
function initRig(doc,array){
 const skin=doc.skins[0],ibm=array(skin.inverseBindMatrices).array;
 const nodes=skin.joints.map(i=>doc.nodes[i]),bones=nodes.map(n=>{
   const b=new T.Bone();b.name=n.name;b.position.fromArray(n.translation);return b
 });
 const inv=bones.map((b,i)=>new T.Matrix4().fromArray(ibm,i*16));
 matrices.value=bones.map(()=>new T.Matrix4());
 nodes.forEach((n,i)=>{for(const child of n.children||[])bones[i].add(bones[skin.joints.indexOf(child)])});
 const byName=Object.fromEntries(bones.map(b=>[b.name,b]));
 const clips=doc.animations.map(c=>{
   let duration=0;
   const tracks=c.channels.map(({sampler,target})=>{
     const input=c.samplers[sampler],times=array(input.input).array,values=array(input.output).array;
     const rotation=target.path==='rotation';
     const curve=new (rotation?T.QuaternionLinearInterpolant:T.LinearInterpolant)(times,values,rotation?4:3);
     const bone=bones[skin.joints.indexOf(target.node)];
     duration=Math.max(duration,times[times.length-1]);
     return {curve,dest:bone[rotation?'quaternion':target.path==='translation'?'position':'scale']}
   });
   return {name:c.name,duration,tracks}
 });
 rig={bones,nodes,byName,inv,eyes:[],mouth:null,clips:Object.fromEntries([...clips,...moods].map(c=>[c.name,c]))}
}
function lambMaterial(name){
 const wool=name==='Mantle'||name==='Forelock';
 const mode=wool?'WOOL':name.startsWith('Iris.')?'AMBER':name.startsWith('Diamond')?'GOLD':name.startsWith('Horn.')?'HORN':name==='Face'?'MASK':/^(Tail$|(Arm|Thumb|Foot|Ear)\.)/.test(name)?'SUEDE':'LINE';
 return new T.ShaderMaterial({
  uniforms:{tint,spill,eyeShadow,joints:matrices,expressionMap:{value:faceMap}},defines:{[mode]:1,...(name==='Diamond.001'?{PIN:1}:{})},
  vertexShader:`
  uniform mat4 joints[18];
  #ifdef MASK
    uniform float eyeShadow;
  #endif
  attribute vec4 joints_0,weights_0;
  attribute vec4 studio;
  attribute vec3 color;
  varying vec3 N, P, C, deformed;
  varying float access, loft;
  void main(){
    mat4 skin=joints[int(joints_0.x)]*weights_0.x+joints[int(joints_0.y)]*weights_0.y
             +joints[int(joints_0.z)]*weights_0.z+joints[int(joints_0.w)]*weights_0.w;
    N=mat3(skin)*(normal/max(vec3(.00001),vec3(dot(skin[0].xyz,skin[0].xyz),dot(skin[1].xyz,skin[1].xyz),dot(skin[2].xyz,skin[2].xyz))));
    P=position;deformed=(skin*vec4(position,1.)).xyz;loft=studio.a;
    vec3 baked=studio.rgb;
    #ifdef MASK
      // The face was baked with round eyes. Reconstruct the unoccluded
      // light from the bridge and temples in the rest pose (millimetres).
      vec2 mm=vec2(abs(P.x),P.y)*1000.;
      float radius=length((mm-vec2(26.4,185.9))*vec2(1.,.91));
      float restore=(1.-eyeShadow)*(1.-smoothstep(10.,17.,radius))*step(.074,P.z);
      vec3 bridge=P.x<0.?vec3(147.,135.,129.):vec3(142.,131.,126.);
      vec3 temple=P.x<0.?vec3(153.,139.,130.):vec3(131.,123.,122.);
      vec3 bare=mix(bridge,temple,clamp((mm.x-11.)/31.,0.,1.))/255.;
      baked=mix(baked,max(baked,bare),restore);
    #endif
    vec3 E=5.*baked*baked;
    #if defined(WOOL)
      // One short-range soft contact per flank, evaluated in the moving paw frame.
      float side=position.x<0.?-1.:1.;
      mat4 paw=joints[side<0.?5:6];
      vec3 centre=(paw*vec4(.0993*side,.111,.0775,1.)).xyz;
      vec3 d=transpose(mat3(paw))*(deformed-centre)/vec3(.019,.025,.019);
      E*=1.-.77*(1.-smoothstep(.4,3.9,dot(d,d)));
    #endif
    vec3 energy=E/(1.+.42*E);
    float visibility=smoothstep(.0,1.4,E.g);access=visibility;
    #if defined(WOOL)
      vec3 illumination=vec3(.042,.035,.029)+.62*energy;
      vec3 base=mix(vec3(1.,.90,.81),color,.58);
      C=base*(.072+1.07*(1.-exp(-1.57*illumination)))*(.79+.21*visibility);
    #elif defined(MASK)
      C=mix(color,vec3(.08,.042,.038),.70)*(vec3(.378,.342,.33)+vec3(2.00,2.02,1.98)*energy);
    #elif defined(SUEDE)
      C=color*(vec3(.14,.105,.113)+1.16*energy);
    #elif defined(HORN)
      C=mix(color,vec3(.92,.51,.241),.47)*(vec3(.39,.32,.37)+.72*energy);
    #elif defined(LINE)
      C=color*(.72+.38*energy);
    #else
      C=color;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*vec4(deformed,1.);
  }`,
  fragmentShader:`
  varying vec3 N,P,C,deformed;
  uniform mat4 modelMatrix;
  uniform vec3 tint,spill;
  uniform sampler2D expressionMap;
  varying float access, loft;

  float panel(vec3 h,vec3 l,float s){return pow(max(0.,dot(h,l)),s);}
  void main(){
    vec3 n=normalize(mat3(modelMatrix)*N);
    vec3 V=normalize(cameraPosition-(modelMatrix*vec4(deformed,1.)).xyz);
    vec3 R=reflect(-V,n);
    float edge=1.-clamp(dot(n,V),0.,1.);
    float fresnel=edge*edge;
    vec3 key=normalize(vec3(-.42,.61,.67));
    vec3 fill=normalize(vec3(.89,.32,.23));
    vec3 light=C;
    #if defined(WOOL)
      // Velvet sheen seen through the actual strand layer.
      float front=dot(n,vec3(-.4,.69,.59));
      light*=.96+.092*front;
      light*=.915+.085*access;
      light+=vec3(.039,.025,.016)*smoothstep(.47,.79,n.y);
      float softbox=smoothstep(-.012,.116,-deformed.x+.024*n.y);
      float grazing=smoothstep(.48,.98,dot(n,vec3(-.82,.24,.52)));
      light*=vec3(1.013,.984,.973)+vec3(.105,.068,.047)*softbox;
      light+=vec3(.169,.109,.061)*grazing*softbox*(.22+.78*access);
      light+=vec3(.58,.337,.191)*fresnel*softbox*(.27+.73*access);
      light+=vec3(.15,.14,.16)*fresnel*access;
      // Keep backlit clumps separated even against the large softbox.
      light*=1.-.12*smoothstep(.01,.125,-P.z)*smoothstep(.09,.23,P.y);
      float wrap=smoothstep(.04,.27,deformed.y-.48*deformed.x);
      light*=mix(vec3(.801,.719,.704),vec3(1.075,1.039,1.025),wrap);
      light+=vec3(.112,.068,.041)*softbox*(.42+.58*access);
      vec3 bounce=normalize(vec3(-.88,.15,.45));
      light+=vec3(.096,.054,.023)*softbox*max(0.,dot(n,bounce))*(.23+.77*access);
      light*=mix(vec3(1.),vec3(.81,.84,.948),smoothstep(.05,.146,deformed.x));
      light+=vec3(1.,.87,.74)*fresnel*(.016+.098*access);
      // Keep the individual locks visible on the lit shoulder at grazing angles.
      vec3 bright=max(light-.72,vec3(0.));
      light=light-bright+bright/(1.+2.15*bright);
      // Warm, wide valleys, with finer highlights at the tuft crests.
      light*=mix(vec3(.763,.723,.684),vec3(1.),loft);
      light+=vec3(.058,.046,.039)*fresnel*loft*(.34+.66*access);
    #elif defined(AMBER)

      float honey=smoothstep(.18,.66,C.g);
      light=mix(vec3(.445,.128,.009),vec3(1.,.483,.038),honey);
      light*=1.-.82*edge;
      light+=vec3(.42,.253,.09)*panel(R,normalize(vec3(-.26,-.85,.49)),4.);
      vec3 window=normalize(vec3(-.13,.632,.764));
      float gleam=dot(R,window)-.61*pow(abs(R.y-window.y),2.);
      light+=vec3(.52,.325,.14)*panel(R,window,5.);
      light=mix(light,vec3(1.,.988,.89),smoothstep(.795,.953,gleam));
      light+=vec3(.16,.105,.046)*smoothstep(.941,.998,dot(R,fill));
      light+=vec3(.104,.064,.014)*fresnel;
    #elif defined(SUEDE) || defined(MASK)
      light+=vec3(.052,.043,.04)*fresnel*(.22+.78*access)+vec3(.011,.009,.006)*panel(R,key,3.);
      light+=vec3(.009,.011,.015)*panel(R,fill,6.);
      #ifdef SUEDE
        float raking=pow(max(0.,dot(n,normalize(vec3(-.2,1.,-.41)))),4.);
        light*=.63+.344*smoothstep(-.63,.46,n.y);
        light+=vec3(.454,.387,.341)*raking*(.22+access*.58);
        light+=vec3(.025,.02,.024)*max(0.,n.x)*access;
        light+=vec3(.123,.074,.048)*smoothstep(.04,.135,-deformed.x)*(.19+.81*max(0.,n.y));
        light+=vec3(.88,.47,.278)*fresnel*smoothstep(.15,.95,-n.x)*access;
      #endif
    #elif defined(GOLD)
      // Split softbox reflection on the four polished facets.
      vec3 B=normalize(R+.36*n);
      float glint=panel(B,key,5.);
      float strip=1.-smoothstep(.025,.19,abs(B.y+.29*B.x-.59));
      float band=1.-smoothstep(.015,.105,abs(B.x+.31*B.y+.75));
      vec3 pos=P/vec3(.1273,.134,.12462)-vec3(0.,1.055,0.);
      vec2 local=pos.xy;
      local.y=.94539*local.y-.32593*pos.z;
      #ifdef PIN
        vec2 facet=(local+vec2(0.,.716))/vec2(.0616,.058);
      #else
        vec2 facet=(local+vec2(0.,.507))/vec2(.13275,.125);
      #endif
      float ridge=1.-smoothstep(.0,.115,min(abs(facet.x),abs(facet.y)));
      float bevel=1.-smoothstep(.0,.115,abs(abs(facet.x)+abs(facet.y)-.88));
      float sheen=1.-smoothstep(.0,.49,abs(facet.x+.3*facet.y+.276+.19*V.x));
      light=C*(.204+.46*max(0.,B.y)+.71*glint+.35*panel(B,fill,5.)
             +.23*sheen+.15*max(0.,-B.x)+.13*facet.y);
      light+=vec3(.38,.228,.104)*(.43*ridge+.32*bevel+.21*sheen);
      light+=vec3(1.,.72,.39)*(.77*strip+.56*band+.41*glint);
    #elif defined(HORN)
      light*=vec3(.97,.826,.73);
      light+=vec3(.68,.60,.51)*panel(R,key,33.)+vec3(.26,.22,.175)*fresnel+vec3(.33,.22,.17)*panel(R,fill,16.);
    #endif
    #if defined(MASK) || defined(AMBER)
      vec2 mm=P.xy*1000.;
      #ifdef AMBER
        // Compensate for foreshortening at the curved lower rim.
        mm.y=179.5+(mm.y-179.5)*.74;
      #endif
      vec2 uv=(mm-vec2(-64.,135.3333))/vec2(128.,74.6667);
      vec4 paint=texture2D(expressionMap,uv);
      #ifdef AMBER
        // The iris stands proud of the face. Project only the blue-white
        // tear film onto its lower edge, keeping the warm blush on the cheek.
        paint.a=min(1.,paint.a*1.2)*smoothstep(.28,.7,paint.b);
        paint.rgb=mix(vec3(.04,.56,1.08),vec3(.94,1.,1.),smoothstep(.39,.92,paint.r));
      #endif
      light=mix(light,paint.rgb,paint.a*smoothstep(.055,.074,P.z));
    #endif
    // Local window, equipment and reflected blue light add to the baked occlusion.
    #if defined(AMBER) || defined(GOLD)
      light*=vec3(.82,.81,.79);
    #else
      light*=tint*(.65+.35*max(0.,n.y)) + spill*max(0.,dot(n,normalize(vec3(-.8,.48,-.35))));
      light+=vec3(.10,.19,.34)*fresnel*max(0.,n.y+.21);
    #endif
    gl_FragColor=vec4(light,1.);
    #include <colorspace_fragment>
  }`
 });
}
function fiber(s,g,curl){
 const {position:p,normal:n,studio:light}=g.attributes,idx=g.index.array;
 const groups=curl?(mobile?110:370):(mobile?1750:6500),siblings=3,steps=mobile?2:3;
 const count=groups*siblings, stride=steps+1;
 const pos=new Float32Array(count*stride*3),info=new Uint8Array(count*stride*4);
 const follow=new Uint8Array(count*stride*3);
 const lines=new Uint32Array(count*steps*2),areas=new Float64Array(idx.length/3);
 const a=new T.Vector3,b=a.clone(),v=a.clone(),normal=a.clone(),axis=a.clone(),side=a.clone(),pt=a.clone();
 let seed=6853;const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 let total=0,written=0;
 for(let j=0;j<areas.length;j++){
   v.fromBufferAttribute(p,idx[j*3]);
   a.fromBufferAttribute(p,idx[j*3+1]).sub(v);
   b.fromBufferAttribute(p,idx[j*3+2]).sub(v);
   areas[j]=(total+=a.cross(b).length());
 }
 for(let i=0;i<groups;i++){
   const r=total*rand();let lo=0,hi=areas.length-1;
   while(lo<hi){let mid=(lo+hi)>>1;if(areas[mid]<r)lo=mid+1;else hi=mid}
   let u=Math.sqrt(rand()),w=u*rand(),l=0,crest=0,followWeight=0,flank=0,back=0;
   v.set(0,0,0);normal.set(0,0,0);
   for(let j=0;j<3;j++){
     const k=idx[lo*3+j],f=j===0?1-u:j===1?u-w:w;
     const weights=g.attributes.weights_0;
     followWeight+=weights.getY(k)*f;
     flank+=weights.getZ(k)*f*(p.getX(k)<0?-1:1);
     back+=weights.getW(k)*f;v.addScaledVector(a.fromBufferAttribute(p,k),f);
     normal.addScaledVector(a.fromBufferAttribute(n,k),f);crest+=f*light.getW(k);l+=f*light.getY(k)*(.91+.09*light.getW(k))
   }
   normal.normalize();
   if(l<.065||v.y<.009)continue;
   // A continuous comb field follows the whorl and drapes down the flanks.
   const x=v.x*73,y=(v.y-.141)*73,z=v.z*73;
   if(curl)axis.set(v.y-.237,-v.x-.002,-.3*v.x);
   else axis.set(.61*Math.sin(y+z*.6)+.17*Math.sin(2*x),-.74+.49*Math.cos(z-x*.6),.55*Math.cos(x+.83*y));
   if(!curl){
     // Curl around the raised centre of each lock, following its surface normal.
     b.set(v.x/.95,v.y-.141,v.z/.93).normalize();
     // Follow each crest; long fibers comb across the valley into its neighbour.
     const swirl=3.1+1.18*Math.sin(.62*y+.47*z+.36*x);
     axis.addScaledVector(a.crossVectors(b,normal),swirl);
     axis.addScaledVector(b,-.72*(1.-crest));
   }
   axis.addScaledVector(normal,-axis.dot(normal));
   a.set(rand()-.5,rand()-.5,rand()-.5).cross(normal);
   axis.addScaledVector(a,curl?.029:.37).normalize();side.crossVectors(normal,axis);
   const clump=.5+.5*Math.sin(x+Math.cos(z))*Math.cos(y-x*.42)*Math.sin(z-.63*y);
   // Shorten fibers in the face opening, where a long coat would hide the smile.
   const fy=v.y-.141;
   const fx=v.x/.95, up=.945*fy-.326*v.z/.93;
   const face=v.z>.04278?1-T.MathUtils.smoothstep(Math.hypot(fx/.086,(up-.003)/.06),.81,1.36):0;
   const unit=(curl?.43:1-.614*face)*(.78+.22*T.MathUtils.smoothstep(v.y,.015,.125))*(.732+.49*clump)*(.74+.26*T.MathUtils.smoothstep(l,.065,.39));
   const twist=(.0042*Math.sin(.9*x-.72*y+.51*z)+(rand()-.5)*.0048)*unit;
   for(let k=0;k<siblings;k++){
     const start=unit*(rand()-.5)*.0037,spread=unit*(rand()-.5)*.0048;
     const down=k<2;
     const height=unit*(down?.68:1.06)*(.0032+.0041*rand()+(rand()<.023?.0025:0));
     const len=unit*(.0054+.0072*rand())*(1.24-.24*crest),bend=twist+(rand()-.5)*.0026;
     const angle=1.44+rand()*1.26,lum=Math.min(1,l*(.89+.2*rand()));
     for(let j=0;j<=steps;j++){
       const t=j/steps,ix=written*stride+j;
       pt.copy(v).addScaledVector(normal,height*Math.sin(angle*t)-.00032)
         .addScaledVector(axis,start+len*t*(.34+.66*t))
         .addScaledVector(side,spread*(1.-.5*t)+bend*Math.sin(t*2.61));
       pt.toArray(pos,ix*3);follow[3*ix]=Math.round(255*followWeight);
       follow[3*ix+1]=128+Math.round(127*flank);follow[3*ix+2]=Math.round(255*back);
       info[4*ix]=Math.round(127*normal.x+128);info[4*ix+1]=Math.round(127*normal.y+128);
       info[4*ix+2]=Math.round(127*normal.z+128);info[4*ix+3]=Math.round(255*lum);
       if(j){const off=2*(written*steps+j-1);lines[off]=ix-1;lines[off+1]=ix}
     }
     written++
   }
 }
 const geo=new T.BufferGeometry();
 geo.setIndex(new T.BufferAttribute(lines.subarray(0,written*steps*2),1));
 geo.userData.stride=2*steps*siblings;
 geo.setAttribute('position',new T.BufferAttribute(pos.subarray(0,written*stride*3),3));
 geo.setAttribute('follow',new T.BufferAttribute(follow.subarray(0,written*stride*3),3,true));
 geo.setAttribute('root',new T.BufferAttribute(info.subarray(0,written*stride*4),4,true));
 const tuft=new T.LineSegments(geo,new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{joints:matrices,tint},defines:{STEPS:steps,FIRST:curl?2:1,SECOND:curl?11:2},
   vertexShader:`
    uniform vec3 tint;uniform mat4 joints[18];attribute vec3 follow;attribute vec4 root; varying vec4 strand;
    void main(){
      float side=(255.*follow.y-128.)/127.;
      mat4 skin=joints[FIRST]*(1.-follow.x-abs(side)-follow.z)+joints[SECOND]*follow.x
               +joints[side<0.?15:16]*abs(side)+joints[17]*follow.z;
      vec3 n=normalize(mat3(skin)*(root.xyz*255.-128.));
      vec4 eye=modelViewMatrix*skin*vec4(position,1.);
      vec3 view=normalize(-eye.xyz);
      float d=dot(normalize(normalMatrix*n),view);
      float rim=1.-clamp(abs(d),0.,1.);
      float t=float(gl_VertexID%(STEPS+1))/float(STEPS);
      float E=5.*root.w*root.w;
      float lit=1.-exp(-1.07*E/(1.+.42*E));
      float left=smoothstep(-.03,.14,-position.x);
      vec3 hue=mix(vec3(.874,.738,.69),vec3(1.28,.99,.775),left);
      hue*=.73+.27*smoothstep(.016,.135,position.y);
      vec3 c=hue*(.094+1.012*lit)*(.78+.49*t);
      c+=vec3(.238,.161,.095)*rim*rim*(.21+lit)*(.5+left);
      float alpha=(.14+.271*rim*rim)*(.94-.72*t*t)*smoothstep(-.42,-.03,d);
      strand=vec4(c*tint,alpha);
      gl_Position=projectionMatrix*eye;
    }`,
   fragmentShader:`
    varying vec4 strand;
    void main(){
      gl_FragColor=strand;
      #include <colorspace_fragment>
    }`
 }));
 tuft.frustumCulled=false;s.add(tuft);fibers.push(tuft)
}

// Merge parts using the same shader and visibility so each pass needs only
// one draw per material family. Joint indices already reference one skeleton.
function join(parts){
 if(parts.length===1)return parts[0]
 const g=new T.BufferGeometry()
 for(const [id,a] of Object.entries(parts[0].attributes)){
   const data=new a.array.constructor(parts.reduce((n,p)=>n+p.attributes[id].array.length,0))
   let i=0
   for(const p of parts){const v=p.attributes[id].array;data.set(v,i);i+=v.length}
   g.setAttribute(id,new T.BufferAttribute(data,a.itemSize,a.normalized))
 }
 const idx=new Uint16Array(parts.reduce((n,p)=>n+p.index.count,0))
 let start=0,k=0
 for(const p of parts){for(const i of p.index.array)idx[k++]=i+start;start+=p.attributes.position.count}
 if(start>65535)throw Error('小羊网格超出索引范围')
 g.setIndex(new T.BufferAttribute(idx,1))
 return g
}
// Layer a single gesture onto the sampled idle pose before blending clips.
function idlePose(b,g){
 if(g.t<=0)return
 const x=g.t/g.length,d=g.side,a=g.amount*Math.sin(Math.PI*x)**2
 const ear=d<0?b.Ear_L:b.Ear_R
 switch(g.kind){
 case 0: // Listen
   b.Head.rotateY(d*.25*a);b.Head.rotateZ(-d*.089*a)
   ear.rotateZ(.13*d*a);b.Body.rotateZ(-.029*d*a);break
 case 1: // One ear flicks
   ear.rotateZ(.24*d*a*Math.sin(4*Math.PI*x));ear.rotateY(.1*a);break
 case 2: // Two sniffs, followed by the curl
   b.Head.rotateX(-.12*a*(1+.46*Math.sin(4*Math.PI*x)))
   b.Curl.rotateX(.084*a*Math.sin(4*Math.PI*x-.5));break
 case 3: // Look back as the tip of the tail follows its base
   b.TailBase.rotateZ(.38*a*Math.sin(5*Math.PI*x))
   b.TailTip.rotateZ(.24*a*Math.sin(5*Math.PI*x-.74))
   b.Head.rotateY(.13*d*a);b.Body.rotateZ(.045*a*Math.sin(3*Math.PI*x));break
 case 4: // Nod
   b.Head.rotateX(.12*a);b.Ear_R.rotateZ(-.15*a);b.Ear_L.rotateZ(.12*a)
   b.Paw_R.rotateZ(.18*a);b.Body.position.y-=.003*a;break
 }
}

// Add to the rig's baked springs in local space. Sample by clip time so
// scrubbing, frame skips and crossfades all give the same ear pose.
const laughBeats=[.72,1.11,1.44,2.05,2.44,2.76]
const sobBeats=[1.18,1.53,2.22,2.63,2.96]
function earPose(ear,side,name,time,duration){
 const t=time-side*.035,phase=2*Math.PI*t/duration
 const smooth=T.MathUtils.smoothstep
 const hold=(a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
 const pulse=(at,width)=>1-smooth(Math.abs(t-at),0,width)
 // Degrees relative to the clip. Positive lift perks up the tip, positive
 // reach turns the inner ear toward the face.
 let lift=0,reach=0
 switch(name){
 case 'Doze':{
   const sleep=hold(.63,1.74,4.26,5.04)
   lift=-(32+2*side+1.6*Math.sin(2*phase-.6))*sleep
        -3*pulse(1.76,.34)+7*pulse(5.06,.22)-2*pulse(5.31,.17)
   reach=12*sleep
   break
 }
 case 'Downcast':
 case 'Cry':{
   const cry=name==='Cry',low=hold(.28,1.12,duration-.85,duration-.09)
   lift=-(cry?23:16)*low
   reach=8*low
   if(cry)for(const beat of sobBeats)lift+=4*pulse(beat+.095,.16)
   break
 }
 case 'Dizzy':{
   const sway=hold(.25,.83,2.7,3.48)
   lift=sway*(-8-7*side*Math.sin(phase*2.6-1.25))
   reach=side*5*sway*Math.cos(phase*2.6)
   break
 }
 case 'Curious':{
   const listen=hold(.34,.98,2.21,3.09)
   lift=(side<0?14:-10)*listen
   reach=(side<0?16:3)*listen
   break
 }
 case 'Wave':
   lift=(side<0?12:6)*hold(.35,.84,2.39,3.08)-4*pulse(.33,.23)+4*pulse(1.7,.26)
   break
 case 'Laugh':
   lift=7*hold(.24,.68,2.87,3.42)
   for(const beat of laughBeats)lift+=7*pulse(beat+.09,.16)-3*pulse(beat-.07,.14)
   break
 case 'Hop':
   lift=-9*pulse(.75,.19)+9*pulse(1.01,.17)-8*pulse(1.22,.16)+4*pulse(1.45,.2)
   break
 case 'Wag':
   lift=hold(.12,.64,2.71,3.33)*(5+4*Math.sin(3*phase-.8))
   break
 case 'Turn':
   lift=6*pulse(.5,.4)-5*pulse(3.05,.3)+3*pulse(3.32,.22)
   reach=side*7*hold(.58,1.72,1.94,3.09)
   break
 case 'Walk':
   lift=-3.5*Math.cos(2*phase-.55)+side*1.5*Math.sin(phase)
   break
 case 'Trot':
   lift=-6*Math.cos(2*phase-2.95)
   break
 }
 ear.rotateY(-side*reach*Math.PI/180)
 ear.rotateZ(side*lift*Math.PI/180)
}

function shade(root){
 const contact={value:[new T.Vector3(),new T.Vector3()]},lift={value:0},settled={value:0}
 const shadow=new T.Mesh(new T.PlaneGeometry(.68,.68),new T.ShaderMaterial({
  uniforms:{contact,lift,settled},transparent:true,depthWrite:false,
  vertexShader:`varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform vec3 contact[2];uniform float lift,settled;
    float footShade(vec3 c){
      vec2 d=p-c.xy;
      return exp(-dot(d,d)*690./(1.+45.*c.z)-85.*c.z);
    }
    void main(){
      float feet=max(footShade(contact[0]),footShade(contact[1]));
      float pressure=mix(feet,exp(-dot(p,p)*200.),settled)*(1.-lift);
      float body=exp(-dot(p,p)*63.)*(.74-.31*lift);
      gl_FragColor=vec4(.001,.002,.007,.88*(body+pressure*(1.-body)));
    }`
 }))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.005;shadow.renderOrder=1
 root.add(shadow)
 return ()=>{
   const {Root,Body}=rig.byName
   lift.value=T.MathUtils.clamp(Root.position.y/.038,0,1)
   settled.value=T.MathUtils.smoothstep(.129+.11*(Body.scale.y-1)-Body.position.y,.005,.0155)
   for(let i=0;i<2;i++){
     const e=(i?rig.byName.Foot_R:rig.byName.Foot_L).matrixWorld.elements
     contact.value[i].set(e[12],-e[14],Math.max(0,e[13]-.013))
   }
 }
}

export async function loadLamb(scene){
 const response=await fetch(mobile?'./lamb-mobile.glb':'./companion.glb')
 if(!response.ok)throw Error('小羊模型载入失败')
 const bytes=new Uint8Array(await response.arrayBuffer())
 const len=new DataView(bytes.buffer).getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+len)))
 function array(i){
    let a=doc.accessors[i],b=doc.bufferViews[a.bufferView],Type=a.componentType===5125?Uint32Array:a.componentType===5121?Uint8Array:Float32Array;
    return new T.BufferAttribute(new Type(bytes.buffer,28+len+b.byteOffset,b.byteLength/Type.BYTES_PER_ELEMENT),{VEC3:3,VEC4:4,MAT4:16,SCALAR:1}[a.type],!!a.normalized)
 }

 return ()=>attachLamb(scene,doc,array)
}
function attachLamb(scene,doc,array){
 initRig(doc,array)
 const root=new T.Group(), batches=new Map()
 root.name='MieMie Companion'
 root.scale.setScalar(scale)
 for(const {name,primitives} of doc.meshes){
   if(name.startsWith('Catchlight.'))continue
   const p=primitives[0],g=new T.BufferGeometry()
   for(const [id,index] of Object.entries(p.attributes))g.setAttribute(id==='COLOR_0'?'color':id==='_STUDIO'?'studio':id.toLowerCase(),array(index))
   g.setIndex(array(p.indices))
   if(name==='Mantle'||name==='Forelock')fiber(root,g,name==='Forelock')
   const family=/^(Arm|Thumb|Foot|Tail|Ear)/.test(name)?'Arm.L':name==='Forelock'?'Mantle':name.replace(/\.R$/,'.L')
   if(!batches.has(family))batches.set(family,[])
   batches.get(family).push(g)
 }
 for(const [name,parts] of batches){
   const g=join(parts)
   const obj=new T.Mesh(g,lambMaterial(name))
   obj.frustumCulled=false;root.add(obj)
   if(/^(Iris|Lash)/.test(name))rig.eyes.push(obj)
   if(name==='Smile')rig.mouth=obj
 }
 const shadow=shade(root)
 const lamps=scene.children.filter(x=>x.isPointLight)
 const {bones,nodes,byName,inv,clips}=rig
 const prev=bones.map(()=>({p:new T.Vector3(),q:new T.Quaternion(),s:new T.Vector3()}))
 let last='',age=0,skipped=0
 const ahead=new T.Vector3()
 const rest=new T.Vector3(),identity=new T.Quaternion(),unit=new T.Vector3(1,1,1)
 scene.add(root)
 function draw(actor,camera,dt,studio=false){
   root.position.set(actor.x,.001,actor.z)
   root.rotation.y=actor.yaw
   const distance=root.position.distanceTo(camera.position)
   const inView=ahead.set(actor.x,.2,actor.z).project(camera)
   // Keep the floor reflection of a just-offscreen character. Skip work
   // behind the viewer or inside the near plane of a low ride camera.
   root.visible=inView.z<=1.01&&inView.z>=-1&&Math.abs(inView.x)<1.6+1/distance&&distance>.31
   if(!root.visible){last='';return}
   const detail=T.MathUtils.smoothstep(camera.zoom/distance,.14,mobile?.58:.41)
   for(const tuft of fibers){
      const g=tuft.geometry,k=g.userData.stride
      g.setDrawRange(0,k*Math.floor(detail*g.index.count/k))
      tuft.visible=g.drawRange.count>0
   }
   const name=actor.action
   skipped+=dt
   if(name===last&&mobile&&distance>3&&skipped<.039&&dt>0)return
   age+=skipped;skipped=0
   if(name!==last||actor.restart){
     bones.forEach((b,i)=>{prev[i].p.copy(b.position);prev[i].q.copy(b.quaternion);prev[i].s.copy(b.scale)})
     age=last?0:1;last=name
   }
   const clip=clips[name],time=actor.time%clip.duration
   bones.forEach((b,i)=>{b.position.fromArray(nodes[i].translation);b.quaternion.identity();b.scale.setScalar(1)})
   for(const {curve,dest} of clip.tracks)dest.fromArray(curve.evaluate(time))
   if(clip.pose)clip.pose(byName,name,time,clip.duration)
   else if(name!=='Idle'){
     earPose(byName.Ear_L,-1,name,time,clip.duration)
     earPose(byName.Ear_R,1,name,time,clip.duration)
   }
   if(studio&&name==='Idle'&&actor.gesture)idlePose(byName,actor.gesture)
   if(name==='Walk'||name==='Trot'){
     if(!studio){
       for(const b of [byName.Foot_L,byName.Foot_R])b.position.z=.018+(b.position.z-.018)*actor.stride
     }else if(actor.cycles===1){
       const ease=T.MathUtils.smoothstep(time,clip.duration-.24,clip.duration)
       if(ease>0)bones.forEach((b,i)=>{
         b.position.lerp(rest.fromArray(nodes[i].translation),ease)
         b.scale.lerp(unit,ease)
         b.quaternion.slerp(identity,ease)
       })
     }
   }
   const blend=1-T.MathUtils.smoothstep(age,0,.24)
   if(blend>0)bones.forEach((b,i)=>{b.position.lerp(prev[i].p,blend);b.quaternion.slerp(prev[i].q,blend);b.scale.lerp(prev[i].s,blend)})
   if(actor.pivot>0){
     const lift=.01*actor.pivot*Math.sin(actor.step)
     byName.Foot_L.position.y+=Math.max(0,lift)
     byName.Foot_R.position.y+=Math.max(0,-lift)
   }
   byName.Head.rotateX(actor.pitch)
   byName.Head.rotateY(actor.look)
   bones[0].updateMatrixWorld(true)
   bones.forEach((b,i)=>matrices.value[i].multiplyMatrices(b.matrixWorld,inv[i]))
   expression(byName,clip,time,Math.min(1,age/.24));shadow()
   if(studio){
     tint.value.set(.92,.94,1.02)
     spill.value.set(.10,.21,.39)
     return
   }
   // Cool ambient, the cell's blue uplight and inverse-distance spill from
   // the actual moving fixtures. No new point lights or shadow maps.
   const r=Math.hypot(actor.x,actor.z)
   tint.value.set(.36,.41,.53)
   spill.value.set(.14,.21,.34)
   for(const light of lamps){
     const d=light.position.distanceTo(root.position)
     if(d>=light.distance)continue
     const k=.64*light.intensity*(1-d/light.distance)/(1+d*d)
     const {r,g,b}=light.color
     tint.value.x+=r*k; tint.value.y+=g*k;tint.value.z+=b*k
   }
   const blue=.14*Math.max(0,2.48-r)
   tint.value.y+=blue*.4;tint.value.z+=blue
 }
 return {draw,root,duration:name=>clips[name].duration,resetPose(){last='';skipped=0}}
}
