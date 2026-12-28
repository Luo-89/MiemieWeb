import * as T from './vendor/three.module.min.js'
import {texture} from './hardware.js'

// AMap municipal centres in GCJ-02. The offset against the global DEM is
// smaller than one sample at this scale. UVs use top-left canvas coordinates.
export const places=[
  ['北京','BEIJING',116.4074,39.9042,'等你一起去看故宫屋檐上的第一场雪。'],
  ['遵义','ZUNYI',107.0319,27.7219,'想牵着你的手，沿着湘江慢慢走过遵义的老街。'],
  ['深圳','SHENZHEN',114.0579,22.5435,'等海风吹起来，我们一起去海边放风筝。']
]
const W=2048,H=1152
function project(lon,lat){
  const scale=64*256
  const x=scale*(lon/360+.5)
  const y=scale*(.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI))
  return [(x-47*256-195)/W,(y-23*256-187)/H]
}
export const cityUV=places.map(([, ,lon,lat])=>project(lon,lat))
// Schematic interchanges for the background layer. Only the three
// destinations above are labelled, selectable travel memories.
const hubs=cityUV.map(([u,v])=>[u*W,v*H])
const junctions=[
  [116.99,36.67],[117.20,39.09],[121.47,31.23],[118.79,32.06],
  [114.30,30.59],[113.62,34.75],[112.94,28.23],[106.55,29.56],
  [104.07,30.67],[108.94,34.34],[106.63,26.65],[113.26,23.13],
  [108.32,22.82],[102.83,24.88],[103.83,36.06],[112.55,37.87],
  [120.15,30.28],[115.85,28.68],[119.30,26.08],[114.51,38.04],
  [117.23,31.82],[120.38,36.07],[118.09,24.48],[123.43,41.8],
  [111.67,40.82],[110.29,25.27],[112.24,30.33],[119.59,39.94]
].map(([lon,lat])=>project(lon,lat).map((n,i)=>n*(i?H:W)))
const network=[
 [0,1,27,23],[1,0,21],[21,3,2,16,18,22,-3],[3,20,4,6,11,-3],
 [0,5,4,17,16],[-1,19,5,9,14],[-1,15,9,7,-2,10,12,11],
 [24,15,19,0,3],[14,8,7,26,4],[13,10,25,6,17,18],[13,12,25,11],
 [8,9,5,20],[7,10,6],[17,11],[26,6],[-1,1],[8,-2]
]
const routes=hubs.map((p,i)=>[p,hubs[(i+1)%3],.21])
const junction=i=>i<0?hubs[-i-1]:junctions[i]
for(const line of network)for(let j=1;j<line.length;j++){
  const i=routes.length
  routes.push([junction(line[j-1]),junction(line[j]),.035+.061*Math.sin(i*2.47)])
}
function control([[x,y],[a,b],bend]){
  return [(x+a)*.5-(b-y)*bend,(y+b)*.5+(a-x)*bend]
}
function route(ctx,i){
  const edge=routes[i]
  ctx.beginPath();ctx.moveTo(...edge[0])
  ctx.quadraticCurveTo(...control(edge),...edge[1])
  ctx.stroke()
}
function transit(ctx){
  ctx.save()
  for(let i=3;i<routes.length;i++){
    ctx.lineWidth=i%4===0?2.7:1.85
    ctx.strokeStyle=i%3===0?'#52a9e691':'#437ebd83'
    route(ctx,i)
  }
  for(const [i,[x,y]] of junctions.entries()){
    const r=i%3===0?5:3.4
    ctx.fillStyle='#79b7d9'
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
    ctx.strokeStyle='#509edf7d';ctx.lineWidth=1.8
    ctx.beginPath();ctx.arc(x,y,r+5,0,Math.PI*2);ctx.stroke()
  }
  ctx.restore()
}

// One mesh for every light trail. Distance along the curve is independent
// of screen resolution. No canvas uploads or detached particles per frame.
export function traffic(face){
  const pos=[],flow=[],idx=[]
  for(const [i,edge] of routes.entries()){
    const [[x,y],[a,b]]=edge,[cx,cy]=control(edge)
    const main=i<3,n=main?64:18
    const width=main?27:9
    const start=pos.length/3
    const speed=main?[.235,.317,.192][i]:.104+.19*((i*17)%29)/29
    for(let j=0;j<=n;j++){
      const t=j/n,u=1-t
      const px=x*u*u+2*cx*t*u+a*t*t,py=y*u*u+2*cy*t*u+b*t*t
      const dx=(cx-x)*u+(a-cx)*t,dy=(cy-y)*u+(b-cy)*t
      const w=width/Math.hypot(dx,dy)
      for(const side of [-1,1]){
        pos.push((px-dy*w*side-W/2)*3.15/W,(H/2-py-dx*w*side)*3.15/W,.002)
        flow.push(t,side,speed,main?i+1:-i)
      }
      const k=start+j*2
      if(j<n)idx.push(k,k+1,k+2,k+2,k+1,k+3)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('flow',new T.Float32BufferAttribute(flow,4))
  geo.setIndex(idx)
  const time={value:0},power={value:0}
  const mat=new T.ShaderMaterial({
    uniforms:{time,power},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 flow;
      varying vec4 lane;
      void main(){
        lane=flow;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 lane;
      uniform float time,power;
      void main(){
        bool mainLine=lane.w>0.;
        float cycle=fract(time*lane.z+lane.w*.382);
        float t=lane.x,d=abs(lane.y);
        float front=cycle*1.34-.045;
        float gap=front-t;
        float trail=smoothstep(-.029,.003,gap)*(1.-smoothstep(.005,.30,gap));
        float edge=1.-smoothstep(.0,.032,abs(gap));
        float core=exp(-d*d*46.);
        float haze=exp(-d*d*4.7);
        float fade=smoothstep(0.,.045,min(t,1.-t));
        vec3 c=mainLine?vec3(.37,.89,1.):vec3(.105,.35,.59);
        vec3 glow=c*(core+.32*haze)*trail+vec3(.81,.98,1.)*(core+.53*haze)*edge;
        gl_FragColor=vec4(glow,power*fade*(mainLine?1.:.36));
      }`
  })
  const overlay=new T.Mesh(geo,mat)
  overlay.name='map-transit'
  face.add(overlay)
  return (dt,still)=>{
    time.value+=dt
    power.value=still?0:1
  }
}
// One mask channel per leg. Light the full arc and its endpoints together.
export function routeMask(){
  return texture(W/2,H/2,ctx=>{
    ctx.scale(.5,.5)
    ctx.globalCompositeOperation='lighter'
    const coords=cityUV.map(([u,v])=>[u*W,v*H])
    for(let i=0;i<3;i++){
      ctx.strokeStyle=['#f00','#0f0','#00f'][i]
      ctx.lineWidth=11
      route(ctx,i)
      const [cx,cy]=coords[i]
      ctx.fillStyle=ctx.strokeStyle
      ctx.font='600 59px "Segoe UI",sans-serif'
      ctx.textAlign=i===1?'right':'left';ctx.textBaseline='middle'
      ctx.fillText(places[i][1],cx+(i===1?-51:51),cy)
      for(const j of [i,(i+1)%3]){
        ctx.beginPath()
        ctx.arc(...coords[j],31,0,2*Math.PI)
        ctx.stroke()
      }
    }
  })
}
// The packed terrain is the byte-exact height field, gzip compressed.
async function relief(packed){
  const response=await fetch(packed?'./relief.pack':'./relief.bin')
  if(!response.ok)throw Error('地形数据载入失败')
  const bytes=packed?await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():await response.arrayBuffer()
  const dem=new Uint8Array(bytes)
  if(dem.length!==W*H)throw Error('地形数据不完整')
  return dem
}

export async function atlas(){
  const dem=await ('DecompressionStream' in window?relief(true).catch(()=>relief(false)):relief(false))
  return texture(W,H,ctx=>{
    const field=ctx.createImageData(W,H)
    // Quantized heights have just 256 shades, plus one for the coastline.
    const shades=new Uint8ClampedArray(257*4)
    for(let i=0;i<=256;i++){
      const h=i===256?2.16:Math.pow(i/128,1.65)
      shades.set([3+h*10,13+h*33,32+h*54,255],4*i)
    }
    const palette=new Uint32Array(shades.buffer),pixels=new Uint32Array(field.data.buffer)
    for(let i=0;i<dem.length;i++){
      const coast=dem[i]&&(dem[i-1]===0||dem[i+1]===0||dem[i-W]===0||dem[i+W]===0)
      pixels[i]=palette[coast?256:dem[i]]
    }
    ctx.putImageData(field,0,0)
    const fade=ctx.createRadialGradient(1040,571,260,1040,571,1170)
    fade.addColorStop(0,'#00051900');fade.addColorStop(1,'#000618b9')
    ctx.fillStyle=fade;ctx.fillRect(0,0,W,H)
    ctx.strokeStyle='#8cc6ef1c';ctx.lineWidth=1.5
    for(let i=15;i<145;i+=5){
      const [x,y]=project(i,Math.min(65,i))
      ctx.beginPath();ctx.moveTo(x*W,0);ctx.lineTo(x*W,H)
      if(i<50){ctx.moveTo(0,y*H);ctx.lineTo(W,y*H)}
      ctx.stroke()
    }
    const coords=cityUV.map(([u,v])=>[W*u,H*v])
    transit(ctx)
    ctx.lineWidth=5;ctx.strokeStyle='#76cbdd';ctx.shadowColor='#168ddd';ctx.shadowBlur=16
    for(let i=0;i<3;i++)route(ctx,i)
    for(const [i,[x,y]] of coords.entries()){
      ctx.shadowBlur=0
      const halo=ctx.createRadialGradient(x,y,9,x,y,74)
      halo.addColorStop(0,'#199fffca');halo.addColorStop(1,'#098fff00')
      ctx.fillStyle=halo;ctx.fillRect(x-74,y-74,148,148)
      ctx.strokeStyle='#70ccf090';ctx.lineWidth=2
      ctx.beginPath();ctx.arc(x,y,32,0,Math.PI*2);ctx.stroke()
      ctx.fillStyle='#0b3052';ctx.strokeStyle='#8ce6ff';ctx.lineWidth=4
      ctx.beginPath();ctx.arc(x,y,20,0,Math.PI*2);ctx.fill();ctx.stroke()
      ctx.fillStyle='#e4faff';ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill()
      ctx.textAlign=i===1?'right':'left';ctx.textBaseline='middle'
      ctx.font='600 59px "Segoe UI",sans-serif'
      ctx.shadowColor='#00091b';ctx.shadowBlur=12
      ctx.fillText(places[i][1],x+(i===1?-51:51),y)
    }
  })
}
