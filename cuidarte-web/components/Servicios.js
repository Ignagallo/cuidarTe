import Image from 'next/image';
import {ArrowUpRight} from 'lucide-react';
import {services,inquiry} from '@/lib/landing.mjs';
import HomeCarousel from './HomeCarousel';

export default function Servicios(){
  return <section className="home-section home-services" id="servicios" aria-labelledby="care-title">
    <HomeCarousel kind="care" label="Atención a domicilio" title="Nuestros servicios">
      {services.map(([title,description,file])=><article key={title}>
        <div><Image src={'/'+file} alt="" fill sizes="(max-width: 639px) 84vw, (max-width: 959px) 46vw, (max-width: 1399px) 32vw, 325px"/></div>
        <h3>{title}</h3><p>{description}</p>
        <a href={inquiry(title)} aria-label={'Consultar por '+title+' por correo'}>Consultar por correo <ArrowUpRight size={18}/></a>
      </article>)}
    </HomeCarousel>
  </section>;
}
