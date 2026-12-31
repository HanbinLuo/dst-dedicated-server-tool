// A deterministic, locally drawn campsite at dusk.
const canvas = document.querySelector('#landscape')
function landscape() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  const ratio = Math.min(window.devicePixelRatio || 1,2)
  canvas.width = w * ratio
  canvas.height = h * ratio
  const ctx = canvas.getContext('2d')
  ctx.scale(ratio,ratio)
  let seed = 73
  function rand(){ seed = seed*16807%2147483647; return seed/2147483647 }
  function poly(color, points) {
    ctx.beginPath()
    for (const [x,y] of points) ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function circle(x,y,r,color) {
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fillStyle=color
    ctx.fill()
  }
  function glow(x,y,r,color) {
    const grad = ctx.createRadialGradient(x,y,1,x,y,r)
    grad.addColorStop(0,color)
    grad.addColorStop(1,'transparent')
    ctx.fillStyle=grad
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  const sky=ctx.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,'#172f43')
  sky.addColorStop(.37,'#547783')
  sky.addColorStop(.65,'#e7a56d')
  sky.addColorStop(1,'#374e50')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,w,h)
  for(let n=0;n<w/6;n++)circle(rand()*w,rand()*h*.45,rand()*.9,'#fff9daaf')
  const moon=w*.756
  glow(moon,53,112,'#ffedb260')
  circle(moon,53,29,'#ffedc2')
  for(let j=0;j<12;j++){
    const x=w*(.46+rand()*.52),y=54+rand()*76
    poly('#ffe3b818',[[x-90,y],[x,y-4],[x+70,y+1],[x-25,y+2]])
  }
  function pine(x,y,size,color) {
    const lean=(rand()-.5)*size*.09
    poly(color,[[x-size*.02,y],[x+lean,y-size],[x+size*.02,y]])
    for(let k=0;k<10;k++){
      const height = size*(.06+k*.074)
      const cx=x+lean*(1-height/size), top=y-size+height
      for(const d of [-1,1]){
        const dx=d*(size*.036+height*.21)*(.67+.55*rand())
        poly(color,[[cx,top-size*.07],[cx+dx*.48,top+size*.025],[cx+dx,top+size*.08],
          [cx+dx*.74,top+size*.07],[cx+dx*.92,top+size*.108],[cx+dx*.46,top+size*.087],
          [cx+dx*.57,top+size*.11],[cx-d*size*.013,top+size*.075]])
      }
    }
  }
  for (const [layer,color] of ['#46606a','#314d55','#233f42','#182f31'].entries()){
    const points=[[0,h]]
    for(let x=0;x<w+10;x+=6){
      const y=h*(.45+layer*.107)+Math.sin(x*.015+layer*2)*18+Math.sin(x*.042+layer)*7+rand()*6
      points.push([x,y])
      if(layer>0) pine(x,y+4,rand()*layer*17+10,color)
    }
    points.push([w,h])
    poly(color,points)
  }
  const tx=w*.805, ty=h*.85
  for(let i=0;i<15;i++){
    const x=w*(.41+rand()*.18)
    pine(x,h*.95,60+rand()*155,'#112625')
  }
  for(let x=w;x>w*.89;x-=11+rand()*16)pine(x,h*.97,80+rand()*165,'#102525')
  poly('#101f1e',[[0,h],[0,h*.8],[w*.5,h*.69],[tx-120,ty-6],[tx+35,ty-5],[w,h*.72],[w,h]])
  ctx.save()
  ctx.translate(tx,ty)
  const scale=Math.min(1,w/850+.25)
  ctx.scale(scale,scale)
  glow(-14,-22,98,'#ff96284f')
  poly('#773d22',[[-85,5],[-34,-76],[28,-58],[72,0],[-6,10]])
  poly('#d48436',[[-34,-76],[28,-58],[72,0],[15,7]])
  poly('#ffbd57',[[-84,5],[-34,-76],[13,8]])
  poly('#482c20',[[-64,6],[-34,-61],[-12,7]])
  poly('#f08d33',[[-34,-60],[-17,-7],[-4,6],[-15,8]])
  poly('#ffdd86',[[-83,5],[-34,-76],[-55,-13]])
  poly('#e9a654',[[26,-58],[45,-6],[70,0]])
  for(const [x,y,u,v] of [[-34,-76,-105,7],[27,-57,90,3],[-38,-82,15,11],[-29,-82,-84,7]]){
    poly('#472f21',[[x-1,y],[x+1,y],[u+1,v],[u-1,v]])
  }
  ctx.translate(-113,12)
  glow(0,-12,63,'#ff8719aa')
  poly('#743a21',[[-20,2],[16,-4],[21,2],[-17,8]])
  poly('#9c4c24',[[-16,-5],[21,2],[17,8],[-20,0]])
  poly('#ef6925',[[-12,-4],[-9,-23],[-4,-16],[1,-40],[12,-11],[8,0],[-7,0]])
  poly('#ffd24a',[[-6,-2],[-2,-25],[2,-12],[6,-18],[5,0]])
  for(let k=0;k<19;k++)circle(rand()*21-8,-rand()*45-15,rand()*1.45,'#ffce6a')
  ctx.restore()
  pine(w*.975,h+16,h*1.14,'#0b191a')
  for(let i=0;i<w/2;i++){
    const x=rand()*w, y=h-rand()*15
    poly('#0a1918',[[x-2,y+6],[x+rand()*10-5,y-rand()*9],[x+2,y+6]])
  }
  for(let i=0;i<w*h/7;i++){
    ctx.fillStyle=rand()>.5?'#fff1cd10':'#08131516'
    ctx.fillRect(rand()*w,rand()*h,1,1)
  }
}
new ResizeObserver(landscape).observe(canvas)
