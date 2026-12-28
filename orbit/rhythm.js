// Each device owns a stream. A frame redraw or an unrelated click cannot
// change a movement already in progress. Tests can supply a fixed seed.
export function range(seed=Math.floor(Math.random()*4294967296)){
  let state=seed>>>0
  return (lo=0,hi=1)=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0
    return lo+(hi-lo)*state/4294967296
  }
}

// Prefer a requested item only if it hasn't already been drawn. Consume
// all slots before refilling, including across interrupted presentations.
export function shuffleBag(count,pick=range(),last=-1){
  const remaining=[]
  return (preferred=-1)=>{
    if(!remaining.length){
      for(let i=0;i<count;i++){
        const j=Math.floor(pick(0,i+1))
        remaining.push(i)
        ;[remaining[i],remaining[j]]=[remaining[j],remaining[i]]
      }
      if(count>1&&remaining[0]===last){
        const j=Math.floor(pick(1,count))
        ;[remaining[0],remaining[j]]=[remaining[j],remaining[0]]
      }
    }
    const index=preferred===last?-1:remaining.indexOf(preferred)
    last=remaining.splice(Math.max(0,index),1)[0]
    return last
  }
}

// Reserve a short quiet interval after a motor starts. Never stall a
// running motion or delay direct input while another device is moving.
export function starts(){
  let quiet=0
  return {
    tick(dt){quiet=Math.max(0,quiet-dt)},
    claim(seconds,manual=false){
      if(quiet>0&&!manual)return false
      quiet=Math.max(quiet,seconds)
      return true
    }
  }
}

// Address an event by scene time. Re-drawing a frame, pausing or seeking
// does not consume random numbers or disturb another device's schedule.
function sample(seed,i){
  let x=Math.imul(seed+i,0x45d9f3b)
  x=Math.imul(x^(x>>>16),0x45d9f3b)
  return ((x^(x>>>16))>>>0)/4294967296
}
const smooth=x=>x*x*x*(10+x*(6*x-15))

// Ease between irregular set points. Opposite bearings give a mechanism
// an occasional change of direction with a brief rest at either end.
export function wander(seconds,alternate=false){
  const seed=Math.floor(Math.random()*2147483647),phase=sample(seed,0)*9
  const value=i=>{
    const u=sample(seed,3*i+1)
    return alternate?(i%2?1:-1)*(.46+.54*u):2*u-1
  }
  return time=>{
    const t=time/seconds+phase,i=Math.floor(t)
    const wait=.27*sample(seed,i*3+2)
    const span=.92-wait-.18*sample(seed,i*3+3)
    const mix=smooth(Math.max(0,Math.min(1,(t-i-wait)/span)))
    const a=value(i)
    return a+(value(i+1)-a)*mix
  }
}

// One irregular packet train per controller. Neighbouring LEDs see the
// same transfer slightly later. Long pauses are intentional between jobs.
export function bursts(period){
  const seed=Math.floor(Math.random()*2147483647),phase=sample(seed,0)*7
  return time=>{
    const t=time/period+phase,i=Math.floor(t),key=6*i
    const age=(t-i-.04-.31*sample(seed,key+1))*period
    if(age<0||sample(seed,key+2)<.14)return 0
    const count=1+Math.floor(3*sample(seed,key+3))
    const span=.25+.12*sample(seed,key+4)
    const k=Math.floor(age/span)
    if(k>=count)return 0
    const u=(age/span-k)/(.65+.27*sample(seed,key+5))
    if(u>=1)return 0
    const crest=4*u*(1-u)
    return crest*crest*(.6+.4*sample(seed,key+6+k))
  }
}
