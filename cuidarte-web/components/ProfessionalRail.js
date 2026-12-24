'use client';

import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Pause,Play} from 'lucide-react';

const wrap=(n,count)=>((n%count)+count)%count;

// La posición se expresa en tarjetas. Al salir por completo, cada tarjeta
// vuelve al otro extremo sin copiar el retrato ni su entrada de teclado.
export default function ProfessionalRail({count,children}){
  const rail=useRef(null);
  const controls=useRef(null);
  const [playing,setPlaying]=useState(false);

  useEffect(()=>{
    if(count<2) return;
    const viewport=rail.current;
    const strip=viewport.firstElementChild;
    const cards=Array.from(strip.children);
    const preference=matchMedia('(prefers-reduced-motion: reduce)');
    let auto=!preference.matches,visible=false,hover=false,focus=false,drag=null;
    let position=0,step=0,first=-1,remaining=0,frame=0,lastTime=0;
    let previousY=window.scrollY,direction=1,speed=21,extra=0;

    function draw(){
      position=wrap(position,count);
      const start=Math.floor(position);
      if(start!==first){
        cards.forEach((card,i)=>{
          card.style.transform=i<start?'translateX('+step*count+'px)':'';
        });
        first=start;
      }
      strip.style.transform='translate3d('+(-step*position)+'px,0,0)';
    }
    function schedule(){
      const moving=remaining!==0 || (auto&&!hover&&!focus);
      if(step && moving && visible && !drag && !document.hidden){
        if(!frame) frame=requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(frame);
        frame=0;
        lastTime=0;
      }
    }
    function tick(now){
      frame=0;
      const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;
      lastTime=now;
      if(remaining){
        const shift=Math.abs(remaining)*step<.4?remaining:remaining*(1-Math.exp(-12*dt));
        position+=shift;
        remaining-=shift;
      } else {
        extra*=Math.exp(-3.2*dt);
        speed+=(direction*(21+extra)-speed)*(1-Math.exp(-6*dt));
        position+=speed*dt/step;
      }
      draw();
      schedule();
    }
    function scroll(){
      const delta=window.scrollY-previousY;
      previousY=window.scrollY;
      if(!delta) return;
      direction=Math.sign(delta);
      if(visible && auto) extra=Math.min(32,extra+Math.abs(delta)*.13);
    }
    function measure(){
      const rect=cards[0].getBoundingClientRect();
      const gap=parseFloat(getComputedStyle(strip).columnGap);
      const fits=rect.width*count+gap*(count-1)<=viewport.clientWidth+1;
      step=fits?0:rect.width+gap;
      first=-1;
      if(!step) position=remaining=0;
      draw();
      schedule();
    }
    function play(enabled){
      auto=enabled;
      setPlaying(enabled);
      schedule();
    }
    function motion(){
      remaining=extra=0;
      play(!preference.matches);
    }
    function move(delta){
      if(!step) return;
      if(preference.matches){
        position+=delta;
        draw();
      } else {
        remaining=delta;
        schedule();
      }
    }
    function show(card){
      const index=cards.indexOf(card);
      if(!step||index<0) return;
      const x=wrap(index-position+1,count)-1;
      if(x<0 || (x+1)*step>viewport.clientWidth+1){
        position=index;
        draw();
      }
    }
    controls.current={
      toggle:()=>play(!auto),move,
      hover(value){hover=value;schedule();},
      focus(card){
        focus=Boolean(card);
        if(card){remaining=0;show(card);}
        schedule();
      },
      key(event){
        const index=cards.indexOf(event.target);
        const target={ArrowLeft:wrap(index-1,count),ArrowRight:wrap(index+1,count),Home:0,End:count-1};
        if(index<0||!Object.hasOwn(target,event.key)) return;
        event.preventDefault();
        cards[target[event.key]].focus({preventScroll:true});
      },
      start(e){
        if(!step || !e.isPrimary || e.button!==0) return;
        drag={x:e.clientX,position,id:e.pointerId};
        remaining=0;
        viewport.setPointerCapture(e.pointerId);
        schedule();
      },
      drag(e){
        if(drag?.id!==e.pointerId) return;
        position=drag.position+(drag.x-e.clientX)/step;
        draw();
      },
      stop(e){
        if(drag?.id!==e.pointerId) return;
        drag=null;
        schedule();
      }
    };
    const size=new ResizeObserver(measure);
    size.observe(viewport);
    size.observe(cards[0]);
    const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();});
    view.observe(viewport);
    window.addEventListener('scroll',scroll,{passive:true});
    document.addEventListener('visibilitychange',schedule);
    preference.addEventListener('change',motion);
    motion();
    measure();
    return ()=>{
      controls.current=null;
      size.disconnect();
      view.disconnect();
      window.removeEventListener('scroll',scroll);
      document.removeEventListener('visibilitychange',schedule);
      preference.removeEventListener('change',motion);
      cancelAnimationFrame(frame);
    };
  },[count]);

  return <div className="home-wrap team" data-enter data-count={count} style={{'--slots':Math.max(1,count-1)}}>
    <div className="home-row">
      <div><p className="home-label">Personas que acompañan</p><h2 id="team-title">Nuestros profesionales</h2></div>
      {count>1 && <div className="home-controls">
        <button type="button" aria-controls="team-rail" aria-label="Profesional anterior" onClick={()=>controls.current?.move(-1)}><ArrowLeft/></button>
        <button type="button" aria-controls="team-rail" aria-label={playing?'Pausar carrusel':'Reproducir carrusel'} onClick={()=>controls.current?.toggle()}>
          {playing?<Pause size={19}/>:<Play size={19}/>}
        </button>
        <button type="button" aria-controls="team-rail" aria-label="Profesional siguiente" onClick={()=>controls.current?.move(1)}><ArrowRight/></button>
      </div>}
    </div>
    <div className="team-rail" ref={rail} id="team-rail" role="group" aria-labelledby="team-title" aria-roledescription={count>1?'carrusel':undefined}
      onPointerEnter={e=>{if(e.pointerType==='mouse')controls.current?.hover(true);}}
      onPointerLeave={e=>{if(e.pointerType==='mouse')controls.current?.hover(false);}}
      onMouseDown={e=>e.preventDefault()} onDragStart={e=>e.preventDefault()}
      onFocus={e=>controls.current?.focus(e.target)} onBlur={()=>controls.current?.focus(null)}
      onKeyDown={e=>controls.current?.key(e)}
      onPointerDown={e=>controls.current?.start(e)} onPointerMove={e=>controls.current?.drag(e)}
      onLostPointerCapture={e=>controls.current?.stop(e)}>
      <div className="team-strip">{children}</div>
    </div>
  </div>;
}
