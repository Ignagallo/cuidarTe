// Ejecutar con Next compilado para localhost:31846. Los perfiles existen sólo en la respuesta interceptada.
const assert=require('node:assert/strict');
const path=require('node:path');
const web=path.resolve(__dirname,'../../cuidarte-web');
const origin='http://localhost:31848';

async function verify(page,output){
  const cards=page.locator('.team-strip article');
  const rail=page.locator('#team-rail');
  const toggle=page.locator('.team .home-controls button').nth(1);
  const x=()=>page.locator('.team-strip').evaluate(el=>new DOMMatrix(el.style.transform).m41);
  const delay=ms=>page.waitForTimeout(ms);
  async function stopped(){
    const before=await x();
    await delay(220);
    assert.equal(await x(),before);
  }
  async function direction(sign){
    await delay(500);
    const a=await x();
    await delay(220);
    assert.ok(((await x())-a)*sign>1,'dirección de la cinta '+sign);
  }
  const jump=delta=>page.evaluate(top=>window.scrollBy({top,behavior:'instant'}),delta);
  const reduced=reducedMotion=>page.emulateMedia({reducedMotion});
  await reduced('no-preference');
  await page.mouse.move(1,1);
  await page.locator('#profesionales').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
  assert.equal(await cards.count(),8);
  await page.locator('[data-photo=error]').first().waitFor();
  await page.locator('[data-photo=available] img[src$="/uploads/test.jpg"]').evaluate(el=>el.decode());
  await page.locator('[data-photo=none]').first().waitFor();
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:width===390?844:960});
    await page.locator('#profesionales').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
    await delay(250);
    const box=await rail.boundingBox();
    const card=await cards.first().boundingBox();
    const ratio=box.width/card.width;
    assert.ok(width===390?ratio>1&&ratio<2:ratio>4&&ratio<5.5);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await jump(85);
    await direction(-1);
    await jump(-85);
    await direction(1);
    await page.mouse.move(box.x+box.width/2,box.y+60);
    await stopped();
    if(output) await page.locator('#profesionales').screenshot({path:path.join(output,'cam046-'+width+'.jpg'),quality:86});
    await page.mouse.move(1,1);
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-label'),'Reproducir carrusel');
    await stopped();
    await toggle.click();
    await direction(1);
    await reduced('reduce');
    await delay(100);
    await stopped();
    const initial=await x();
    const next=page.getByRole('button',{name:'Profesional siguiente'});
    await next.click();
    assert.notEqual(await x(),initial);
    for(let i=1;i<8;i++) await next.click();
    assert.ok(Math.abs(await x()-initial)<.1,'una vuelta completa sin deriva');
    const pos=await x();
    const rect=await rail.boundingBox();
    const y=Math.round(rect.y+55);
    if(width===390){
      const client=await page.context().newCDPSession(page);
      for(let tx=290;tx>=70;tx-=20) await client.send('Input.dispatchTouchEvent',{type:tx===290?'touchStart':'touchMove',touchPoints:[{x:tx,y}]});
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await client.detach();
    } else {
      await page.mouse.move(rect.x+300,y);
      await page.mouse.down();
      await page.mouse.move(rect.x+100,y,{steps:6});
      await page.mouse.up();
    }
    assert.ok(Math.abs(await x()-pos)>50,'desplazamiento manual');
    await page.mouse.move(1,1);
    await cards.first().focus();
    await reduced('no-preference');
    await delay(80);
    await stopped();
    await page.keyboard.press('ArrowLeft');
    assert.ok(await cards.last().evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Home');
    assert.ok(await cards.first().evaluate(el=>el===document.activeElement));
    await page.keyboard.press('End');
    await stopped();
    await page.keyboard.press('Tab');
    await page.mouse.move(1,1);
    console.log('CAM-046 · '+width+' px, dirección, pausa, vuelta, gesto, foco, teclado y movimiento reducido OK');
  }
}
module.exports=verify;

async function run(){
  const {spawn}=require('node:child_process');
  const {once}=require('node:events');
  const {chromium}=require('playwright');
  const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','localhost','-p','31848'],{
    cwd:web,windowsHide:true,env:{...process.env,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_API_BASE:'http://localhost:31846'},
    stdio:['ignore','pipe','inherit']
  });
  let browser;
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Next no respondió')),30000);
      server.once('exit',()=>{clearTimeout(timer);reject(Error('Next no pudo iniciar'));});
      server.stdout.on('data',chunk=>{if(chunk.toString().includes('Ready in')){clearTimeout(timer);resolve();}});
    });
    browser=await chromium.launch({executablePath:process.env.CUIDARTE_TEST_CHROME,headless:true});
    const context=await browser.newContext({locale:'es-AR',hasTouch:true,serviceWorkers:'block',viewport:{width:1440,height:960}});
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const people=Array.from({length:8},(_,i)=>({nombreApellido:'PERFIL DE PRUEBA '+(i+1),profesion:['Enfermería','Acompañamiento terapéutico','Kinesiología'][i%3],
      fotoUrl:[undefined,'/uploads/error.jpg','/uploads/test.jpg'][i]}));
    let count=people.length;
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin) return route.continue();
      if(url.origin!=='http://localhost:31846') return route.abort();
      const headers={'Access-Control-Allow-Origin':origin};
      if(url.pathname==='/api/profesionales/publicos') return route.fulfill({headers,json:people.slice(0,count)});
      if(url.pathname==='/uploads/test.jpg') return route.fulfill({headers,path:path.join(web,'public','isologoSinFondo.png')});
      return route.fulfill({status:404,headers});
    });
    await page.goto(origin);
    await page.locator('#team-rail').waitFor();
    await verify(page,process.env.CUIDARTE_TEST_PDF_DIR);
    count=1;
    await page.reload();
    await page.locator('#team-rail').waitFor();
    assert.equal(await page.locator('.team article').count(),1);
    assert.equal(await page.locator('.team button').count(),0);
    assert.deepEqual(errors,[]);
    console.log('CAM-046 · un perfil estático, sin controles ni errores de página');
  } finally {
    await browser?.close();
    if(server.pid && server.exitCode===null){
      const end=once(server,'exit');
      server.kill();
      await end;
    }
  }
}
if(require.main===module) run().catch(error=>{console.error(error);process.exitCode=1;});
