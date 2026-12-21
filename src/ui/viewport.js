// Keep the flight UI inside the visible part of the screen on browsers that
// pan/zoom the visual viewport separately from the layout viewport (iOS).
export function visualFrame(v, fallbackWidth, fallbackHeight) {
  const scale=Number.isFinite(v?.scale)&&v.scale>0?v.scale:1;
  return {
    x:Number.isFinite(v?.offsetLeft)?v.offsetLeft:0,
    y:Number.isFinite(v?.offsetTop)?v.offsetTop:0,
    width:(v?.width>0?v.width*scale:fallbackWidth),
    height:(v?.height>0?v.height*scale:fallbackHeight),
    inverse:1/scale,
  };
}

export function fitFlightViewport(elements,viewport=window.visualViewport) {
  let queued=false;
  const apply=()=>{
    queued=false;
    const q=visualFrame(viewport,innerWidth,innerHeight);
    for(const e of elements){
      if(!e)continue;
      Object.assign(e.style,{
        inset:'auto',left:q.x+'px',top:q.y+'px',
        width:q.width+'px',height:q.height+'px',
        transformOrigin:'top left',transform:q.inverse===1?'none':`scale(${q.inverse})`,
      });
    }
  };
  const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(apply);}};
  viewport?.addEventListener('resize',schedule,{passive:true});
  viewport?.addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule,{passive:true});
  apply();
}
