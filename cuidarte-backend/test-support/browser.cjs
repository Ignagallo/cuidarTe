// Optional integration check. Only the temporary API and the locally built UI are reachable.
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');

const origin = 'http://localhost:31848';
const widths = [1920, 1440, 1280, 1024, 768, 390, 360];
const output = process.env.CUIDARTE_TEST_PDF_DIR;
const screens = [
  ['clientes', 'Nuevo cliente'], ['profesionales', 'Nuevo profesional'], ['servicios', 'Nuevo servicio'],
  ['usuarios', 'Nuevo usuario'], ['informes', 'Nuevo informe'],
  ['pendientes', 'Registrar pago'], ['registrados', 'Ver cobro'], ['caja', 'Registrar egreso'], ['historial', 'Ver detalle']
];

module.exports = async function checkInBrowser(server, ids, samples) {
  assert.equal(process.env.APP_ENV, 'test');
  assert.equal(server.address().address, '127.0.0.1');
  assert.notEqual(server.address().port, 31846);
  const web = path.resolve(__dirname, '../../cuidarte-web');
  const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', 'localhost', '-p', '31848'], {
    cwd: web, windowsHide: true, env: {...process.env, NODE_ENV:'production', NEXT_TELEMETRY_DISABLED:'1',
      NEXT_PUBLIC_API_BASE:'http://localhost:31846'}, stdio: ['ignore', 'pipe', 'inherit']
  });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Next no respondió')), 30000);
      next.once('exit', () => { clearTimeout(timer); reject(Error('Next no pudo iniciar')); });
      next.stdout.on('data', chunk => { if (chunk.toString().includes('Ready in')) { clearTimeout(timer); resolve(); } });
    });
    browser = await chromium.launch({ executablePath: process.env.CUIDARTE_TEST_CHROME, headless: true });
    const publicationOnly = process.env.CUIDARTE_PUBLICACION_QA === '1';
    if (!publicationOnly) await require('./landing.cjs')(browser,origin,output,widths);
    if(process.env.CUIDARTE_LANDING_ONLY==='1') return;
    const context = await browser.newContext({ locale:'es-AR', timezoneId:'America/Argentina/La_Rioja', serviceWorkers:'block' });
    const failures = [];
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => failures.push(e.message));
    let delayRequest = '';
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === origin) return route.continue();
      if (url.origin !== 'http://localhost:31846') return route.abort();
      try {
        if (delayRequest && url.pathname.endsWith(delayRequest)) await page.waitForTimeout(500);
        const response = await route.fetch({
          url: 'http://127.0.0.1:' + server.address().port + url.pathname + url.search,
          headers: await req.allHeaders(), maxRedirects: 0
        });
        if (response.status() >= 400 && !url.pathname.startsWith('/uploads/')) failures.push(url.pathname + ' ' + response.status());
        await route.fulfill({response});
      } catch {
        if (!page.isClosed()) failures.push('Error de transporte ' + url.pathname);
      }
    });
    const button = name => page.getByRole('button', {name, exact:true}).first();
    const dialog = page.getByRole('dialog').last();
    const resize = async width => {
      await page.setViewportSize({width, height: width < 700 ? 820 : 1000});
      await page.waitForTimeout(90);
    };
    async function shot(label,width) {
      const overflow = await page.evaluate(() => [...document.querySelectorAll('html,main,[role="dialog"],[aria-label="Calendario mensual"]')]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map(el => el.nodeName + ' ' + el.scrollWidth + '/' + el.clientWidth));
      if (overflow.length) failures.push([label,width,...overflow].join(' '));
      if (output && [360,1440].includes(width)) {
        await page.screenshot({path:path.join(output, 'stage3-' + label + '-' + width + '.jpg'), quality:80, animations:'disabled'});
      }
    }
    const matrix = async label => {
      for (const width of widths) { await resize(width); await shot(label,width); }
    };
    await page.goto(origin + '/login');
    await page.locator('[type=email]').fill('owner@example.test');
    await page.locator('[type=password]').fill('Contraseña temporal 1');
    delayRequest = '/login';
    await page.locator('button[type=submit]').click();
    assert.ok(await page.locator('button[type=submit]').isDisabled());
    await page.waitForURL(origin + '/admin');
    delayRequest = '';
    await page.locator('[aria-current=date]').waitFor();
    if (publicationOnly) {
      const toggle = dialog.getByRole('switch',{name:'Mostrar en la página principal'});
      for (const publish of [true,false]) {
        await resize(publish ? 1440 : 360);
        await page.goto(origin+'/admin/profesionales');
        await button('Editar').click();
        assert.equal(await toggle.isChecked(), !publish);
        await toggle.focus();
        await page.keyboard.press('Space');
        assert.equal(await toggle.isChecked(),publish);
        await page.waitForTimeout(250);
        await shot('publicacion',publish ? 1440 : 360);
        const saving = page.waitForRequest(req=>req.method()==='PUT' && req.url().includes('/api/profesionales/'));
        await button('Guardar cambios').click();
        assert.deepEqual(Object.keys((await saving).postDataJSON()).sort(),['publicarPerfil','versionPerfil']);
        await dialog.waitFor({state:'hidden'});
        if(publish) await page.getByText('Visible en portada',{exact:true}).waitFor();
        await page.goto(origin+'/#profesionales');
        if (publish) {
          await page.locator('.team article h3').filter({hasText:/Perfil profesional/i}).waitFor();
          assert.equal(await page.locator('.team article').count(),1);
        } else {
          await page.locator('.home-team-empty [role=status]').filter({hasText:/Cuidadores/}).waitFor();
          assert.equal(await page.locator('.team article').count(),0);
        }
      }
      assert.deepEqual(failures,[]);
      return;
    }
    const category = page.locator('[title="Enfermería domiciliaria: 2"]').first();
    await category.waitFor();
    const linkList = container => container.locator('nav[aria-label="Navegación administrativa"] a').evaluateAll(links=>links.map(a=>a.getAttribute('href')));
    const desktop = page.locator('aside').first();
    const menu = page.locator('#mobile-admin-menu');
    const links = await linkList(desktop);
    assert.equal(links.length,8);
    assert.deepEqual(links,await linkList(menu));
    await matrix('inicio');
    for (const width of widths) {
      await resize(width);
      const mobile = width < 1024;
      const open = button(mobile ? 'Abrir menú' : 'Abrir barra lateral');
      await open.click();
      await page.waitForTimeout(mobile ? 520 : 340);
      assert.equal(await (mobile ? menu : desktop).locator('a[aria-current=page]').count(),1);
      await shot('menu',width);
      if (mobile) {
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Abrir menú');
      } else await button('Cerrar barra lateral').click();
    }
    await page.waitForTimeout(550);
    for (const direction of ['Mes siguiente','Mes anterior']) {
      await button(direction).click();
      await category.waitFor();
      await category.click();
      await dialog.waitFor();
      const displayed = await dialog.getByText('Ver servicio',{exact:true}).evaluateAll(a=>a.map(link=>new URL(link.href).searchParams.get('servicio')));
      assert.deepEqual(displayed.sort(), [...ids].sort());
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      await category.waitFor();
    }
    await button('Día').click();
    await button('Día siguiente').click();
    await button('Día anterior').click();
    await button('Mes').click();
    await category.waitFor();
    for (const [name, action] of screens) {
      const finance = ['pendientes','registrados','caja','historial'].includes(name);
      await page.goto(origin + '/admin/' + (finance ? 'finanzas?vista=' : '') + name);
      await page.waitForLoadState('networkidle');
      await button(action).waitFor();
      await matrix(name);
      if (name === 'registrados') {
        const services = page.getByLabel('Servicio contratado', {exact:true});
        assert.ok(await services.locator('option').count() > 1);
      }
      if (name === 'servicios') {
        assert.equal(await page.getByLabel('Filtrar servicios por estado').inputValue(),'activo');
        await button('Ver').click();
        await dialog.waitFor();
        await shot('detalle',360);
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
      }
      const trigger = button(action);
      await trigger.hover();
      await page.waitForTimeout(180);
      assert.ok(await trigger.evaluate(el=>el.matches(':hover')));
      await trigger.focus();
      assert.ok(await trigger.evaluate(el=>el===document.activeElement));
      if (name==='clientes') {
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        assert.ok(await trigger.evaluate(el=>el.matches(':focus-visible') && getComputedStyle(el).outlineStyle!=='none'));
        await trigger.hover();
        await page.mouse.down();
        assert.ok(await trigger.evaluate(el=>el.matches(':active')));
        await page.mouse.move(2,2);
        await page.mouse.up();
      }
      if (name==='pendientes') delayRequest = '/coberturas';
      await trigger.click();
      if (name==='pendientes') {
        await page.locator('button[aria-busy=true]:disabled').first().waitFor();
        delayRequest='';
      }
      await dialog.waitFor();
      await matrix(name+'-form');
      if (name==='registrados') {
        assert.equal(await dialog.locator('li').count(), 1);
        assert.equal(await dialog.locator('input[name=monto]').count(), 0);
      }
      if (name==='historial') {
        await dialog.getByText('Imprimir',{exact:true}).waitFor();
        for (const [action,ext] of [['PDF','.pdf'],['Excel','.xlsx']]) {
          const downloaded = page.waitForEvent('download');
          await dialog.getByRole('button',{name:action,exact:true}).click();
          const file = await downloaded;
          assert.ok(file.suggestedFilename().endsWith(ext));
          assert.equal(await file.failure(),null);
          await file.delete();
        }
      }
      if (name==='usuarios') {
        const email = dialog.locator('[type=email]');
        assert.equal(await email.inputValue(),'');
        assert.equal(await dialog.locator('[type=password]').getAttribute('autocomplete'),'new-password');
        await email.fill('test@example.test');
        page.once('dialog',event=>event.accept());
        await button('Cancelar').click();
        const confirm = page.getByRole('button',{name:/descartar|salir sin guardar/i}).last();
        if (await confirm.isVisible()) await confirm.click();
        await dialog.waitFor({state:'hidden'});
        await trigger.click();
        assert.equal(await email.inputValue(),'');
      }
      console.log('Navegador verificado',name);
    }
    await page.goto(origin+'/admin/finanzas?vista=pendientes&servicio='+ids[0]);
    await button('Registrar pago').click();
    await button('Completar saldo').click();
    await dialog.locator('[name=medio]').selectOption('Transferencia');
    const receipt = page.waitForResponse(r=>r.url().endsWith('/'+ids[0]+'/pagos') && r.request().method()==='POST');
    await button('Registrar cobro').click();
    assert.equal((await receipt).status(),200);
    await dialog.getByText('Caja ',{exact:false}).first().waitFor();
    assert.equal(await dialog.locator('input[name=monto]').count(),0);
    const refreshed = page.waitForResponse(r => r.url().includes('/finanzas/pagos?') && r.url().includes(ids[0]));
    await page.keyboard.press('Escape');
    assert.equal((await (await refreshed).json()).items.length,0);
    await page.getByText('No hay registros para los filtros seleccionados.').waitFor();
    assert.equal(await button('Registrar pago').count(),0);
    await button('Pagos registrados').click();
    const filtered = page.waitForResponse(r=>r.url().includes('/finanzas/pagos?') && r.url().includes(ids[0]) && r.url().includes('registrados'));
    await page.getByLabel('Servicio contratado',{exact:true}).selectOption(ids[0]);
    assert.equal((await (await filtered).json()).items.length,1);
    await button('Ver cobro').waitFor();
    assert.equal(await page.getByRole('button',{name:'Ver cobro',exact:true}).count(),1);
    for(const [index,id] of samples.entries()){
      await page.goto(origin+'/admin/servicios?servicio='+id);
      await button('Cancelar').click();
      await dialog.getByLabel('Motivo de cancelación').fill('Cancelación de prueba');
      const radios=dialog.getByRole('radio');
      assert.equal(await radios.count(),2);
      assert.equal(await dialog.locator('input:checked').count(),0);
      await radios.nth(index).check();
      if(index) await dialog.getByLabel('Usar el mismo motivo',{exact:false}).check();
      assert.ok(await button('Confirmar cancelación').isDisabled());
      await dialog.getByLabel(/Revisé los datos/).check();
      if(index) await matrix('cancelacion');
      const cancelled=page.waitForResponse(r=>r.request().method()==='DELETE' && r.url().endsWith('/'+id));
      await button('Confirmar cancelación').click();
      assert.equal((await cancelled).status(),200);
      await dialog.waitFor({state:'hidden'});
      if(!index) {
        await page.goto(origin+'/admin/finanzas?vista=pendientes&servicio='+id);
        await button('Anular saldo').click();
        await dialog.getByLabel('Motivo de anulación').fill('Saldo duplicado');
        assert.ok(await button('Confirmar anulación').isDisabled());
        await dialog.getByLabel(/Revisé los datos/).check();
        await matrix('anulacion');
        await button('Confirmar anulación').click();
        await dialog.waitFor({state:'hidden'});
        await page.getByText('No hay registros para los filtros seleccionados.').waitFor();
      }
    }
    await button('Ver').waitFor();
    await page.goto(origin+'/admin/finanzas?vista=anulaciones');
    await page.getByText('Saldo duplicado',{exact:true}).first().waitFor();
    await matrix('historial-anulaciones');
    // Open the shared editor from the service and publish a minimal synthetic report.
    await page.goto(origin + '/admin/servicios?servicio='+ids[0]+'&accion=ver');
    await dialog.getByRole('link',{name:'Crear informe'}).click();
    await dialog.getByText('Guardar borrador').waitFor();
    await dialog.locator('option[value="'+ids[0]+'"]').waitFor({state:'attached'});
    assert.equal(await dialog.locator('select').nth(1).inputValue(),ids[0]);
    assert.ok(await dialog.locator('select').first().inputValue());
    assert.ok(await dialog.getByLabel(/Profesional responsable/).inputValue());
    await dialog.getByLabel('Título',{exact:true}).fill('Informe de navegación');
    await button('Agregar bloque').click();
    await dialog.getByLabel('Contenido del bloque 1').fill('Revisión sintética de la prestación.');
    await button('Guardar borrador').click();
    page.once('dialog',event=>event.accept());
    await button('Publicar').click();
    await button('Rectificar').waitFor();
    await page.waitForLoadState('networkidle');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await button('Abrir menú').click();
    await menu.getByRole('link',{name:'Clientes',exact:true}).click();
    await button('Nuevo cliente').waitFor();
    if (await menu.getAttribute('role')) await page.waitForFunction(()=>!document.querySelector('#mobile-admin-menu').hasAttribute('role'));
    await page.locator('tbody tr').filter({hasText:/Perfil cliente/i}).getByRole('button',{name:'Ficha',exact:true}).click();
    const createReport=dialog.getByRole('link',{name:'Crear informe'});
    const clientId=new URL(await createReport.getAttribute('href'),origin).searchParams.get('cliente');
    await createReport.click();
    await dialog.locator('option[value="'+clientId+'"]').waitFor({state:'attached'});
    assert.equal(await dialog.locator('select').first().inputValue(),clientId);
    page.once('dialog',event=>event.accept());
    await button('Cancelar').click();
    await dialog.waitFor({state:'hidden'});
    await button('Abrir menú').click();
    await menu.getByRole('button',{name:'Cerrar sesión'}).click();
    await page.waitForURL(origin+'/login');
    assert.equal((await context.cookies()).filter(cookie=>cookie.name==='token').length,0);
    for (const [account,role] of [['customer','cliente'],['professional','profesional'],['admin','admin']]) {
      await context.clearCookies();
      await page.goto(origin+'/login');
      await page.locator('[type=email]').fill(account+'@example.test');
      await page.locator('[type=password]').fill('Contraseña temporal 1');
      await page.locator('button[type=submit]').click();
      await page.waitForURL(origin+'/'+role);
      if(role==='admin'){
        await button('Abrir menú').click();
        assert.equal(await menu.locator('a[href="/admin/auditoria"]').count(),0);
        await page.goto(origin+'/panel');
        await page.waitForURL(origin+'/admin');
        await page.locator('[aria-current=date]').waitFor();
        continue;
      }
      await page.getByText('Informe de navegación',{exact:true}).first().waitFor();
      assert.equal(await button('Nuevo informe').count(),role==='profesional'?1:0);
      await page.locator('tbody tr').filter({hasText:'Informe de navegación'}).getByRole('button',{name:'Ver informe'}).click();
      await dialog.getByText('Revisión sintética de la prestación.').waitFor();
      assert.equal(await dialog.getByRole('button',{name:'Rectificar'}).count(),0);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      const visits=page.getByRole('list',{name:'Prestaciones del perfil'}).locator('li').filter({hasText:'Enfermería domiciliaria'});
      assert.equal(await visits.count(),2);
      for (const text of await visits.allTextContents()) assert.match(text,/01\/01\/2024/);
      await page.evaluate(()=>window.scrollTo(0,0));
      await matrix('portal-'+role);
      await button('Cerrar sesión').click();
      await page.waitForURL(origin+'/login');
    }
    assert.deepEqual(failures,[]);
  } finally {
    await browser?.close();
    if (next.pid && next.exitCode === null) {
      const exit = once(next, 'exit');
      next.kill();
      await exit;
    }
  }
};
