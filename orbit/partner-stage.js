import * as T from './vendor/three.module.min.js'

// Paint a fixed sky once per viewport. The pedestal, contact shadow and
// rig share world coordinates so the feet stay planted during inspection.
function sky(){
  const canvas=document.createElement('canvas')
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
    const unit=Math.min(1,a)
    for(let i=0;i<a*980;i++){
      const x=random()*a,y=random(),s=random()**6
      c.fillStyle='rgba(198,229,255,'+(.22+.74*random())+')'
      c.beginPath();c.arc(x,y,.00052+s*.00105,0,tau);c.fill()
      if(s>.91){
        glow(x,y,.011,[[0,'#b9e9ff99'],[1,'#60aaff00']])
        c.fillStyle='#d6f6ff91'
        c.fillRect(x-.004,y-.00031,.008,.00062)
        c.fillRect(x-.00031,y-.006,.00062,.012)
      }
    }
    // A distant ringed planet echoes the gold satellite in the orrery.
    c.save()
    c.translate(a>1.38?a*.78:a*.852,a>1.38?.275:.219)
    c.scale(unit,unit);c.rotate(-.36)
    glow(0,0,.19,[[0,'#f6c59b66'],[1,'#d38a5500']])
    function rings(start){
      for(const [r,width,color] of [[.112,.001,'#ffdbaccc'],[.096,.006,'#ffcb9177'],[.087,.002,'#ffe4ad88'],[.082,.001,'#ffe6c39a']]){
        c.lineWidth=width;c.strokeStyle=color
        c.beginPath();c.ellipse(0,0,r,r*.23,0,start,start+Math.PI);c.stroke()
      }
    }
    rings(Math.PI)
    c.save()
    c.beginPath();c.arc(0,0,.055,0,tau);c.clip()
    glow(.027,.024,.108,[[0,'#17213f'],[.49,'#3a3652'],[.73,'#986e66'],[.84,'#f9cb9c'],[.89,'#ffe9c8'],[1,'#ffd689']])
    for(let j=0;j<90;j++){
      c.strokeStyle='rgba(255,223,193,'+random()*.09+')';c.lineWidth=random()*.002
      c.beginPath();c.ellipse(0,random()*.14-.08,.083,.013,0,0,Math.PI);c.stroke()
    }
    c.restore();rings(0);c.restore()
    // Atmospheric limb, with several thin, slightly inclined orbital traces.
    const radius=Math.max(1.4,a*1.55)
    const y=.565+radius
    glow(a/2,y,radius+.17,[[0,'#061024'],[(radius-.22)/(radius+.17),'#091b37'],
      [(radius-.019)/(radius+.17),'#235184'],[radius/(radius+.17),'#77d6ff'],
      [(radius+.004)/(radius+.17),'#387aceaa'],[1,'#285acd00']])
    for(let i=0;i<3;i++){
      c.strokeStyle=['#87c8ff3b','#92c9ff70','#ffdda95c'][i];c.lineWidth=.00085
      c.beginPath();c.arc(a*(.5-.21*i),y+.03*i,radius+.077,0,tau);c.stroke()
    }
    map.needsUpdate=true
  }
  return {map,resize}
}

export function partnerStage(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.03,6)
  const stars=sky()
  scene.background=stars.map
  const base=new T.Mesh(new T.PlaneGeometry(1.12,1.12),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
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
  function frame(yaw,pitch,zoom){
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
