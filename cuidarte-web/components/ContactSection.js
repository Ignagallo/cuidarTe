import {FaWhatsapp} from 'react-icons/fa';
import {Mail} from 'lucide-react';
import {contact} from '@/lib/landing.mjs';

export function WhatsApp(){
  return <a className="home-cta mint" href={contact.whatsapp} target="_blank" rel="noopener noreferrer">
    <FaWhatsapp size={22} aria-hidden="true"/>Hablar por WhatsApp
  </a>;
}

export default function ContactSection() {
  return <section className="home-section home-contact" id="contacto" aria-labelledby="contact-title">
    <div className="home-wrap" data-enter>
      <div><p className="home-label">Contacto</p>
        <h2 id="contact-title">¿Qué necesitás en casa?</h2>
        <p>Si todavía no sabés qué servicio pedir, empezá por contarnos qué parte del día se hace difícil. El asesoramiento es sin cargo.</p>
      </div>
      <div className="home-actions"><WhatsApp/><a className="home-text" href={'mailto:'+contact.email}><Mail size={18}/>{contact.email}</a></div>
    </div>
  </section>;
}
