import Image from 'next/image';
import {ArrowDown, MessagesSquare, CalendarCheck, HeartHandshake} from 'lucide-react';
import PublicNavigation from '@/components/PublicNavigation';
import Servicios from '@/components/Servicios';
import WhyCuidarte from '@/components/WhyCuidarte';
import ProfesionalesGrid from '@/components/ProfesionalesGrid';
import TestimonialsSection from '@/components/TestimonialsSection';
import ContactSection,{WhatsApp} from '@/components/ContactSection';
import AnimatedFooter from '@/components/AnimatedFooter';
import {testimonials, questions} from '@/lib/landing.mjs';
import './landing.css';

const title='Cuidarte | Atención y cuidado a domicilio';
const description='Consultá por cuidadores, enfermería, kinesiología y otros servicios a domicilio. Coordiná la atención para vos o para un familiar con Cuidarte.';
export const metadata={title,description,openGraph:{type:'website',siteName:'Cuidarte',title,description,locale:'es_AR'}};

const steps=[
  [MessagesSquare,'Contactanos','Escribinos por WhatsApp o por correo. Podés consultar para vos o para un familiar.'],
  [CalendarCheck,'Contanos tu rutina','Conversamos sobre qué ayuda hace falta, qué días y en qué horarios.'],
  [HeartHandshake,'Coordinamos la atención','Revisamos la disponibilidad y acordamos con vos las visitas del profesional.']
];

function Hero() {
  return <section className="home-hero" id="inicio" aria-labelledby="home-title">
    <div className="home-portrait">
      <Image src="/cuidado2.jpg" alt="Una cuidadora acompaña a una mujer mayor en su casa" fill priority sizes="(max-width: 760px) 100vw, 58vw" />
    </div>
    <svg className="home-arc" viewBox="0 0 300 600" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength="1" d="M286 -10C-30 134 -83 461 190 625"/>
    </svg>
    <div className="home-wrap">
      <div className="home-copy">
        <p className="home-label">Servicio integral de salud</p>
        <h1 id="home-title">Atención y cuidado<br/><em>en tu casa.</em></h1>
        <p>Si necesitás ayuda para vos o para alguien de tu familia, te acompañamos a elegir y coordinar el cuidado a domicilio.</p>
        <div className="home-actions"><WhatsApp/><a className="home-text" href="#servicios">Ver servicios <ArrowDown size={18}/></a></div>
      </div>
    </div>
    <svg className="home-thread" viewBox="0 0 440 100" fill="none" aria-hidden="true">
      <path pathLength="1" d="M3 79 C 93 70 151 37 198 55 C 217 62 231 80 239 82 C 289 42 282 14 262 17 C 242 19 236 42 236 42 C 230 18 202 21 206 42 C 213 77 302 92 434 39"/>
    </svg>
  </section>;
}

function How() {
  return <section id="como-funciona" className="home-section home-how" aria-labelledby="how-title">
    <div className="home-wrap" data-enter>
      <p className="home-label">El primer paso</p><h2 id="how-title">Cómo funciona Cuidarte</h2>
      <ol>{steps.map(([Icon,title,copy],i)=><li key={title} style={{'--order':i}}>
        <span><Icon size={32} strokeWidth={1.6}/><small>0{i+1}</small></span>
        <h3>{title}</h3><p>{copy}</p>
      </li>)}</ol>
      <a className="home-cta" href="#contacto">Consultar al equipo <ArrowDown size={18}/></a>
    </div>
  </section>;
}

function Questions() {
  return <section id="preguntas" className="home-section home-faq" aria-labelledby="faq-title">
    <div className="home-wrap" data-enter>
      <div><p className="home-label">Antes de empezar</p><h2 id="faq-title">Preguntas frecuentes</h2></div>
      <div>{questions.map(([question,answer])=><details key={question} name="consulta">
        <summary>{question}<span aria-hidden="true"/></summary><p>{answer}</p>
      </details>)}</div>
    </div>
  </section>;
}

export default function Home(){
  return <div className="cu-home">
    <PublicNavigation/>
    <main><Hero/><Servicios/><WhyCuidarte/><How/><ProfesionalesGrid/>
      <TestimonialsSection entries={testimonials}/><Questions/><ContactSection/>
    </main>
    <AnimatedFooter/>
  </div>;
}
