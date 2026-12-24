'use client';

import {useEffect,useState} from 'react';
import Image from 'next/image';
import {ArrowDownRight, HeartPulse, UsersRound, Stethoscope} from 'lucide-react';
import {API_BASE,apiAssetUrl} from '@/lib/api';
import {identity} from '@/lib/landing.mjs';
import ProfessionalRail from './ProfessionalRail';

function Portrait({person,interactive}){
  const {name,initials}=identity(person.nombreApellido);
  const [failed,setFailed]=useState(Boolean(person.fotoNoDisponible));
  return <article tabIndex={interactive?0:undefined}>
    <div className="home-avatar" data-photo={failed?'error':person.fotoUrl?'available':'none'}>
      {person.fotoUrl && !failed?<Image src={apiAssetUrl(person.fotoUrl)} unoptimized fill draggable={false} alt={'Retrato de '+name} onError={()=>setFailed(true)}/>:
        <><span aria-hidden="true" className="team-initials">{initials}</span><span className="sr-only">{failed?'Foto no disponible':'Perfil sin fotografía'}</span></>}
    </div>
    <div className="team-caption"><h3>{name}</h3>{person.profesion && <p>{person.profesion}</p>}</div>
  </article>;
}

export default function ProfesionalesGrid(){
  const [attempt,retry]=useState(0);
  const [people,setPeople]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    let mounted=true;
    const timer=setTimeout(()=>controller.abort(),10000);
    fetch(API_BASE+'/api/profesionales/publicos',{credentials:'omit',signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error();return r.json();})
      .then(items=>{
        if(!Array.isArray(items)) throw Error();
        if(mounted) setPeople(items.filter(p=>p?.nombreApellido?.trim()));
      })
      .catch(()=>{if(mounted) setPeople(false);})
      .finally(()=>clearTimeout(timer));
    return ()=>{mounted=false;clearTimeout(timer);controller.abort();};
  },[attempt]);
  return <section id="profesionales" className="home-section home-team" aria-labelledby="team-title" aria-busy={people===null}>
    {people?.length?<ProfessionalRail count={people.length}>
      {people.map((person,i)=><Portrait person={person} key={i} interactive={people.length>1}/>)}
    </ProfessionalRail>:<div className="home-wrap home-team-empty">
      <div><p className="home-label">Nuestro equipo</p><h2 id="team-title">Nuestros profesionales</h2>
        <p role="status">{people===null?'Cargando perfiles…':people===false?'No pudimos cargar los perfiles del equipo.':
          'Cuidadores, terapeutas y profesionales de la salud trabajan a domicilio. Consultanos por la especialidad que necesitás.'}</p>
        {people===false && <button onClick={()=>{setPeople(null);retry(n=>n+1);}}>Volver a intentar</button>}
        <a href="#contacto" className="home-text">Consultar al equipo <ArrowDownRight size={18}/></a>
      </div>
      <div aria-hidden="true">{[UsersRound,HeartPulse,Stethoscope].map((Icon,i)=><span key={i}><Icon size={42} strokeWidth={1.4}/></span>)}</div>
    </div>}
  </section>;
}
