'use client';

import {Children,useEffect,useId,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight} from 'lucide-react';

const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export default function HomeCarousel({children,title,label,kind,caption}) {
  const count=Children.count(children);
  const id=useId();
  const rail=useRef(null);
  const drag=useRef(null);
  const moved=useRef(false);
  const [{first,last,range},setPosition]=useState({first:0,last:1,range:false});
  function step(){
    const el=rail.current;
    return el.children.length>1?el.children[1].offsetLeft-el.children[0].offsetLeft:el.clientWidth;
  }
  useEffect(()=>{
    const el=rail.current;
    let frame;
    function update(){
      frame=0;
      const max=el.scrollWidth-el.clientWidth;
      const unit=step();
      const visible=Math.max(1,Math.round(el.clientWidth/unit));
      const last=el.scrollLeft>=max-2?count:Math.min(count-1,Math.round(el.scrollLeft/unit)+visible);
      const first=el.scrollLeft<2?0:Math.max(1,last-visible);
      setPosition(old=>old.first===first&&old.last===last&&old.range===(max>2)?old:{first,last,range:max>2});
    }
    const schedule=()=>{if(!frame) frame=requestAnimationFrame(update);};
    const observer=new ResizeObserver(schedule);
    observer.observe(el);
    el.addEventListener('scroll',schedule,{passive:true});
    update();
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();el.removeEventListener('scroll',schedule);};
  },[count]);
  function go(direction){
    const el=rail.current;
    const size=step();
    const left=direction==='Home'?0:direction==='End'?el.scrollWidth:
      (direction>0?Math.floor((el.scrollLeft+2)/size)+1:Math.ceil((el.scrollLeft-2)/size)-1)*size;
    el.scrollTo({left,behavior:reduced()?'instant':'smooth'});
  }
  function start(e){
    moved.current=false;
    if(e.pointerType==='mouse' && e.button===0){
      drag.current={x:e.clientX,offset:rail.current.scrollLeft};
    }
  }
  function move(e){
    if(!drag.current || !e.buttons) return;
    const delta=drag.current.x-e.clientX;
    if(!moved.current && Math.abs(delta)<5) return;
    if(!moved.current) {
      rail.current.setPointerCapture(e.pointerId);
      moved.current=true;
      rail.current.dataset.drag='true';
    }
    rail.current.scrollLeft=drag.current.offset+delta;
  }
  function stop(e){
    if(!drag.current) return;
    const el=rail.current;
    const delta=drag.current.x-e.clientX;
    const size=step();
    const target=Math.round(drag.current.offset/size)+Math.sign(delta)*Math.max(1,Math.round(Math.abs(delta)/size));
    drag.current=null;
    if(moved.current) {
      delete el.dataset.drag;
      el.scrollTo({left:target*size,behavior:reduced()?'instant':'smooth'});
    }
  }
  return <div className={'home-carousel home-wrap '+kind} data-enter>
    <div className="home-row">
      <div><p className="home-label">{label}</p><h2 id={kind+'-title'}>{title}</h2>{caption && <p>{caption}</p>}</div>
      {range && <div className="home-controls">
        {[-1,1].map(d=><button key={d} aria-label={(d<0?'Anterior':'Siguiente')+' · '+title} aria-controls={id}
          disabled={d<0?first===0:last===count} onClick={()=>go(d)}>{d<0?<ArrowLeft/>:<ArrowRight/>}</button>)}
      </div>}
    </div>
    <div id={id} className="home-track" role="group" aria-label={title} aria-roledescription="carrusel" ref={rail} tabIndex={range?0:undefined}
      onKeyDown={e=>{
        const keys={ArrowLeft:-1,ArrowRight:1,Home:'Home',End:'End'};
        if(range && Object.hasOwn(keys,e.key)){e.preventDefault();go(keys[e.key]);}
      }}
      onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}
      onPointerLeave={()=>{if(!moved.current) drag.current=null;}}
      onClickCapture={e=>{if(moved.current && e.detail){e.preventDefault();e.stopPropagation();} moved.current=false;}}
      onDragStart={e=>e.preventDefault()}>
      {Children.map(children,(child,i)=><div className="home-slide" style={{'--order':i%4}}>{child}</div>)}
    </div>
    {range && <div className="home-progress"><div><span style={{transform:'scaleX('+last/count+')'}}/></div>
      <small aria-live="polite">{first+1}{last>first+1?' – '+last:''} de {count}</small>
    </div>}
  </div>;
}
