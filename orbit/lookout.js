import * as T from './vendor/three.module.min.js'
import {group,mesh,box,black,steel,nickel,night,ice,blue,paint} from './hardware.js'
import {bolt,satin} from './equipment.js'
import {orbitalSky} from './exterior.js'

// Quarter-cylinder tangent to the hatch wall and the port side. Distances
// along the arc are measured on the inner shell, with positive depth inboard.
const radius=1.9,span=radius*Math.PI/2
const theta=s=>s/radius+Math.PI/4
const dark=satin(0x1e2b3c,.39,.61,.09)
const pearl=satin(0x8696aa,.33,.64,.185)
const frost=paint(0xbbe9ff)
// Light beneath the curved sill falls off across the recessed cabinet.
// Use actual height so the reveal remains fixed in the floor reflection.
const brushed=satin(0x445568,.365,.66,.126)
const finish=brushed.onBeforeCompile
brushed.onBeforeCompile=s=>{
  finish(s)
  s.vertexShader='varying vec3 jamb;\n'+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\njamb=(modelMatrix*vec4(position,1.)).xyz;')
  s.fragmentShader='varying vec3 jamb;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    float y=jamb.y;
    float along=abs(jamb.x+jamb.z+.547);
    float keyLight=exp(-abs(y-.974)*11.)*(1.-smoothstep(1.21,1.64,along));
    float pull=exp(-abs(y-.682)*25.)*(1.-smoothstep(.201,.31,abs(along-1.11)));
    outgoingLight*=mix(.36,1.,smoothstep(.24,.84,y))*(1.-.79*pull);
    outgoingLight+=vec3(.021,.063,.132)*keyLight;
    #include <opaque_fragment>`)
}
function mount(g,s,y,d){
  const a=theta(s)
  const p=group(g,(radius-d)*Math.sin(a),y,-(radius-d)*Math.cos(a))
  p.rotation.y=-a
  return p
}
function band(g,m,s,y,d,w,h,thickness){
  const geo=new T.BoxGeometry(w,h,thickness,Math.max(3,Math.ceil(w*36)),1,1)
  const p=geo.attributes.position,n=geo.attributes.normal
  for(let i=0;i<p.count;i++){
    const a=theta(s+p.getX(i)),r=radius-d-p.getZ(i),sin=Math.sin(a),cos=Math.cos(a)
    p.setXYZ(i,r*sin,y+p.getY(i),-r*cos)
    n.setXYZ(i,n.getX(i)*cos-n.getZ(i)*sin,n.getY(i),n.getX(i)*sin+n.getZ(i)*cos)
  }
  mesh(g,geo,m)
}

// Sweep the same rounded contour at each depth. Long edges have enough
// subdivisions to keep the reflected highlight continuous around the bend.
function surround(g,m,rows){
  const verts=[],uv=[],indices=[]
  let stride
  rows.forEach(([w,h,r,d],row)=>{
    const start=verts.length/3
    function put(x,y){
      const a=theta(x)
      verts.push((radius-d)*Math.sin(a),1.803+y,-(radius-d)*Math.cos(a))
      uv.push(x/w+.5,y/h+.5)
    }
    for(let k=0;k<4;k++){
      const sx=k===0||k===3?1:-1,sy=k<2?1:-1
      const x=w/2-r,y=h/2-r
      for(let j=0;j<13;j++){
        const a=(k+j/12)*Math.PI/2
        put(sx*x+r*Math.cos(a),sy*y+r*Math.sin(a))
      }
      if(k%2===0)for(let j=1;j<84;j++)put(sx*x*(1-j/42),sy*h/2)
    }
    stride=verts.length/3-start
    if(row)for(let i=0;i<stride;i++){
      const a=start+i,b=start+(i+1)%stride
      indices.push(a-stride,b-stride,a,b-stride,b,a)
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  mesh(g,geo,m)
}
function glazing(g,earth,clock){
  surround(g,dark,[[span+.006,1.68,.01,-.035],[2.816,1.424,.325,.007],
    [2.756,1.364,.295,.006],[2.711,1.319,.272,-.02],[2.711,1.319,.272,-.327]])
  surround(g,pearl,[[2.823,1.431,.33,.009],[2.811,1.419,.324,.016],[2.786,1.394,.312,.016],[2.776,1.384,.307,.008]])
  const alloy=satin(0x7689a1,.31,.78,.21)
  const before=alloy.onBeforeCompile
  alloy.onBeforeCompile=s=>{
    before(s)
    s.vertexShader='varying vec3 localP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;')
    s.fragmentShader='varying vec3 localP;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float r=length(localP.xz);
      float t=fract((r-1.922)/.101);
      float sheen=exp(-pow(abs(t-.52)*6.,2.));
      outgoingLight+=vec3(.38,.62,1.)*(.057+.33*sheen+.101*smoothstep(2.0,2.22,r));
      #include <opaque_fragment>`)
  }
  // Preserve local radius for the jamb light, even when the rest is batched.
  for(let i=0;i<3;i++){
    const z=-.022-.101*i
    surround(g,alloy,[[2.73,1.34,.28,z],[2.643,1.253,.236,z],
      [2.621,1.231,.225,z-.008],[2.61,1.22,.22,z-.022],
      [2.61,1.22,.22,z-.064],[2.627,1.237,.229,z-.081],[2.662,1.272,.246,z-.085]])
    g.children.at(-1).userData.keepLocal=true
    surround(g,black,[[2.664,1.274,.247,z-.083],[2.658,1.268,.244,z-.105]])
  }
  const face=new T.PlaneGeometry(2.756,1.37,108,1)
  const pos=face.attributes.position
  for(let i=0;i<pos.count;i++){
    const a=theta(pos.getX(i))
    pos.setXYZ(i,2.228*Math.sin(a),1.803+pos.getY(i),-2.228*Math.cos(a))
  }
  face.computeVertexNormals()
  const vista=new T.ShaderMaterial({
    uniforms:{sky:{value:earth},clock},
    vertexShader:`varying vec3 P;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:orbitalSky
  })
  mesh(g,face,vista).name='panorama'
  const pane=new T.MeshStandardMaterial({transparent:true,opacity:.055,depthWrite:false,
    color:0x6090b5,roughness:.24,metalness:.36})
  mesh(g,face,pane).scale.set(.992,1,.992)
}

export function lookout(entry,earth,clock,led){
  const g=group(entry,3.737-radius,0,radius)
  g.name='observation-bay'
  glazing(g,earth,clock)
  band(g,night,0,.5,0,span,1,.1)
  band(g,dark,0,2.795,0,span,.422,.142)
  band(g,steel,0,2.813,.128,span,.187,.145)
  band(g,black,0,2.79,.201,span,.108,.02)
  for(let j=-1;j<=1;j++)band(g,dark,0,2.79+j*.031,.216,span,.013,.021)
  for(const s of [-1.458,-.766,.766,1.458])band(g,steel,s,2.79,.226,.048,.165,.03)
  band(g,black,0,2.661,.082,span,.131,.054)
  band(g,pearl,0,2.706,.119,span,.027,.033)
  band(g,ice,0,2.652,.116,2.214,.015,.02)
  band(g,black,0,.107,.083,span,.213,.089)
  band(g,steel,0,.195,.135,span,.025,.041)
  band(g,black,0,.606,.076,span,.802,.123)
  band(g,steel,0,1.017,.108,span,.079,.254)
  band(g,nickel,0,1.061,.11,span,.018,.259)
  band(g,blue,0,1.006,.239,2.699,.011,.01)
  // A single recessed air return between two flush storage hatches.
  band(g,dark,0,.597,.142,1.131,.731,.03)
  band(g,brushed,0,.594,.157,1.041,.534,.021)
  band(g,black,0,.594,.169,.995,.488,.014)
  for(let k=-5;k<=5;k++)band(g,dark,0,.594+k*.04,.181,.954,.016,.027)
  for(const s of [-.324,0,.324])band(g,steel,s,.594,.178,.015,.482,.017)
  for(const sign of [-1,1]){
    const s=sign*1.012
    band(g,dark,s,.597,.142,.85,.731,.03)
    band(g,brushed,s,.602,.156,.773,.627,.02)
    band(g,black,s,.708,.172,.438,.109,.016)
    band(g,pearl,s,.731,.189,.402,.026,.027)
    const panel=mount(g,s,.431,.17)
    led(panel,.043,.012,.038,0,.004)
    box(panel,ice,.041,.012,.009,-.04,0,.004)
    for(const dir of [-1,1]){
      const fix=mount(g,s+dir*.349,.6,.168)
      for(const y of [-.261,.261])bolt(fix,0,y,0)
    }
    const pillar=mount(g,1.441*sign,0,.029)
    box(pillar,steel,.086,2.489,.112,0,1.387,0,.016)
    box(pillar,black,.047,1.358,.031,0,1.82,.06)
    for(const y of [1.28,1.83,2.354]){
      box(pillar,pearl,.112,.082,.098,0,y,.067,.013)
      bolt(pillar,0,y,.118)
    }
    band(g,frost,sign*1.449,1.56,.11,.018,.297,.009)
    band(g,ice,sign*1.143,.141,.139,.246,.013,.011)
  }
  return (s,d)=>mount(g,s,1.071,d)
}
