import Image from 'next/image';
import {FaFacebook,FaInstagram} from 'react-icons/fa';
import {ArrowUp} from 'lucide-react';
import {contact} from '@/lib/landing.mjs';

export default function AnimatedFooter(){
  return <footer className="home-footer">
    <div className="home-wrap">
      <div><a className="home-brand" href="#inicio"><Image src="/nuevologoSinFondo.png" alt="Cuidarte" width={70} height={70}/><span>Servicio integral de salud</span></a>
        <nav aria-label="Enlaces útiles"><a href="#servicios">Servicios</a><a href="#preguntas">Preguntas frecuentes</a><a href="#contacto">Contacto</a></nav>
        <div className="home-social">
          <a href={contact.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram de Cuidarte"><FaInstagram size={22}/></a>
          <a href={contact.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook de Cuidarte"><FaFacebook size={22}/></a>
          <a href="#inicio" aria-label="Volver arriba"><ArrowUp size={22}/></a>
        </div>
      </div>
      <div><span>© {new Date().getFullYear()} Cuidarte. Todos los derechos reservados.</span>
        <span>Desarrollado por <a href="https://www.gallosolutions.com">Gallo Solutions</a></span>
      </div>
    </div>
  </footer>;
}
