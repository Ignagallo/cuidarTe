import Image from 'next/image';
import {House,CalendarDays,MessagesSquare} from 'lucide-react';

const benefits=[
  [House,'En un lugar conocido','Recibís atención en tu casa y evitás traslados para cada visita.'],
  [CalendarDays,'Horarios acordados con vos','Tenemos en cuenta tu rutina para organizar los días y horarios. Podés consultar las visitas en la agenda.'],
  [MessagesSquare,'Un equipo al que podés volver a consultar','Si cambia lo que necesitás, podés hablar con el equipo que coordina y hace el seguimiento del servicio.']
];

export default function WhyCuidarte(){
  return <section id="whyCuidarte" className="home-section home-why" aria-labelledby="why-title">
    <div className="home-wrap" data-enter>
      <div className="home-window"><Image src="/porquecuidarte2.jpg" alt="Una mujer mayor conversa con su cuidadora en el jardín" fill sizes="(max-width: 760px) 100vw, 45vw"/></div>
      <div><p className="home-label">Acompañamiento a domicilio</p><h2 id="why-title">¿Por qué elegir Cuidarte?</h2>
        <ul>{benefits.map(([Icon,name,copy],i)=><li key={name} style={{'--order':i}}>
          <Icon size={25}/><div><h3>{name}</h3><p>{copy}</p></div>
        </li>)}</ul>
      </div>
    </div>
  </section>;
}
