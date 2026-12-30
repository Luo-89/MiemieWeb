import * as T from './vendor/three.module.min.js'

// Same neutral rig and local time as the GLB tracks. Rotations below use
// degrees, shoulder targets use mm in the body's rest coordinate system.
const rad=Math.PI/180
const smooth=T.MathUtils.smoothstep
const directions=[new T.Vector3(-.12,-1,.36).normalize(),new T.Vector3(.12,-1,.36).normalize()]
const target=new T.Vector3(),rotation=new T.Quaternion()
const clips={Angry:3.9,Hurt:4.4,Shy:4.2,Surprise:3.1,Comfort:4.8,Hug:4.7}
export const moods=Object.entries(clips).map(([name,duration])=>({name,duration,tracks:[],pose}))

function pose(b,name,t,duration){
  const pulse=(at,w)=>1-smooth(Math.abs(t-at),0,w)
  const hold=(a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
  const live=hold(0,.28,duration-.36,duration)
  const breath=live*Math.sin(t*3.7)
  let nod=breath,turn=0,tilt=0,sway=0,lean=0,forward=0,squash=.012*breath
  let blink=0,wide=1,height=1,tail=5*breath,ears=0,asym=0,back=0,curl=0
  // Point each hoof from a shoulder embedded in the fleece. Slerp avoids
  // twisting the wrist through the body when moving toward the chest.
  function paw(s,w,x,y,z,dx,dy,dz){
    const left=s<0,arm=left?b.Paw_L:b.Paw_R
    arm.position.lerp(target.set(s*x,y-129,z).multiplyScalar(.001),w)
    // Follow the curvature of the chest instead of cutting through it.
    arm.position.z+=.026*w*(1-w)
    rotation.setFromUnitVectors(directions[left?0:1],target.set(s*dx,dy,dz).normalize())
    arm.quaternion.slerp(rotation,w)
  }
  switch(name){
  case 'Angry':{
    const q=hold(.13,.64,2.57,3.56)
    const lift=pulse(.85,.26)+.78*pulse(1.42,.225)
    const stomp=pulse(1.12,.16)+.8*pulse(1.66,.155)
    const huff=pulse(2.22,.4),release=pulse(3.05,.39)
    squash+=.04*q-.075*stomp-.029*release
    nod+=2*q+5*stomp-6*huff
    turn=-14*hold(1.6,2.19,2.56,3.3)
    sway=6*lift;lean=-4*lift+2*stomp
    b.Foot_L.position.y+=.021*lift
    b.Foot_L.rotateX(-.19*lift)
    ears=-13*q-12*stomp+6*pulse(1.31,.16)+5*pulse(1.86,.16)
    back=25*q;asym=5*huff;curl=-10*stomp
    blink=Math.max(pulse(.27,.13),pulse(3.02,.22))
    height-=.37*q;wide+=.08*q
    for(const s of [-1,1])paw(s,hold(.22+s*.07,.78+s*.07,2.72,3.54),36,122+s*8,111,-1,-s*.19,.33)
    tail+=16*q*Math.sin(t*12)
    break
  }
  case 'Hurt':{
    const q=hold(.13,.94,3.23,4.19)
    const sniff=pulse(1.47,.17)+.65*pulse(1.8,.16)+.5*pulse(2.91,.22)
    const glance=hold(1.31,2.14,2.81,3.74)
    nod+=8*q-16*glance-4*sniff;tilt=-7*q
    turn=9*q-11*glance;forward=4*glance
    squash+=-.051*q+.021*sniff
    ears=-39*q+5*sniff;asym=-5*q;back=-10*q
    wide+=.19*q;height+=.22*q
    blink=Math.max(pulse(.28,.13),pulse(3.54,.18))
    for(const s of [-1,1])paw(s,q,43,118+s*2,107,-.77,.43+.09*sniff,.45)
    break
  }
  case 'Shy':{
    const q=hold(.17,.93,3.03,4.03)
    const peek=hold(1.72,2.25,2.6,3.1)
    const rub=q*Math.sin(10*t)
    tilt=10*q-5*peek;turn=-23*q+19*peek
    nod+=12*q-11*peek;lean=3*q
    squash-=.048*q;tail+=18*q*Math.sin(8*t)
    ears=-22*q+8*peek;asym=6*rub;back=10*q
    blink=hold(.47,.78,1.7,1.99)+hold(2.64,2.93,3.26,3.58)
    for(const s of [-1,1])paw(s,hold(.25+s*.06,1+s*.06,3,3.86),45,128+s*4*rub,109,-.72,.66+.24*s*rub,.46)
    break
  }
  case 'Surprise':{
    const q=hold(.23,.47,1.6,2.55)
    const start=pulse(.54,.26),settle=pulse(.86,.22)
    squash+=-.05*pulse(.2,.18)+.07*start-.03*settle
    nod+=-11*q-6*start+5*settle;forward=-7*q
    turn=13*pulse(1.46,.55)-8*pulse(2.03,.44)
    tilt=6*pulse(2.14,.48)
    blink=Math.max(pulse(.19,.105),pulse(1.88,.12),pulse(2.13,.105))
    wide+=.25*q;height+=.25*q
    ears=24*q+17*pulse(.62,.23)-8*pulse(.93,.24);asym=5*settle;curl=14*start-8*settle
    for(const s of [-1,1])paw(s,hold(.25,.59+s*.04,1.61,2.43),60,127,106,-.28,.95,.69)
    break
  }
  case 'Comfort':{
    const q=hold(.09,1.08,3.54,4.62)
    const pat=pulse(1.58,.43)+pulse(2.46,.43)+.7*pulse(3.27,.4)
    const nodding=pulse(1.71,.48)+pulse(2.58,.48)+.72*pulse(3.39,.41)
    tilt=-10*q;turn=6*q;nod+=-3*q+7*nodding
    forward=9*q;lean=2*q;squash-=.028*nodding
    blink=hold(1.26,1.54,1.92,2.22)+hold(2.98,3.29,3.59,3.95)
    height-=.09*q
    ears=-14*q-7*nodding;asym=5*q;back=-6*q
    paw(-1,hold(.32,1.09,3.6,4.39),60,149-15*pat,103,-.24,.86-1.25*pat,1)
    paw(1,q,59,116,99,-.72,.39,.5)
    tail+=7*q*Math.sin(4*t)
    break
  }
  case 'Hug':{
    const q=hold(.16,.88,3.54,4.5)
    const squeeze=hold(1.91,2.58,3.3,4.19)
    const rock=squeeze*Math.sin(5*t)
    nod+=-7*q+13*squeeze;tilt=7*q+3*rock
    forward=7*q+4*squeeze;squash+=.032*q-.082*squeeze
    sway=4*rock;lean=-3*rock
    blink=hold(2.08,2.42,3.44,3.82)
    wide+=.08*q;ears=13*q-36*squeeze;asym=4*rock
    tail+=21*q*Math.sin(7*t)
    for(const s of [-1,1]){
      const h=hold(1.91+s*.055,2.58+s*.055,3.34,4.23)
      paw(s,q,103-64*h,136+s*6*h,74+36*h+26*h*(1-h),.91-1.91*h,.62+.15*Math.sin(t*6)-.67*h,.7-.3*h)
    }
    break
  }
  }
  const body=b.Body
  body.scale.set(1-.32*squash,1+squash,1-.24*squash)
  body.position.x+=sway*.001;body.position.y+=.11*squash;body.position.z+=forward*.001
  body.rotation.z=lean*rad
  b.Head.rotation.set(nod*rad,turn*rad,tilt*rad)
  b.Curl.rotation.set((curl+.24*nod)*rad,0,-.33*tilt*rad)
  b.TailBase.rotation.z=.78*tail*rad;b.TailTip.rotation.z=.49*tail*rad
  for(const s of [-1,1]){
    const eye=s<0?b.Blink_L:b.Blink_R,ear=s<0?b.Ear_L:b.Ear_R
    eye.scale.set(wide,height*(1-.958*blink),1-.45*blink)
    const ripple=live*(1.4*Math.sin(t*3.7-s*.28)+.75*Math.sin(t*6.4-s*.5))
    ear.rotation.set(-ears*.24*rad,s*back*rad,(s*(ears+ripple)+asym)*rad)
  }
}

// Canvas coordinates follow the model's rest face, in millimetres, +Y up.
export function paintMood(ink,name,t,amount,shut){
  const angry=name==='Angry',hurt=name==='Hurt',shy=name==='Shy',wow=name==='Surprise'
  const oval=(x,y,w,h,c)=>{
    ink.beginPath();ink.ellipse(x,y,w,h,0,0,Math.PI*2);ink.fillStyle=c;ink.fill()
  }
  const arc=(x,y,w,h)=>{
    ink.beginPath();ink.moveTo(x-w,y);ink.quadraticCurveTo(x,y+h,x+w,y);ink.stroke()
  }
  ink.save()
  for(const d of [-1,1]){
    ink.save();ink.translate(26.4*d,185.9)
    ink.save();ink.translate(d*7,-12);ink.scale(1,.59)
    const blush=ink.createRadialGradient(0,0,0,0,0,17)
    const a=amount*(shy?.88:angry?.73:hurt?.44:wow?.25:.52)
    blush.addColorStop(0,'rgba(255,124,115,'+a+')')
    blush.addColorStop(1,'rgba(255,124,115,0)')
    ink.fillStyle=blush;ink.fillRect(-17,-17,34,34);ink.restore()
    if(shy){
      ink.save();ink.globalAlpha=amount*.78;ink.lineWidth=1.35;ink.strokeStyle='#ffb9a5'
      for(const x of [-4,0,4]){
        ink.beginPath();ink.moveTo(7*d+x-1,-14);ink.lineTo(7*d+x+1,-10);ink.stroke()
      }
      ink.restore()
    }
    if(shut)arc(0,0,7.5,angry||hurt?-6:8)
    if(angry||hurt||wow||name==='Comfort'&&!shut){
      ink.save();ink.globalAlpha=amount;ink.translate(0,angry?9:hurt?14:wow?15:12)
      ink.rotate(d*(angry?.53:hurt?-.51:wow?.09:-.26))
      ink.lineWidth=angry?3.2:2.25
      arc(0,0,angry?9:6.8,wow?5:angry?-1.5:2.3)
      ink.restore()
    }
    if(hurt&&!shut){
      const y=-6.4+.46*Math.sin(6*t+d)
      ink.save();ink.globalAlpha=amount
      oval(0,y,6.1,2.05,'#88d8ff')
      oval(2*d,y+.46,2.2,.85,'#fbffff')
      oval(5.8*d,y-.53,1.85,1.7,'#b5eaff')
      ink.restore()
    }
    ink.restore()
  }
  ink.translate(0,165.3)
  ink.lineWidth=2.45
  if(angry){
    arc(0,-2,6.8,6.6)
    for(const s of [-1,1])arc(10*s,-1,1.7,-1.5)
  }else if(hurt){
    ink.translate(0,.54*Math.sin(23*t))
    ink.beginPath();ink.moveTo(-6,-2);ink.quadraticCurveTo(-3,1,0,-.4)
    ink.quadraticCurveTo(3,1,6,-2);ink.stroke()
    oval(0,-3.3,3.3,.9,'#e59088')
  }else if(wow){
    oval(0,-.6,5.6,6.6,'#381b24');oval(0,-4.4,3.3,1.5,'#f3978a')
  }else if(name==='Hug'&&!shut){
    ink.beginPath();ink.moveTo(-8,2);ink.quadraticCurveTo(0,0,8,2)
    ink.bezierCurveTo(6,-10,-6,-10,-8,2);ink.fillStyle='#43202a';ink.fill();ink.clip()
    oval(0,-7,6.2,4.4,'#ffa18e')
  }else arc(0,0,shy?5.1:7.6,shy?-4.6:-7)
  ink.restore()
}
