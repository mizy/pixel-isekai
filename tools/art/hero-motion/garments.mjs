// Pixel polygons in local bone coordinates. Keep the original bind points.
export function garment(c,id,x,y,style){
  const red=style==='ember'
  const colors=red?['#29152c','#501934','#922542','#ca3841','#fc7650','#ffd180','#fff1ab','#692344','#ffbb47']:
    ['#12172f','#18294b','#274376','#4778a1','#a3cadb','#e7eff5','#ffffff','#356385','#6affef']
  if(!['coat','upper','arm','torso','scarf','boot','shoe'].includes(id))return
  c.clearRect(0,0,c.canvas.width,c.canvas.height)
  function poly(i,...pts){
    const rows=pts.filter((_,i)=>i%2)
    c.fillStyle=colors[i]
    for(let v=Math.min(...rows);v<Math.max(...rows);v++){
      const crossings=[]
      for(let j=0;j<pts.length;j+=2){
        const k=(j+2)%pts.length,a=pts[j+1],b=pts[k+1]
        if((v>=a)!==(v>=b))crossings.push(Math.round(pts[j]+(pts[k]-pts[j])*(v+.5-a)/(b-a)))
      }
      crossings.sort((a,b)=>a-b)
      for(let j=0;j<crossings.length;j+=2)c.fillRect(x+crossings[j],y+v,crossings[j+1]-crossings[j],1)
    }
  }
  function rect(i,u,v,w,h){c.fillStyle=colors[i];c.fillRect(x+u,y+v,w,h)}
  if(id==='coat'){
    if(red){
      poly(0,-7,-4,6,-3,8,4,1,8,-8,13,-22,15,-18,10,-29,11,-16,3)
      poly(1,-6,-3,5,-2,6,4,-10,12,-20,14,-14,8,-26,10)
      poly(3,-6,-3,4,0,-5,6,-26,10,-15,4)
      poly(4,-7,-2,-1,-1,-14,5,-25,9)
      poly(2,-4,3,5,2,-7,10,-19,13)
      poly(5,-20,7,-12,3,-17,7,-24,9)
      poly(5,-15,11,-7,8,-10,11,-19,13)
    }else{
      poly(0,-7,-4,7,-3,10,6,5,9,-12,8,-10,1)
      poly(2,-6,-3,6,-2,9,5,4,7,-11,7)
      for(let j=0;j<3;j++){
        const u=-6+j*5
        poly(0,u,-2,u+5,-2,u+5,6,u+2,9,u-2,6)
        poly(4,u,-1,u+4,-1,u+4,5,u+2,7,u-1,5)
        poly(3,u+1,0,u+4,0,u+4,5,u+2,6)
        rect(5,u,0,3,1)
      }
    }
  }else if(id==='torso'){
    poly(0,-8,-16,4,-18,9,-11,7,2,-7,3)
    poly(2,-7,-15,3,-16,8,-11,6,1,-6,2)
    poly(4,-6,-14,3,-16,7,-12,6,-8,1,-6,-4,-10)
    poly(3,2,-15,7,-12,6,-8,3,-7)
    poly(5,-5,-14,3,-16,6,-13,3,-14,-3,-12)
    for(let i=0;i<3;i++)rect(3,0,-7+i*2,6,1)
    rect(0,-8,-3,16,4);rect(1,-7,-2,14,2);rect(5,3,-3,4,4);rect(2,4,-2,2,2)
  }else if(id==='scarf'){
    if(red){
      poly(0,6,-3,3,4,-12,1,-24,4,-18,-1,-29,-5,-12,-6)
      poly(3,5,-2,2,3,-13,0,-21,3,-16,-1,-26,-4,-13,-5)
      poly(4,2,-2,-11,-2,-25,-4,-13,-5)
      poly(5,-11,-4,-18,-3,-24,-4)
    }else{
      poly(0,8,-4,7,5,-5,6,-10,2,-6,1,-11,-3,-3,-2,-6,-7)
      poly(5,7,-3,6,4,-5,4,-9,2,-4,2,-9,-2,-2,-1,-4,-5)
      poly(4,4,0,6,4,-5,4,-8,2,-1,2)
    }
  }else if(id==='upper'||id==='arm'){
    poly(0,-5,-2,4,-2,5,10,-4,12)
    rect(2,-3,0,7,10)
    if(red){
      poly(0,-5,-3,3,-4,5,1,4,7,-7,9,-4,5,-9,6)
      poly(3,-4,-2,2,-3,4,1,3,6,-5,8,-2,3,-7,5)
      poly(4,-4,-2,2,-3,3,0,-2,1,-7,5)
      poly(5,-5,6,3,4,3,6,-5,8)
      rect(5,-2,8,6,2)
    }else{
      for(let j=2;j>=0;j--){
        const v=j*3
        poly(0,-9,v, -5,v-5,2,v-5,6,v-1,6,v+2,-2,v+5,-9,v+3)
        poly(4,-8,v,-4,v-4,2,v-4,5,v-1,5,v+1,-2,v+4,-8,v+2)
        poly(3,-8,v,-3,v+1,5,v-1,5,v+1,-2,v+3,-8,v+2)
        poly(5,-7,v,-4,v-4,2,v-4,4,v-2,-3,v-2)
      }
      poly(1,-5,0,-2,-3,1,0,-2,4);poly(8,-4,0,-2,-2,0,0,-2,3)
    }
  }else{
    poly(0,-4,-4,5,-4,4,3,10,6,10,9,-4,9)
    poly(1,-3,-3,4,-3,3,4,9,6,9,8,-3,8)
    poly(3,-3,-3,4,-3,3,4,-1,6,-3,4)
    rect(4,-2,-3,2,7);rect(4,4,6,5,1)
    rect(0,-5,-5,11,4);rect(5,-4,-4,9,2);rect(2,-3,-3,5,1)
    if(!red)poly(4,0,6,4,4,9,6,9,7,0,7)
  }
  if(id==='arm'||id==='shoe'){
    c.globalCompositeOperation='source-atop'
    c.fillStyle='#10132655';c.fillRect(0,0,c.canvas.width,c.canvas.height)
  }
}
