// Ejecutar solo contra el servidor temporal iniciado por browser.cjs.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {createRequire}=require('node:module');
const web=path.resolve(__dirname,'../../cuidarte-web');
const local=createRequire(path.join(web,'package.json'));

// Compilar sólo los dos componentes reales en un directorio efímero. La aplicación
// entregada no tiene ninguna puerta para inyectar testimonios de muestra.
async function quotesFixture(){
  const dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'cuidarte-ui-'));
  const ts=local('typescript');
  const compiler=local('next/dist/compiled/webpack/webpack');
  compiler.init();
  const files=['TestimonialsSection','HomeCarousel'];
  try{
    for(const file of files){
      const input=await fs.readFile(path.join(web,'components',file+'.js'),'utf8');
      const js=ts.transpileModule(input,{fileName:file+'.jsx',compilerOptions:{
        target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX
      }}).outputText;
      await fs.writeFile(path.join(dir,file+'.js'),js);
    }
    await fs.writeFile(path.join(dir,'entry.js'),`import {createRoot} from 'react-dom/client';
      import {createElement} from 'react'; import Quotes from './TestimonialsSection';
      const target=document.createElement('div');target.className='cu-home';document.body.appendChild(target);
      const root=createRoot(target);
      window.showSamples=n=>root.render(createElement(Quotes,{entries:Array.from({length:n},(_,i)=>({text:'Control visual '+(i+1)}))}));`);
    const output=path.join(dir,'out');
    await new Promise((resolve,reject)=>compiler.webpack({
      entry:path.join(dir,'entry.js'),mode:'production',optimization:{minimize:false},
      plugins:[new compiler.webpack.DefinePlugin({'process.env':JSON.stringify({NODE_ENV:'production'})})],
      module:{rules:[{include:dir,type:'javascript/auto'}]},
      resolve:{modules:[path.join(web,'node_modules'),'node_modules']},output:{path:output,filename:'qa.js'}
    },(err,stats)=>err||stats.hasErrors()?reject(err||Error(stats.toString({all:false,errors:true}))):resolve()));
    return await fs.readFile(path.join(output,'qa.js'),'utf8');
  }finally{
    await fs.rm(dir,{recursive:true,force:true});
  }
}

module.exports=async function check(browser,origin,output,widths){
  assert.equal(origin,'http://localhost:31848');
  const context=await browser.newContext({locale:'es-AR',hasTouch:true,serviceWorkers:'block',viewport:{width:1440,height:960}});
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  const errors=[];
  const fixture=quotesFixture();
  fixture.catch(()=>{});
  page.on('pageerror',error=>errors.push(error.message));
  let mode='empty',requests=0;
  const people=Array.from({length:8},(_,i)=>({nombreApellido:i===0?'ÁNGELA DE LA CRUZ PRUEBA DE APELLIDO EXTENSO':'PERFIL DE PRUEBA '+String(i),
    profesion:'Especialidad de prueba',fotoUrl:[undefined,'/uploads/error.jpg','/uploads/test.jpg'][i]}));
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin) return route.continue();
    if(url.origin!=='http://localhost:31846') return route.abort();
    const headers={'Access-Control-Allow-Origin':origin};
    if(url.pathname==='/api/profesionales/publicos'){
      requests++;
      if(mode==='error') return route.fulfill({status:503,headers,json:{}});
      return route.fulfill({headers,json:mode==='empty'?[]:people});
    }
    if(url.pathname==='/uploads/test.jpg') return route.fulfill({path:path.join(web,'public','isologoSinFondo.png'),headers});
    return route.fulfill({status:404,headers});
  });
  await page.addInitScript(()=>{
    window.metrics={lcp:0,cls:0};
    new PerformanceObserver(list=>{for(const e of list.getEntries()) window.metrics.lcp=Math.round(e.startTime);}).observe({type:'largest-contentful-paint',buffered:true});
    new PerformanceObserver(list=>{for(const e of list.getEntries()) if(!e.hadRecentInput) window.metrics.cls+=e.value;}).observe({type:'layout-shift',buffered:true});
  });
  const size=async width=>{
    await page.setViewportSize({width,height:width<700?844:width>1500?1080:960});
    await page.waitForTimeout(160);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'desborde a '+width);
  };
  const shot=async(name,fullPage=false)=>{
    if(output) await page.screenshot({path:path.join(output,'cam044-'+name+'.jpg'),quality:88,fullPage,animations:'disabled'});
  };
  const locate=s=>page.locator(s);
  const menu=locate('.home-bar button');
  const press=(s,k)=>locate(s).press(k);
  const jump=async id=>{await page.evaluate(id=>document.getElementById(id).scrollIntoView({behavior:'instant'}),id);await page.waitForTimeout(150);};
  await page.goto(origin);
  await locate('.home-team-empty p[role=status]').filter({hasText:/Cuidadores/}).waitFor();
  await page.waitForTimeout(2000);
  assert.ok(await page.evaluate(()=>getComputedStyle(document.querySelector('.home-thread path')).animationName==='home-draw'));
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(()=>document.activeElement.matches(':focus-visible')));
  await locate('.home-cta.mint').first().hover();
  await page.waitForTimeout(350);
  assert.equal(await locate('.home-cta.mint').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  await page.mouse.move(0,0);
  await page.evaluate(()=>document.activeElement.blur());
  assert.equal(await locate('h1').count(),1);
  assert.equal(await locate('#testimonios,[href="#testimonios"]').count(),0);
  assert.equal(await locate('.home-services article').count(),10);
  assert.equal(await locate('details').count(),5);
  assert.equal(await locate('.home-cta.mint').first().getAttribute('href'),'https://wa.link/v2l67z');
  assert.equal(await locate('.home-login').getAttribute('href'),'/login');
  assert.ok(await locate('.home-portrait img').evaluate(el=>el.naturalWidth>0));
  console.log('Landing · muestra local Chrome',await page.evaluate(()=>window.metrics));
  for(const section of ['servicios','whyCuidarte','como-funciona','profesionales','preguntas','contacto','inicio']) await jump(section);
  for(const width of widths){
    await size(width);
    await jump('inicio');
    await page.waitForTimeout(270);
    await shot(width);
    if([1440,390].includes(width)) await shot(width+'-completa',true);
    if(width<1020){
      await menu.click();
      await locate('#home-nav').waitFor();
      if(width===390) await shot('menu');
      await page.keyboard.press('Escape');
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
      await menu.click();
    }
    await locate('#home-nav a[href="#servicios"]').click();
    await page.waitForFunction(()=>Math.abs(document.querySelector('#servicios').getBoundingClientRect().top-document.querySelector('header').offsetHeight)<3);
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    await locate('#home-nav a[aria-current][href="#servicios"]').waitFor({state:'attached'});
    const cards=await locate('.care .home-track').evaluate(el=>el.clientWidth/el.children[0].offsetWidth);
    assert.equal(Math.floor(cards),width<640?1:width<960?2:width<1400?3:4);
    if([1440,360].includes(width)) await shot('servicios-'+width);
  }
  assert.equal(requests,1);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.home-thread path')).animationName),'none');
  await size(1440);
  await jump('servicios');
  async function carousel(root){
    const track=root+' .home-track';
    const back=locate(root+' .home-controls button').first(),next=locate(root+' .home-controls button').last();
    assert.ok(await back.isDisabled());
    await next.click();
    await page.waitForFunction(s=>document.querySelector(s).scrollLeft>10,track);
    await press(track,'End');
    await page.waitForFunction(s=>document.querySelector(s+' .home-controls button:last-child').disabled,root);
    await press(track,'Home');
    await page.waitForFunction(s=>document.querySelector(s).scrollLeft<2,track);
    const box=await locate(track).boundingBox();
    await page.mouse.move(box.x+box.width*.75,box.y+45);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.25,box.y+45,{steps:10});
    await page.mouse.up();
    await page.waitForFunction(s=>document.querySelector(s).scrollLeft>10,track);
    await press(track,'Home');
    await press(track,'ArrowRight');
    assert.ok(await locate(track).evaluate(el=>el.scrollLeft>5));
    await press(track,'Home');
    await size(390);
    await locate(track).scrollIntoViewIfNeeded();
    const rect=await locate(track).boundingBox();
    const client=await context.newCDPSession(page);
    for(let x=305;x>=45;x-=20){
      await client.send('Input.dispatchTouchEvent',{type:x===305?'touchStart':'touchMove',touchPoints:[{x,y:Math.round(rect.y+55)}]});
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await client.detach();
    await page.waitForFunction(s=>document.querySelector(s).scrollLeft>10,track);
    await page.waitForTimeout(600);
    await press(track,'Home');
  }
  await carousel('.care');
  await jump('preguntas');
  const faq=locate('summary').first();
  await faq.press('Enter');
  assert.equal(await locate('details[open]').count(),1);
  await faq.press('Space');
  assert.equal(await locate('details[open]').count(),0);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior),'auto');
  await jump('inicio');
  await locate('.home-login').click();
  await locate('[type=email]').waitFor();
  mode='error';
  await page.goto(origin);
  await jump('profesionales');
  await locate('.home-team-empty button').waitFor();
  await shot('equipo-error');
  mode='team';
  await locate('.home-team-empty button').click();
  await locate('[data-photo="error"]').waitFor();
  await locate('[data-photo="none"]').first().waitFor();
  await locate('[data-photo="available"] img').first().evaluate(el=>el.decode());
  for(const width of widths){
    await size(width);await jump('profesionales');
    if([1440,390].includes(width)) await shot('equipo-'+width);
  }
  await size(1440);await jump('profesionales');
  await require('./professionals.cjs')(page);
  await page.addScriptTag({content:await fixture});
  assert.deepEqual(errors,[]);
  for(const count of [1,4]){
    await page.evaluate(n=>window.showSamples(n),count);
    await page.waitForFunction(n=>document.querySelectorAll('#testimonios figure').length===n,count);
    await size(1440);await jump('testimonios');
    assert.equal(await locate('#testimonios button').count(),count===1?0:2);
    await shot('citas-'+count);
    if(count>1) await carousel('.quotes');
  }
  assert.deepEqual(errors,[]);
  console.log('Landing · siete anchos, anclas, gestos, foco, API, fotos, citas, preguntas y login OK');
  await context.close();
};
