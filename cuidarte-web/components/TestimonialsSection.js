import Image from 'next/image';
import {Quote} from 'lucide-react';
import HomeCarousel from './HomeCarousel';

export default function TestimonialsSection({entries=[]}){
  if(!entries.length) return null;
  return <section id="testimonios" aria-labelledby="quotes-title" className="home-section home-quotes">
    <HomeCarousel kind="quotes" title="Testimonios" label="En primera persona">
      {entries.map(({text,name,relation,photo,rating},i)=><figure key={i}>
        <Quote aria-hidden="true"/><blockquote>{text}</blockquote>
        <figcaption>{photo && <Image src={photo} width={48} height={48} alt=""/>}
          <span>{[name,relation].filter(Boolean).join(' · ')}</span>{rating && <span>{rating}</span>}
        </figcaption>
      </figure>)}
    </HomeCarousel>
  </section>;
}
