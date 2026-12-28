import * as T from './vendor/three.module.min.js'

// Lathe profiles run from the base to the centre of the free surface.
// Rings close to the wall turn up slightly to form a continuous meniscus.
function volume(rings,segments){
  return new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),segments)
}

export function milkFill(jar,r,slot){
  const height=r*(1.80+.036*Math.sin(slot*2.31))
  const fluid=volume([[0,.004],[.79*r,.004],[.89*r,.007],[.918*r,.012],
    [.918*r,.041],[.918*r,height-.003],[.915*r,height+.0017],
    [.87*r,height+.00036],[.69*r,height],[.38*r,height],[0,height]],36)
  const slope=new T.Vector2()
  const material=new T.MeshStandardMaterial({color:0xfff1d7,roughness:.365,metalness:0})
  material.onBeforeCompile=s=>{
    s.uniforms.slope={value:slope}
    s.uniforms.level={value:height}
    s.vertexShader='uniform vec2 slope; uniform float level; varying float depthInMilk;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        objectNormal.xz-=objectNormal.y*slope;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.y+=dot(position.xz,slope)*smoothstep(.015,.066,position.y);
        depthInMilk=level-position.y;`)
    s.fragmentShader='varying float depthInMilk;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=exp(-abs(depthInMilk)*450.);
      outgoingLight=outgoingLight*.78+vec3(.116,.093,.075);
      outgoingLight+=vec3(.32,.28,.22)*rim;
      #include <opaque_fragment>`)
  }
  const body=new T.Mesh(fluid,material)
  body.userData.keepLocal=true
  body.name='milk-fill'
  jar.add(body)

  // Damped free-surface tilt in the moving bottle frame. Acceleration is
  // measured at the gripper centre (metres), independent of parent changes.
  let vx=0,vz=0,px=0,pz=0,ux=0,uz=0,held=false
  return (dt,gripped,tilt,centre)=>{
    if(dt===0)return
    if(dt<0){
      if(!gripped){slope.set(0,0);vx=vz=0}
      held=false
      return
    }
    const dx=gripped&&held?(centre.x-px)/dt:0
    const dz=gripped&&held?(centre.z-pz)/dt:0
    const ax=T.MathUtils.clamp((dx-ux)/dt,-2.4,2.4)
    const az=T.MathUtils.clamp((dz-uz)/dt,-2.4,2.4)
    ux=dx;uz=dz;px=centre.x;pz=centre.z;held=gripped
    const steps=Math.ceil(dt*120),h=dt/steps
    const target=gripped?-Math.tan(tilt):0
    for(let j=0;j<steps;j++){
      vx+=h*(216*(target-ax/9.81-slope.x)-8.8*vx)
      vz+=h*(216*(-az/9.81-slope.y)-8.8*vz)
      slope.x+=h*vx;slope.y+=h*vz
      // Keep the high edge below the shoulder, including at peak swing.
      slope.clampLength(0,.305)
    }
    if(!gripped&&slope.lengthSq()<1e-8&&vx*vx+vz*vz<1e-6){
      slope.set(0,0);vx=vz=0
    }
  }
}

export function reservoir(parent,h,id,clock){
  const geo=volume([[.066,0],[.066,h-.015],[.066,h-.003],[.0658,h+.0019],
    [.064,h+.0006],[.059,h],[.05,h],[.04,h],[.03,h],[.02,h],[.01,h],[0,h]],48)
  const mat=new T.ShaderMaterial({
    uniforms:{clock,level:{value:h},seed:{value:id*2.31}},
    vertexShader:`
      uniform float clock,level,seed;
      varying vec3 localP,viewRay;
      varying float depthToSurface;
      void main(){
        float t=clock*(1.36+.053*seed)+seed;
        vec3 p=position;
        vec2 q=p.xz/.066;
        float wave=.0044*dot(q,vec2(sin(t),.76*cos(1.23*t)))+
          .00155*sin(4.*q.x+3.*q.y-2.18*t)*cos(2.*q.y+t);
        p.y+=smoothstep(level-.045,level-.004,p.y)*wave;
        localP=p;
        depthToSurface=level-position.y;
        vec4 v=modelViewMatrix*vec4(p,1.);
        viewRay=(-v.xyz)*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 localP,viewRay;
      varying float depthToSurface;
      uniform float clock,level,seed;

      // Project tiny air pockets at varying depths onto the eye ray.
      // Faint underside and a narrow upper rim, with pixel coverage at distance.
      vec3 rising(vec3 ray,float lane,float t,float pixel){
        float pitch=.056+.012*lane;
        float climb=t*(.032+.0046*lane)+lane*.173;
        float centreY=localP.y-dot(localP.xz,ray.xz)*ray.y/max(.01,dot(ray.xz,ray.xz));
        float k=floor((centreY-climb)/pitch+.5);
        float phase=lane*2.4+k*5.7+seed;
        float y=k*pitch+climb;
        vec2 xz=.034*vec2(sin(phase),cos(phase*1.3))+.006*vec2(sin(t*2.+phase),cos(phase+y*36.));
        vec3 delta=localP-vec3(xz.x,y,xz.y);
        vec3 q=delta-dot(delta,ray)*ray;
        float radius=.00195+.0011*sin(phase*2.19);
        float a=max(pixel*.65,.0002);
        float d=length(q);
        float rim=1.-smoothstep(.0,a+radius*.3,abs(d-radius*.75));
        float shape=1.-smoothstep(radius*.47,radius+a,d);
        float alpha=smoothstep(.006,.027,y)*smoothstep(.009,.025,level-y)*min(1.,radius/a);
        alpha*=1.-smoothstep(.33,.5,abs(centreY-y)/pitch);
        return vec3(.19,.52,.76)*alpha*(.75*rim+.21*shape)*clamp(.59+q.y/(radius+a),.16,1.25);
      }
      void main(){
        vec3 ray=normalize(viewRay);
        float t=clock+seed;
        float h=localP.y/level;
        vec2 q=localP.xz/.066;
        float pixel=max(length(dFdx(localP)),length(dFdy(localP)));
        vec3 normal=normalize(cross(dFdx(localP),dFdy(localP)));
        float edge=1.-clamp(dot(normal,ray),0.,1.);
        float swirl=sin(7.*q.x+4.*q.y+4.*h-t*.67);
        float stria=.5+.5*cos(8.*q.y-3.*q.x+sin(4.*h-1.33*t)+swirl*.72);
        float shafts=stria*stria*stria;
        float caustic=sin(14.*q.x+7.*q.y+2.1*t+2.*swirl);
        vec3 c=vec3(.001,.027,.081)+vec3(.004,.115,.32)*
          (.29*shafts+.66*edge+.16*swirl+.2);
        c+=vec3(.005,.38,.71)*exp(-h*8.2)*(.87+.39*caustic+.72*stria);
        c+=vec3(.02,.31,.53)*exp(-abs(depthToSurface)*164.);
        c+=vec3(.075,.285,.37)*smoothstep(.35,.86,normal.y)*(.72+.33*caustic);
        float visibility=1.-smoothstep(.48,.76,abs(ray.y));
        if(visibility>0.){
          for(int i=0;i<4;i++)c+=visibility*rising(ray,float(i),t,pixel);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const fill=new T.Mesh(geo,mat)
  fill.position.y=-.138
  fill.name='reservoir-fill'
  fill.userData.keepLocal=true
  parent.add(fill)
}
