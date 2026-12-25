// Self-contained aurora. Throttle for small clients; don't animate off screen.
(() => {
  const canvas = document.querySelector('#orb'), ctx = canvas.getContext('2d');
  const motion = document.querySelector('#motion'), pi = Math.PI;
  motion.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let time=0, timer;
  function paint(){
    if (!canvas.offsetWidth || document.hidden) return;
    const w=canvas.width, h=canvas.height, k=h/300;
    ctx.setTransform(k,0,0,k,w/2,h/2);
    ctx.clearRect(-w/k,-150,2*w/k,300);
    ctx.globalCompositeOperation='lighter';
    function glow(x,y,r,gain,colour){
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba('+colour+','+gain+')');
      g.addColorStop(1,'rgba('+colour+',0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    glow(0,0,149,.26,'91,22,245');
    glow(-42,-36,95,.27,'112,39,255');
    glow(47,29,85,.28,'96,19,251');
    let a=184;
    function rand(){a=a*16807%2147483647;return a/2147483647}
    for(let j=0;j<420;j++){
      const theta=rand()*pi*2, r=103+rand()**2*260;
      const x=r*Math.cos(theta),y=.6*r*Math.sin(theta);
      const b=(.54+.4*Math.sin(time*2+j))*(1-r/390);
      ctx.fillStyle='rgba(182,130,255,'+b+')';
      ctx.beginPath();ctx.arc(x,y,.25+rand()**3*1.05,0,2*pi);ctx.fill();
    }
    const grad=ctx.createLinearGradient(-110,-65,110,65);
    ['#8465ff','#cb83ff','#6d36fc','#c157ff','#7545ff'].forEach((s,i)=>grad.addColorStop(i/4,s));
    ctx.strokeStyle=grad;
    // Each strand is a perturbed latitude wrapped around the central sphere.
    for(let i=0;i<170;i++){
      const p=i/169, u=(p-.5)*pi;
      const q=.67*Math.sin(1.75*u+time*.7)+.42*Math.sin(time);
      const c=Math.cos(q),s=Math.sin(q), phase=2.7*u+time;
      const r=111*Math.cos(u), baseline=101*Math.sin(u);
      ctx.beginPath();
      for(let j=0;j<=180;j++){
        const t=j*pi/90, x=r*Math.cos(t), z=r*Math.sin(t);
        const y=baseline+.36*r*Math.sin(2*t+phase)+.11*r*Math.cos(3*t-phase*.7);
        const yy=.74*y+.65*z;
        ctx.lineTo(c*x-s*yy,s*x+c*yy);
      }
      ctx.globalAlpha=.22+.4*Math.sin(pi*p)**2;
      ctx.lineWidth=.54;ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function render(){
    clearInterval(timer);
    if(!canvas.offsetWidth || document.hidden) return;
    const scale=Math.min(2,devicePixelRatio);
    canvas.width=canvas.offsetWidth*scale;canvas.height=canvas.offsetHeight*scale;
    paint();
    if(motion.checked)timer=setInterval(()=>{
      time+=.018;paint();
    },60);
  }
  motion.onchange=render;
  new ResizeObserver(render).observe(canvas);
  document.addEventListener('visibilitychange',render);
})();
