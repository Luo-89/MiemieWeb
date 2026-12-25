import {texture} from './hardware.js'

const teal='#6aeaff', warm='#ffca8d'
const atlas=(g,img,i,x,y,w,h)=>{
  const sw=img.width/2, sh=img.height/2
  const a=Math.min(sw,sh*w/h)-4, b=a*h/w
  g.drawImage(img,sw*(i%2+.5)-a/2,sh*(Math.floor(i/2)+.5)-b/2,a,b,x,y,w,h)
}
function text(g,label,x,y,font,color='#edfbff') {
  g.font=font+' "Microsoft YaHei", sans-serif'
  g.fillStyle=color
  g.fillText(label,x,y)
}
function dot(g,x,y,r,color) {
  g.fillStyle=color
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
}
export const photos=['第一次牵手','陪你的第一只小羊','给你的小鞋子','等你回家的房间']
export const metrics=[
  {title:'身长',unit:'cm',values:[50,54,57,61,63,65,67,68,70,71,73,74,75],min:40,max:80},
  {title:'体重',unit:'kg',values:[3.3,4.1,5.5,6.1,6.7,7,7.5,7.9,8.2,8.4,8.8,9.1,9.4],min:2,max:10}
]
export function displays(img,video) {
  const blank=()=>texture(1024,576,()=>{})
  const album=blank(), chart=blank(), film=blank()
  function picture(i,albumTarget=album) {
    const g=albumTarget.image.getContext('2d')
    g.fillStyle='#041226';g.fillRect(0,0,1024,576)
    atlas(g,img,i,0,0,832,576)
    for(let n=0;n<4;n++){
      atlas(g,img,n,851,17+n*139,155,123)
      g.strokeStyle=i===n?teal:'#305272'
      g.lineWidth=i===n?6:2
      g.strokeRect(851,17+n*139,155,123)
    }
    const grad=g.createLinearGradient(0,420,0,576)
    grad.addColorStop(0,'transparent');grad.addColorStop(1,'#021526df')
    g.fillStyle=grad;g.fillRect(0,420,832,156)
    text(g,'0'+(i+1)+'   /   04',38,533,'bold 30px')
    text(g,'示例影像',693,533,'23px')
    albumTarget.needsUpdate=true
  }
  function graph(i,chartTarget=chart) {
    const g=chartTarget.image.getContext('2d'), metric=metrics[i]
    const bg=g.createLinearGradient(0,0,1024,576)
    bg.addColorStop(0,'#08263c');bg.addColorStop(1,'#031121')
    g.fillStyle=bg;g.fillRect(0,0,1024,576)
    text(g,metric.title+'  /  '+metric.unit,54,75,'bold 36px')
    text(g,'示例数据',846,69,'26px','#a0c8dd')
    const x=k=>96+k*72, y=v=>470-321*(v-metric.min)/(metric.max-metric.min)
    for(let n=0;n<=4;n++){
      const v=metric.min+(metric.max-metric.min)*n/4
      g.fillStyle='#28516c';g.fillRect(95,y(v),865,2)
      text(g,''+Math.round(v*10)/10,13,y(v)+8,'22px','#a4cde0')
    }
    for(let k=0;k<=12;k+=2){
      g.fillStyle='#173b57';g.fillRect(x(k),148,1,322)
      text(g,k+'月',x(k)-21,522,'25px','#b4e3f2')
    }
    const c=i?warm:teal
    g.beginPath()
    metric.values.forEach((v,k)=>g.lineTo(x(k),y(v)))
    g.lineWidth=4;g.strokeStyle=c;g.stroke()
    g.lineTo(x(12),470);g.lineTo(x(0),470);g.closePath()
    const grad=g.createLinearGradient(0,168,0,480)
    grad.addColorStop(0,c+'68');grad.addColorStop(1,c+'00')
    g.fillStyle=grad;g.fill()
    metric.values.forEach((v,k)=>{
      dot(g,x(k),y(v),k===12?9:5,c)
      dot(g,x(k),y(v),k===12?5:2.5,'#091b2a')
    })
    text(g,metric.values[12]+' '+metric.unit,815,y(metric.values[12])-32,'bold 35px',c)
    chartTarget.needsUpdate=true
  }
  function frame(poster=false) {
    const g=film.image.getContext('2d')
    if(!poster&&video.readyState>=2) {
      const ratio=Math.min(1024/video.videoWidth,576/video.videoHeight)
      const w=video.videoWidth*ratio,h=video.videoHeight*ratio
      g.fillStyle='#000';g.fillRect(0,0,1024,576)
      g.drawImage(video,(1024-w)/2,(576-h)/2,w,h)
    } else {
      atlas(g,img,3,0,0,1024,576)
      g.fillStyle='#01122655';g.fillRect(0,0,1024,576)
      dot(g,512,288,94,'#0017328c')
      g.lineWidth=6;g.strokeStyle='white';g.stroke()
      g.beginPath();g.moveTo(489,239);g.lineTo(489,337);g.lineTo(566,288);g.closePath()
      g.fillStyle='white';g.fill()
      text(g,'成长短片   /   示例',42,527,'30px')
    }
    film.needsUpdate=true
  }
  picture(0);graph(0);frame(true)
  const previews=(items,paint)=>items.map((_,i)=>{
    const map=texture(512,288,g=>g.scale(.5,.5))
    paint(i,map)
    return map
  })
  return {album,chart,film,picture,graph,frame,photos:previews(photos,picture),metrics:previews(metrics,graph)}
}
