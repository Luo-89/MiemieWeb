import * as T from './vendor/three.module.min.js'
import {box,group,mesh,paint,TAU,batch} from './hardware.js'

// The camera starts outside the hatch. It is drawn through the same lens in
// a separate focus plane so its blurred edges cannot bleed into room depth.
export function airlock(){
  const scene=new T.Scene()
  const g=group(scene,0,1.412,3.121)
  g.name='entry-lock'
  g.scale.set(1.043,1.135,1)
  const material=(color,roughness,metalness)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const black=material(0x070b15,.5,.21), rubber=material(0x161f30,.64,.18)
  const alloy=material(0x485260,.37,.65), facing=material(0x202a38,.37,.64)
  const edge=material(0x6c7c8b,.27,.73),light=paint(0xffe8d5)
  facing.emissive.setHex(0x1e2635)
  alloy.emissive.setHex(0x2d3749)
  rubber.emissive.setHex(0x101723)
  edge.emissive.setHex(0x415373)
  const lathe=(m,points,start=0,arc=TAU)=>{
    const profile=points.slice().reverse().map(([r,z])=>new T.Vector2(r,z))
    const obj=mesh(g,new T.LatheGeometry(profile,Math.ceil(192*arc/TAU),start,arc),m)
    obj.rotation.x=Math.PI/2
  }
  lathe(black,[[1.443,-.137],[1.417,-.13],[1.453,-.049],[1.543,.014],[1.704,.041],[3.75,.041]])
  lathe(alloy,[[1.407,-.121],[1.373,-.11],[1.372,-.096],[1.39,-.084],[1.416,-.07]])
  lathe(edge,[[1.374,-.103],[1.374,-.098],[1.384,-.084]])
  lathe(rubber,[[1.465,.011],[1.474,.043],[1.512,.089],[1.589,.12],[1.8,.13]])
  lathe(facing,[[1.507,.084],[1.512,.096],[1.524,.111],[1.534,.114]])
  lathe(rubber,[[1.373,-.091],[1.379,-.077],[1.389,-.068],[1.39,-.062]])
  lathe(black,[[1.421,-.02],[1.425,.04],[1.443,.056],[1.508,.062]])
  lathe(alloy,[[1.429,.041],[1.433,.053],[1.441,.06]])
  for(let i=0;i<32;i++){
    const center=(i+.5)*TAU/32
    lathe(i%3?facing:alloy,[[1.388,-.074],[1.392,-.047],[1.4,-.034],[1.416,.003],[1.42,.01],[1.438,.013]],center-.095,.19)
  }
  // Lock pockets and guide lamps are spaced along the curved inner return.
  for(const s of [-1,1]){
    for(const [a,lit] of [[-.481,false],[-.372,true],[-.244,false],[.045,true],[.34,true],[.587,false]]){
      const f=group(g)
      f.rotation.z=s>0?a:Math.PI-a
      const rail=group(f,a===.045?1.38:1.396,0,a===.045?-.061:-.022)
      rail.rotation.y=-.81
      box(rail,black,.037,.141,.033,0,0,0,.009)
      if(lit){
        box(rail,alloy,.026,.121,.037,0,0,.004,.009)
        box(rail,light,.016,.094,.012,0,0,.028,.006)
      }else{
        box(rail,rubber,.021,.084,.027,0,0,.005,.007)
        box(rail,black,.023,.068,.021,0,0,.01)
      }
    }
  }
  batch(g)
  scene.add(new T.HemisphereLight(0xe3eeff,0xa6bce8,.564))
  for(const [x,y,z,col,i] of [[-1.14,2.51,2.64,0x86baff,1.18],[1.08,.58,2.86,0xa0caff,1.9],[-1.23,.688,3.61,0xfbddce,.74],[1.21,2.31,3.52,0xffeddf,.92]]){
    const p=new T.PointLight(col,i,1.62)
    p.position.set(x,y,z)
    scene.add(p)
  }
  return scene
}
