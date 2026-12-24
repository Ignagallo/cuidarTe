import {displayName} from './personas.mjs';

export const contact = {
  whatsapp:'https://wa.link/v2l67z',
  email:'contacto@cuidartelr.com.ar',
  instagram:'https://www.instagram.com/cuidarte.lr/',
  facebook:'https://www.facebook.com/profile.php?id=100090937053452&locale=es_LA'
};

export const services = [
  ['Cuidador','Compañía y ayuda con las tareas de todos los días en casa.','cuidado1.jpg'],
  ['Enfermería','Atención de enfermería en tu domicilio según el cuidado que necesitás.','enfermeria1.jpg'],
  ['Kinesiología','Sesiones de rehabilitación para trabajar la movilidad en casa.','kinesiologo2.jpg'],
  ['Acompañante terapéutico','Apoyo profesional para sostener las rutinas y actividades cotidianas.','acompanante-terapeutico2.png'],
  ['Limpieza','Limpieza e higiene de los ambientes de tu hogar.','limpieza3.png'],
  ['Nutrición','Orientación y planes de alimentación adaptados a tus hábitos.','nutricionista1.jpg'],
  ['Terapia ocupacional','Trabajo sobre actividades cotidianas para favorecer la autonomía.','terapiaocupacional2.jpg'],
  ['Psicología','Un espacio de escucha y acompañamiento emocional.','psicologo2.webp'],
  ['Radiología','Estudios por imágenes a domicilio. Consultanos por el estudio que te indicaron.','radiologo2.jpg'],
  ['Análisis clínicos','Extracciones a domicilio para realizar estudios de laboratorio.','analisis-clinico2.jpg']
];

export function inquiry(name) {
  return 'mailto:'+contact.email+'?subject='+encodeURIComponent('Consulta por '+name)+'&body='+
    encodeURIComponent('Hola, Cuidarte. Me gustaría consultar por el servicio de '+name.toLowerCase()+'.');
}

export const questions = [
  ['¿Cómo puedo contratar un servicio?', 'Escribinos por WhatsApp o por correo. Contanos qué ayuda buscás y en qué momento del día la necesitás. Con eso podemos orientarte sobre cómo seguir.'],
  ['¿Qué tipos de servicios ofrecen?', 'Podés consultar por cuidadores, enfermería, kinesiología, acompañamiento terapéutico, terapia ocupacional, nutrición, psicología, radiología, análisis clínicos y limpieza del hogar.'],
  ['¿Cómo se coordinan los horarios de atención?', 'Contanos qué días y horarios te sirven. El equipo revisa la disponibilidad del profesional y acuerda con vos cuándo realizar las visitas.'],
  ['¿Cómo puedo consultar el costo de un servicio?', 'Para pedir un presupuesto, escribinos con el servicio que buscás y la frecuencia que tenés en mente. Si todavía no sabés cuántas visitas vas a necesitar, también podés consultarnos.'],
  ['¿Puedo solicitar atención para un familiar?', 'Sí. Podés hacer la primera consulta para un familiar. Contanos en qué momentos necesita ayuda y qué actividades le gustaría seguir haciendo en casa.']
];

// Agregar sólo citas con autorización documentada para cada dato que se publique.
export const testimonials = [];
export const navigation = [
  ['servicios','Servicios'],['whyCuidarte','Por qué Cuidarte'],['como-funciona','Cómo funciona'],
  ['profesionales','Profesionales'],...(testimonials.length?[['testimonios','Testimonios']]:[]),['contacto','Contacto']
];

export function identity(value) {
  const name=displayName({nombreApellido:(value||'').trim().replace(/\s+/g,' ')});
  const parts=name.split(' ');
  return {name, initials:((parts[0][0]||'')+(parts.length>1?parts.at(-1)[0]:'')).toLocaleUpperCase('es-AR')};
}
