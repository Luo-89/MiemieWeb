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
