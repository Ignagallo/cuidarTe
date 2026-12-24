import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {contact,identity,inquiry,navigation,questions,services,testimonials} from '../lib/landing.mjs';

test('CAM-039 y 041 a 043 · diez fotos, consultas identificadas, FAQ y visibilidad de testimonios',()=>{
  assert.equal(new Set(services.map(([name])=>name)).size,10);
  for(const [name,,photo] of services) {
    assert.ok(existsSync('public/'+photo));
    const link=new URL(inquiry(name));
    assert.equal(link.pathname,contact.email);
    assert.equal(link.searchParams.get('subject'),'Consulta por '+name);
  }
  assert.equal(questions.length,5);
  assert.equal(navigation.some(([id])=>id==='testimonios'),testimonials.length>0);
});
test('CAM-040 · nombres compuestos, tildes e iniciales',()=>{
  assert.deepEqual(identity("  ÁNGELA DE LA CRUZ  "),{name:"Ángela de la Cruz",initials:'ÁC'});
  assert.equal(identity("ANA O’NEILL-PEÑA").name,'Ana O’Neill-Peña');
  assert.equal(identity('María McKay').name,'María McKay');
  assert.equal(identity('Eva').initials,'E');
});
test('CAM-044 · contraste de las combinaciones de texto, foco y controles en CSS',()=>{
  const css=readFileSync('app/landing.css','utf8');
  const colors=Object.fromEntries([...css.matchAll(/--(\w+):#([0-9a-f]{6})/g)].map(m=>[m[1],m[2]]));
  function luminance(key) {
    const rgb=(key==='white'?'ffffff':colors[key]).match(/../g).map(pair=>parseInt(pair,16)/255)
      .map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
    return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  }
  for(const [light,dark] of [['white','sea'],['white','blue'],['white','navy'],['white','ink'],['line','blue'],
    ['mist','blue'],['line','navy'],['mint','navy'],['mint','blue'],['mist','sea']]){
    const contrast=(luminance(light)+.05)/(luminance(dark)+.05);
    assert.ok(contrast>=4.5,light+' sobre '+dark+' '+contrast);
  }
});
