// Procedural ambience, unlocked only by the sound button.
export function soundscape(player) {
  const button=document.querySelector('#audio');
  let ctx, wind, timer, night=false, enabled=false;
  function init() {
    ctx=new (window.AudioContext || window.webkitAudioContext)();
    const buffer=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
    const noise=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    wind=ctx.createGain();
    wind.gain.value=.09;
    filter.frequency.value=580;
    noise.buffer=buffer;
    noise.loop=true;
    noise.connect(filter).connect(wind).connect(ctx.destination);
    noise.start();
    const breeze=ctx.createOscillator(), mod=ctx.createGain();
    breeze.frequency.value=.13;
    mod.gain.value=210;
    breeze.connect(mod).connect(filter.frequency);
    breeze.start();
  }
  function note(t,hz,end,duration,volume,type='sine') {
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(volume,t+.012);
    gain.gain.exponentialRampToValueAtTime(.00001,t+duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t+duration);
  }
  let nextBell=0,nextBird=0, broadcast=0;
  function tick(){
    const t=ctx.currentTime;
    if(t>nextBird && !night){
      for(let k=0;k<3;k++) note(t+k*.19,2400+k*160,3650,.15,.012);
      nextBird=t+4+Math.random()*9;
    }
    const {x,z}=player;
    function distance(cx,cz,w,d){
      return Math.hypot(Math.max(0,Math.abs(x-cx)-w),Math.max(0,Math.abs(z-cz)-d));
    }
    const near=1-Math.min(distance(101.4,-38.85,12,53.35),distance(-166,-42,5,23.5),distance(-130.75,-85.75,28.75,6))/48;
    if(near<=0 || t<nextBell) return;
    nextBell=t+52;
    if(night || broadcast++%2===0){
      for(let k=0;k<29;k++) for(const f of [950,1517,2514]) note(t+k*.083,f,f,.27,.023*near);
    }else{
      // Original short PA melody in march time.
      [392,523,659,523,587,494,392,0,440,494,523,659,587,494,523].forEach((f,i)=>{
        if(f) note(t+.33*i,f,f,.38,.036*near,'triangle');
      });
    }
  }
  function sync(){
    clearInterval(timer);
    if(enabled && !document.hidden){
      ctx.resume();
      tick();
      timer=setInterval(tick,450);
    }else ctx?.suspend();
  }
  button.onclick=()=>{
    if(!ctx) init();
    enabled=!enabled;
    button.setAttribute('aria-pressed',enabled);
    button.textContent=enabled?'环境音开':'环境音关';
    sync();
  };
  document.addEventListener('visibilitychange',sync);
  return isNight=>{night=isNight;};
}
