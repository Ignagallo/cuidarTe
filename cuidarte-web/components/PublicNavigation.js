'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {Menu, X, UserRound} from 'lucide-react';
import {navigation} from '@/lib/landing.mjs';

export default function PublicNavigation(){
  const menu=useRef(null);
  const [open,setOpen]=useState(false);
  const [active,setActive]=useState('');
  useEffect(()=>{
    const sections=[...document.querySelectorAll('.cu-home main > section[id]')];
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const desktop=window.matchMedia('(min-width: 1020px)');
    const close=()=>setOpen(false);
    const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting) {
        entry.target.classList.add('home-entered');
        observer.unobserve(entry.target);
      }
    },{rootMargin:'0px 0px -3%'}):null;
    if(!motion.matches) document.querySelectorAll('.cu-home [data-enter]').forEach(el=>observer?.observe(el));
    let frame;
    function update(){
      frame=0;
      const bottom=window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-3;
      const current=sections.filter(s=>s.getBoundingClientRect().top<=Math.min(250,window.innerHeight*.32)).at(-1);
      setActive(bottom?'contacto':current?.id);
    }
    function schedule(){if(!frame) frame=requestAnimationFrame(update);}
    update();
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);
    desktop.addEventListener('change',close);
    return ()=>{
      observer?.disconnect();
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
      desktop.removeEventListener('change',close);
      cancelAnimationFrame(frame);
    };
  },[]);
  function close(){setOpen(false);}
  return <>
    <a className="home-skip" href="#inicio">Saltar al contenido</a>
    <header className="home-bar" onKeyDown={e=>{if(e.key==='Escape'&&open){close();menu.current.focus();}}}
      onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();}}>
      <div className="home-wrap">
        <a href="#inicio" onClick={close} aria-label="Cuidarte, inicio"><Image alt="Cuidarte" src="/nuevologoSinFondo.png" width={78} height={78} priority/></a>

        <button ref={menu} aria-expanded={open} aria-controls="home-nav" aria-label={open?'Cerrar menú':'Abrir menú'} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
        <nav id="home-nav" aria-label="Navegación principal" data-open={open}>
          {navigation.map(([id,label])=><a key={id} href={'#'+id} aria-current={active===id?'location':undefined} onClick={close}>{label}</a>)}
        </nav>
        <Link className="home-login" href="/login" onClick={close}><UserRound size={18}/>Iniciar sesión</Link>
      </div>
    </header>
    {open && <div className="home-curtain" onClick={close} aria-hidden="true"/>}
  </>;
}
