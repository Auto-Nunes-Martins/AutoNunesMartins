// Real public pages and all contact form consumers; every POST is intercepted.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';

const readiness = JSON.parse(readFileSync('src/lib/publicationReadiness.json', 'utf8'));
const pending = (fields) => fields.filter(field => !field.value?.trim()).length;
import {spawn} from 'node:child_process';
import {chromium,expect,webkit} from '@playwright/test';
import sharp from 'sharp';
const vehicle={slug:'contact-test-aaaaaaaaaaaa',brand:'Marca',model:'Modelo',year:2023,fuel:'GASOLINE',mileage:20000,price:'20000.00',currency:'EUR',description:'Viatura fictícia.',transmission:'MANUAL',availability:'AVAILABLE',photos:[]};
let backendPosts=0;
const backend=createServer((req,res)=>{if(req.method!=='GET'){backendPosts++;res.writeHead(500);res.end();return;}const url=new URL(req.url,'http://fixture');res.setHeader('content-type','application/json');const range={min:null,max:null};res.end(JSON.stringify(url.pathname.endsWith('/homepage-highlights')?{configured:true,items:[]}:url.pathname.endsWith('/brands')?[]:url.pathname.endsWith('/related')?[]:url.pathname.endsWith('/vehicles')?{items:[vehicle],total:1,page:1,pageSize:30,totalPages:1,facets:{brands:[],models:[],fuels:[],transmissions:[],year:range,mileage:range,price:range}}:vehicle));});
await new Promise(r=>backend.listen(0,'127.0.0.1',r));const api=`http://127.0.0.1:${backend.address().port}`;
const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));const origin=`http://127.0.0.1:${port}`;
const serverArgs = ['build/index.js'];
const vite=spawn(process.execPath,serverArgs,{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),ORIGIN:origin,PUBLIC_BACKEND_URL:api,INTERNAL_BACKEND_URL:api},stdio:'pipe'});let logs='';vite.stdout.on('data',d=>logs+=d);vite.stderr.on('data',d=>logs+=d);let browser;

async function simulateKeyboard(page, field, offsetTop) {
  await field.tap();
  await expect(field).toBeFocused();
  await page.evaluate((top) => {
    const viewport = window.visualViewport;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: 332 },
      offsetTop: { configurable: true, value: top },
    });
    viewport.dispatchEvent(new Event('resize'));
    viewport.dispatchEvent(new Event('scroll'));
  }, offsetTop);
  await expect.poll(() => field.evaluate((input) => {
    const box = input.getBoundingClientRect();
    const panel = input.closest('.contact-panel').getBoundingClientRect();
    const shade = input.closest('dialog').querySelector('.contact-scrim');
    const cover = shade.getBoundingClientRect();
    const top = visualViewport.offsetTop;
    const bottom = top + visualViewport.height;
    return panel.top >= top + 15 && panel.bottom <= bottom - 15 &&
      box.top >= panel.top && box.bottom <= panel.bottom &&
      cover.top <= top && cover.bottom >= bottom && cover.left <= 0 &&
      cover.right >= visualViewport.width &&
      document.elementFromPoint(1, top + 1) === shade &&
      getComputedStyle(shade).backdropFilter.includes('blur');
  })).toBe(true);
}
async function resetViewport(page) {
  await page.evaluate(() => {
    delete visualViewport.height;
    delete visualViewport.offsetTop;
    visualViewport.dispatchEvent(new Event('resize'));
  });
}

try{
  for(let n=0;;n++){try{if((await fetch(origin)).ok)break;}catch{}if(n>150||vite.exitCode!==null)throw Error(logs);await new Promise(r=>setTimeout(r,200));}
  browser=process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch({headless:true,channel:'chrome'});

  if(!process.env.CONTACT_FORMS_ONLY && !process.env.CONTACT_FOCUS_ONLY){
  const legalRoutes=['/informacao-legal','/termos-de-utilizacao','/politica-de-privacidade'];
  for(const [old,target]of [['/cookies-e-preferencias','/politica-de-privacidade#preferencias'],['/resolucao-de-litigios','/informacao-legal#litigios']]){const response=await fetch(origin+old,{redirect:'manual'});assert.equal(response.status,308);assert.equal(response.headers.get('location'),target);assert.ok(!(await response.text()).includes('<title>'));}
  for(const width of [1366,390])for(const theme of ['light','dark']){
    const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce'}),page=await context.newPage(),pageErrors=[];page.setDefaultNavigationTimeout(60000);page.on('pageerror',e=>pageErrors.push(e.message));
    await context.addInitScript(({theme,slug})=>{localStorage.setItem('anm-theme',theme);localStorage.setItem('anm-favorites-v1',JSON.stringify([slug]));localStorage.setItem('anm-comparison-v1',JSON.stringify([slug]));},{theme,slug:vehicle.slug});
    await page.route('https://**/*',route=>route.abort());
    try{
      for(const route of legalRoutes){
        const response=await page.goto(origin+route,{waitUntil:'networkidle'});assert.equal(response.status(),200);const main=page.locator('main.legal-page');await main.getByRole('heading',{level:1}).waitFor();assert.equal(await main.locator('h1').count(),1);assert.equal(await page.locator('link[rel=canonical]').count(),1);assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),origin+route);assert.equal(await page.locator('meta[name=description]').count(),1);assert.match(await page.locator('meta[name=robots]').getAttribute('content'),/noindex/);assert.equal(await main.locator('.legal-navigation [aria-current=page]').getAttribute('href'),route);
        const anchors=await main.locator('a[href^="#"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href').slice(1)));for(const anchor of anchors)assert.equal(await main.locator('[id="'+anchor+'"]').count(),1,'every contents link resolves');
        const footer=page.getByRole('navigation',{name:'Informação legal e direitos'});for(const path of legalRoutes)assert.equal(await footer.locator('a[href="'+path+'"]').count(),1);assert.equal(await footer.locator('a[href="https://www.livroreclamacoes.pt/"]').count(),1);assert.equal(await footer.locator('a[href="/politica-de-privacidade#consentimento"]').count(),1);assert.equal(await footer.locator('a').count(),5);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no page overflow');assert.equal(await page.evaluate(()=>localStorage.getItem('anm-favorites-v1')),JSON.stringify([vehicle.slug]));assert.equal(await page.evaluate(()=>localStorage.getItem('anm-comparison-v1')),JSON.stringify([vehicle.slug]));
        if (route === '/informacao-legal') {
          const corporate = readiness.operator.filter(({id}) => ['legalForm','registration'].includes(id));
          const conditional = main.locator('#operador details');
          const open = corporate.some(field => !!field.value);
          assert.equal(await conditional.evaluate(node => node.open), open);
          assert.equal(await conditional.locator('.pending').count(), pending(corporate));
          for (const field of corporate) {
            assert.equal(await conditional.getByText(field.value || 'Por confirmar', {exact:true}).count(), field.value ? 1 : pending(corporate));
          }
          await conditional.locator('summary').click();
          assert.equal(await conditional.evaluate(node => node.open), !open);
          await conditional.locator('summary').click();
          assert.equal(await conditional.evaluate(node => node.open), open);
          const confirmed = readiness.operator.filter(field => ['legalName','taxId','registeredPostalCode'].includes(field.id));
          for (const field of confirmed) if (field.value) await expect(main.locator('#operador')).toContainText(field.value);
        }
        if (route === '/politica-de-privacidade') {
          const shown = readiness.privacy.filter(({id}) => ['purposes','providers','retention'].includes(id));
          assert.equal(await main.getByText('Por confirmar',{exact:true}).count(),pending(shown));
          for (const field of shown) if (field.value) await expect(main).toContainText(field.value);
          assert.ok(!(await main.innerText()).includes('contactos fictícios'));
          assert.equal(await main.locator('#litigios,#ral').count(),0);
        }
        if(route==='/politica-de-privacidade'){const table=main.getByRole('region',{name:'Armazenamento utilizado pelo site'});await table.focus();if(width===390){await page.keyboard.press('ArrowRight');await page.waitForTimeout(220);assert.ok(await table.evaluate(n=>n.scrollLeft)>0,'scrollable inventory is keyboard accessible');}assert.deepEqual(await main.locator('tbody tr th code').allTextContents(),['anm-site-consent-v1','anm-theme','anm-favorites-v1','anm-comparison-v1','anm-reload-position']);}
        await main.screenshot({path:'.svelte-kit/legal-'+route.slice(1)+'-'+width+'-'+theme+'.png'});
      }
      for(const [old,target]of [['/cookies-e-preferencias#gerir','/politica-de-privacidade#preferencias'],['/resolucao-de-litigios#ral','/informacao-legal#litigios']]){await page.goto(origin+old);assert.equal(page.url(),origin+target);assert.equal(await page.locator('link[rel=canonical]').count(),1);}for(const [canonical,anchors]of [['/politica-de-privacidade',['preferencias','armazenamento','gerir','terceiros','consentimento','escolhas']],['/informacao-legal',['litigios','ral','reclamacoes','livro-de-reclamacoes','resolver']]]){await page.goto(origin+canonical);for(const id of anchors)assert.equal(await page.locator('[id="'+id+'"]').count(),1);}assert.deepEqual(pageErrors,[]);console.log('PASS legal navigation, metadata, anchors, placeholders and unchanged preferences '+width+'px '+theme);
    }finally{await context.close();}
  }
  }
  for(const width of [1366,390])for(const mode of ['dialog','vehicle']){
    const mobile = width === 390;
    const touch = mobile;
    const context=await browser.newContext({viewport:{width,height:950},isMobile:touch,hasTouch:touch,serviceWorkers:'block',reducedMotion:mobile?'reduce':'no-preference'}),page=await context.newPage(),posts=[],errors=[];let reply='success',release;
    await context.addInitScript((origin) => {
      if (location.origin !== origin || window !== window.top) return;
      localStorage.setItem('anm-site-consent-v1', JSON.stringify({
        preferences: false, analytics: false, ads: false, expires: Date.now() + 600000,
      }));
    }, origin);
    page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.request().method()==='GET'?route.continue():route.abort());
    await page.route('**/api/contact',async route=>{posts.push(route.request().postDataJSON());if(reply==='delay')await new Promise(r=>release=r);if(reply==='offline')return route.abort();if(reply==='limited')return route.fulfill({status:429,json:{error:'private provider data'}});if(reply==='unavailable')return route.fulfill({status:503,json:{error:'technical'}});if(reply==='conflict')return route.fulfill({status:409,json:{error:'technical'}});return route.fulfill({status:202,json:{ok:true}});});
    await page.route('https://**/*',route=>route.abort());
    try{
      await page.goto(origin+(mode==='vehicle'?'/viaturas/'+vehicle.slug:'/'));
      await page.waitForLoadState('networkidle');
      let form;
      {
        // Invoke the actual public contact trigger, keeping its vehicle context.
        const trigger=mode==='vehicle'?page.getByRole('button',{name:'Quero conhecer',exact:true}).first():page.locator('#contactos button.action');
        const dialog = page.locator('.contact-dialog');
        const close = dialog.getByRole('button', { name: 'Fechar', exact: true });
        const heading = dialog.getByRole('heading', { level: 2 });
        const name = dialog.locator('[name="name"]');
        const message = dialog.locator('[name="message"]');
        const submit = dialog.locator('[type="submit"]');
        const open = () => mobile ? trigger.tap() : trigger.click();
        await trigger.scrollIntoViewIfNeeded();
        // Playwright may scroll the trigger into view as part of the click.
        const position = trigger.evaluate(el => new Promise(resolve => {
          el.addEventListener('click', () => resolve([scrollY, el.getBoundingClientRect().top]), { capture: true, once: true });
        }));
        await open();
        const [backgroundScroll, triggerTop] = await position;
        await expect(mobile ? heading : name).toBeFocused();
        await expect(heading).toHaveText(mode === 'vehicle' ? 'Pedir informações.' : 'Enviar mensagem.');
        await expect(dialog.locator('select')).toHaveValue(mode === 'vehicle' ? 'Conhecer uma viatura' : 'Informações gerais');
        assert.ok(await dialog.locator('form :is(input:not([tabindex]), select, textarea)').evaluateAll(fields =>
          fields.every(field => parseFloat(getComputedStyle(field).fontSize) >= 16)));
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(backgroundScroll);
        await expect.poll(() => trigger.evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(triggerTop, 0);
        await expect(page.locator('body')).not.toHaveCSS('position', 'fixed');
        if (mobile) {
          await expect(dialog.locator('button:focus, input:focus, select:focus, textarea:focus')).toHaveCount(0);
          await expect(close).toHaveCSS('outline-style', 'none');
          await expect(dialog.locator('.contact-scrim')).toHaveCSS('touch-action', 'none');
          await expect(page.locator('html')).toHaveClass(/contact-scroll-locked/);
          const bodyTop = await page.locator('body').evaluate((body) => body.getBoundingClientRect().top);
          if (browser.browserType().name() === 'chromium') {
            await page.mouse.move(3, 120);
            await page.mouse.wheel(0, 500);
            const touch = await page.context().newCDPSession(page);
            await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 4, y: 400 }] });
            for (const y of [365, 330, 290, 245]) {
              await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 4, y }] });
            }
            await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await touch.detach();
            await expect(dialog).toBeVisible();
          }
          await page.evaluate(() => window.scrollTo(0, 1000));
          await expect.poll(() => page.locator('body').evaluate((body) => body.getBoundingClientRect().top)).toBe(bodyTop);
          await page.keyboard.press('Tab');
          await expect(close).toBeFocused();
          await expect(close).toHaveCSS('outline-style', 'solid');
          await simulateKeyboard(page, name, 54);
          await resetViewport(page);
          await simulateKeyboard(page, message, 138);
          await expect.poll(() => dialog.locator('.contact-panel').evaluate((panel) => panel.scrollTop)).toBeGreaterThan(0);
          await close.tap();
          await resetViewport(page);
          await expect(trigger).toBeFocused();
          await expect.poll(() => page.evaluate(() => scrollY)).toBe(backgroundScroll);
          await open();
          await expect(heading).toBeFocused();
          await page.touchscreen.tap(4, 75);
          await expect(dialog).toBeHidden();
          await expect(trigger).toBeFocused();
          await open();
        }
        await submit.focus();
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(submit).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        if (process.env.CONTACT_FOCUS_ONLY) {
          await expect(page.locator('html')).not.toHaveClass(/contact-scroll-locked/);
          // Reopen further down the same document. A fixed body used to collapse
          // the scroll range here and leave the page behind the dialog blank.
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          const bottom = await page.evaluate(() => scrollY);
          assert.ok(bottom > 0);
          await trigger.evaluate(el => el.click());
          await expect(dialog).toBeVisible();
          await expect.poll(() => page.evaluate(() => scrollY)).toBe(bottom);
          await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeCloseTo(bottom, 0);
          await page.keyboard.press('Escape');
          await expect(dialog).toBeHidden();
          await expect(page.locator('html')).not.toHaveClass(/contact-scroll-locked/);
          await expect.poll(() => page.evaluate(() => scrollY)).toBe(bottom);
          await open();
          await name.fill('Nome de teste');
          await dialog.locator('[name="email"]').fill('teste@example.test');
          await message.fill('Mensagem de teste.');
          await submit.click();
          await expect(dialog.getByText('Pedido enviado.', { exact: true })).toBeVisible();
          assert.equal(posts.length, 1);
          await close.click();
          await expect(trigger).toBeFocused();
          assert.deepEqual(errors, []);
          console.log(`PASS ${browser.browserType().name()} contact dialog focus, scroll and viewport ${mode} ${width}px`);
          posts.length = 0;
        }
        await open();
        form=dialog.locator('form');
      }
      await form.waitFor();await page.waitForFunction(()=>document.querySelector('form.public-contact-form'));
      const notice=form.locator('.contact-privacy'),details=notice.locator('details'),summary=notice.locator('summary');assert.equal(await details.getAttribute('open'),null);assert.equal(await notice.locator('input[type=checkbox]').count(),0);assert.equal(await notice.getByRole('link',{name:'Privacidade e direitos (abre num novo separador)',exact:true}).getAttribute('target'),'_blank');await summary.focus();await page.keyboard.press('Enter');assert.notEqual(await details.getAttribute('open'),null);assert.equal(posts.length,0);assert.equal(await notice.locator('a[href="/politica-de-privacidade#pedidos"]').isVisible(),true);await page.keyboard.press('Enter');assert.equal(await details.getAttribute('open'),null);await notice.screenshot({path:'.svelte-kit/contact-layered-'+mode+'-'+width+'.png'});
      const submit=form.locator('[type=submit]'),toast=page.locator('.contact-toast');
      await page.evaluate(()=>document.fonts.ready);
      const geometry=()=>form.evaluate(n=>{const b=n.getBoundingClientRect();return {width:b.width,height:b.height,containerHeight:(n.closest('dialog')??n).getBoundingClientRect().height,fields:[...n.querySelectorAll('[name=name],[name=email],[name=subject],[name=message]')].map(field=>{const r=field.getBoundingClientRect(),s=getComputedStyle(field);return {top:r.top-b.top,left:r.left-b.left,width:r.width,height:r.height,border:s.borderTopWidth,padding:s.padding};})};});
      const footer=form.locator('.contact-form-footer');
      const footerBoxes=await footer.evaluate(n=>{const a=n.querySelector('.contact-privacy').getBoundingClientRect(),b=n.querySelector('button[type=submit]').getBoundingClientRect();return {width:n.clientWidth,notice:{right:a.right,bottom:a.bottom},button:{x:b.x,y:b.y,height:b.height}};});
      assert.ok(footerBoxes.button.height>=44);
      if(footerBoxes.width>430)assert.ok(footerBoxes.button.x>=footerBoxes.notice.right+10,'desktop privacy sits beside submit');
      else assert.ok(footerBoxes.button.y>=footerBoxes.notice.bottom,'narrow footer keeps privacy readable above submit');
      await notice.getByText('Responsável por confirmar',{exact:true}).waitFor();
      await footer.screenshot({path:`.svelte-kit/contact-footer-${mode}-${width}.png`});
      const checkCentered=async(state)=>{
        const samples=await toast.evaluate(async n=>{
          const samples=[],sample=()=>{
            const r=n.getBoundingClientRect(), dialog=n.closest('.contact-viewport').getBoundingClientRect();
            const body=n.closest('dialog').querySelector('.contact-panel').getBoundingClientRect();
            samples.push({center:r.left+r.width/2, origin:dialog.left+dialog.width/2, clear:r.top>=body.bottom-.5 && r.bottom<=dialog.bottom});
          };
          const originalAnimation=n.style.animation;n.style.animation='none';void n.offsetWidth;n.style.animation=originalAnimation;
          const animations=n.getAnimations();for(const a of animations)a.pause();
          for(const time of [0,60,120]){for(const a of animations)a.currentTime=time;await new Promise(requestAnimationFrame);sample();}
          const dialog=n.closest('dialog');if(dialog){const transform=dialog.style.transform,filter=dialog.style.filter;dialog.style.transform='translate(31px, 8px)';dialog.style.filter='brightness(1)';await new Promise(requestAnimationFrame);sample();dialog.style.transform=transform;dialog.style.filter=filter;}
          for(const a of animations)a.currentTime=60;
          return samples;
        });
        for(const sample of samples)assert.ok(sample.clear && Math.abs(sample.center-sample.origin)<1,`toast center ${mode} ${width}: ${JSON.stringify(samples)}`);
        await page.screenshot({path:`.svelte-kit/contact-${mode}-${width}-${state}-center-animation.png`});
        await toast.evaluate(n=>n.getAnimations().forEach(a=>a.finish()));
      };
      const initialGeometry=await geometry();
      const validationStable=async()=>{const now=await geometry();assert.ok(Math.abs(now.height-initialGeometry.height)<1,'field validation does not change form height');assert.ok(Math.abs(now.containerHeight-initialGeometry.containerHeight)<1,'field validation does not change the outer container height');assert.ok(Math.abs(now.width-initialGeometry.width)<1);for(let i=0;i<now.fields.length;i++){for(const key of ['top','left','width','height'])assert.ok(Math.abs(now.fields[i][key]-initialGeometry.fields[i][key])<1,'validation keeps existing field geometry');assert.equal(now.fields[i].border,initialGeometry.fields[i].border,'no extra field border');assert.equal(now.fields[i].padding,initialGeometry.fields[i].padding);}const slots=await form.locator('.contact-field-error').evaluateAll(nodes=>nodes.filter(n=>n.textContent).map(n=>{const b=n.getBoundingClientRect(),label=n.closest('label'),labels=[...n.closest('form').querySelectorAll('label')].map(el=>el.getBoundingClientRect()).filter(r=>r.top>label.getBoundingClientRect().top+1);return {height:n.clientHeight,scroll:n.scrollHeight,width:n.clientWidth,scrollWidth:n.scrollWidth,color:getComputedStyle(n).color,labelColor:getComputedStyle(label).color,bottom:b.bottom,next:labels.length?Math.min(...labels.map(r=>r.top)):Infinity};}));for(const slot of slots){assert.ok(slot.scroll<=slot.height+1,'one-line slot is not clipped');assert.ok(slot.scrollWidth<=slot.width+1);assert.ok(slot.bottom+4<=slot.next+1,'message does not overlap the next field');assert.notEqual(slot.color,slot.labelColor,'errors are distinct from the label');}};
      await submit.click();assert.equal(posts.length,0);assert.equal(await form.locator('[aria-invalid=true]').count(),2);
      assert.equal(await form.locator('[name=name]').evaluate(n=>n===document.activeElement),true);assert.equal(await toast.count(),0,'local validation stays at the fields');
      await validationStable();
      for(const slot of await form.locator('.contact-field-error').all()){
        if(!(await slot.textContent()))continue;
        const png=await slot.screenshot();const {data,info}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
        const offset=(Math.floor(info.height/2)*info.width+info.width-2)*4,bg=[...data.subarray(offset,offset+3)],fg=await slot.evaluate(el=>getComputedStyle(el).color.match(/[0-9.]+/g).slice(0,3).map(Number));
        const luminance=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        const a=luminance(fg),b=luminance(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        assert.ok(ratio>=4.5,`red error copy remains readable on actual rendered surface: ${ratio}`);
      }await expect(form.locator('[name=name]')).toHaveAccessibleDescription('Indique o seu nome.');assert.equal(await form.getByRole('textbox',{name:'Nome',exact:true}).count(),1);
      await form.locator('[name=email]').fill('nao-e-email');await form.locator('[name=message]').fill('');await form.locator('[name=subject]').evaluate(n=>{n.selectedIndex=-1;n.dispatchEvent(new Event('input',{bubbles:true}));});await submit.click();assert.equal(await form.locator('[aria-invalid=true]').count(),4);assert.equal(posts.length,0);await validationStable();await expect(form.locator('[name=email]')).toHaveAccessibleDescription('Indique um email válido.');
      await form.locator('[aria-invalid=true]').evaluateAll(async nodes=>{await Promise.all(nodes.flatMap(n=>n.getAnimations()).map(animation=>animation.finished.catch(()=>{})));});const invalidBorders=await form.locator('[aria-invalid=true]').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).borderColor));assert.ok(invalidBorders.every(color=>color==='rgb(227, 6, 19)'),'only the existing border changes to red');
      await submit.evaluate(n=>n.focus({preventScroll:true}));await page.screenshot({path:`.svelte-kit/contact-${mode}-${width}-validation.png`});
      await form.locator('[name=name]').fill('Pessoa de teste');await form.locator('[name=email]').fill('invalido');await form.locator('[name=message]').fill('Mensagem fictícia para revisão local.');await submit.click();assert.equal(posts.length,0);assert.equal(await form.locator('[name=email]').evaluate(n=>n===document.activeElement),true);await form.locator('[name=email]').fill('teste@example.test');await form.locator('[name=subject]').selectOption('Marcar uma visita');
      const shape=await form.evaluate(n=>({start:n.getBoundingClientRect().top,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,fields:n.querySelectorAll('input,textarea,select').length}));
      const stable=async()=>{const now=await form.evaluate(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,fields:n.querySelectorAll('input,textarea,select').length}));assert.equal(now.fields,shape.fields);assert.ok(Math.abs((await form.boundingBox()).y-shape.start)<1,'no jumping when the result fits below the panel');assert.ok(Math.abs(now.height-shape.height)<2,'feedback does not grow/shrink the form');assert.ok(Math.abs(now.width-shape.width)<2);assert.equal(await form.locator('[name=name]').isVisible(),true);};
      reply='offline';await submit.click();await toast.getByText('Erro no envio.',{exact:true}).waitFor();assert.equal(await toast.getAttribute('role'),'alert');assert.ok(await toast.evaluate(n=>n.previousElementSibling.matches('.contact-panel') && n.getBoundingClientRect().top >= n.previousElementSibling.getBoundingClientRect().bottom-.5),'feedback never covers scrollable controls');assert.equal(await form.locator('[name=message]').inputValue(),'Mensagem fictícia para revisão local.');const key=posts.at(-1).requestId;assert.equal(posts.at(-1).subject, 'Marcar uma visita');assert.equal((await submit.innerText()).trim(),'Pedir visita');await stable();await checkCentered('error');const errorMaterial=await toast.evaluate(n=>{const s=getComputedStyle(n);return {color:s.backgroundColor.match(/[\d.]+/g).slice(0,3).map(Number),blur:s.backdropFilter};});assert.ok(errorMaterial.color[0]>errorMaterial.color[1]&&errorMaterial.color[0]>errorMaterial.color[2],'red error material');assert.match(errorMaterial.blur,/blur/);
      await toast.evaluate(async n=>{await Promise.all(n.getAnimations().map(animation=>animation.finished.catch(()=>{})));});await page.screenshot({path:`.svelte-kit/contact-${mode}-${width}-error.png`});
      await toast.getByRole('button',{name:'Fechar aviso de envio'}).focus();await page.keyboard.press('Enter');assert.equal(await submit.evaluate(n=>n===document.activeElement),true);assert.equal(await toast.count(),0);
      reply='limited';await submit.click();await toast.getByText(/Há vários pedidos recentes/).waitFor();assert.equal(posts.at(-1).requestId,key);assert.equal(await form.locator('[name=email]').inputValue(),'teste@example.test');await stable();
      reply='unavailable';await submit.click();await toast.getByText(/Não foi possível enviar o pedido/).waitFor();assert.equal(posts.at(-1).requestId,key);await stable();
      reply='delay';await submit.click();await page.waitForFunction(()=>document.querySelector('form[aria-busy=true]'));assert.equal(await submit.getAttribute('aria-busy'),'true');assert.equal(await submit.isDisabled(),true);assert.equal(await submit.locator('.contact-submit-spinner').count(),1);assert.ok((await submit.textContent()).includes('A enviar'));assert.equal(await form.locator('[name=name]').isDisabled(),true);assert.equal(await toast.count(),0);await stable();const count=posts.length;await form.evaluate(form=>{form.dispatchEvent(new SubmitEvent('submit',{cancelable:true}));form.dispatchEvent(new SubmitEvent('submit',{cancelable:true}));});assert.equal(posts.length,count);await page.screenshot({path:`.svelte-kit/contact-${mode}-${width}-loading.png`});release();
      await toast.getByText('Pedido enviado.',{exact:true}).waitFor();assert.equal(posts.at(-1).requestId,key);assert.equal(await toast.getAttribute('role'),'status');assert.equal(await submit.count(),1);assert.equal(await submit.isDisabled(),false);assert.equal(await form.locator('[name=name]').inputValue(),'');assert.equal(await form.locator('[name=email]').inputValue(),'');await stable();await checkCentered('success');assert.equal(await toast.count(),1,'one result notification');
      await toast.evaluate(async n=>{await Promise.all(n.getAnimations().map(animation=>animation.finished.catch(()=>{})));});await page.screenshot({path:`.svelte-kit/contact-${mode}-${width}-success.png`});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      const toastBox=await toast.boundingBox(),submitBox=await submit.boundingBox();assert.ok(submitBox.y+submitBox.height<=toastBox.y||toastBox.y+toastBox.height<=submitBox.y||toastBox.x+toastBox.width<=submitBox.x||toastBox.x>=submitBox.x+submitBox.width,'toast does not cover the submit action');
      assert.ok(Math.abs(toastBox.width - (await form.locator('..').boundingBox()).width) < 2, 'feedback uses the available dialog width');
      const successColor = await toast.evaluate(n => getComputedStyle(n).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number));
      assert.ok(successColor[1] > successColor[0] && successColor[1] > successColor[2], 'green success material');
      {const closeBox=await page.locator('.contact-dialog .dialog-close').boundingBox();assert.ok(toastBox.x+toastBox.width<=closeBox.x||toastBox.y+toastBox.height<=closeBox.y||toastBox.y>=closeBox.y+closeBox.height,'dialog close remains accessible');}
      if (mode === 'dialog' && width === 1366) {
        await page.mouse.move(0, 0);
        await expect(toast).toHaveCount(0, { timeout: 7500 });
      } else {
        await toast.getByRole('button',{name:'Fechar aviso de envio'}).click();assert.equal(await toast.count(),0);
      }
      await form.locator('[name=name]').fill('Outro teste');await form.locator('[name=email]').fill('outro@example.test');await form.locator('[name=message]').fill('Outro pedido fictício.');reply='conflict';await submit.click();await toast.getByText('Não repita o pedido. Contacte-nos por telefone.',{exact:true}).waitFor();assert.equal(await submit.isDisabled(),true);assert.equal(await form.locator('[name=message]').inputValue(),'Outro pedido fictício.');assert.notEqual(posts.at(-1).requestId,key);
      if (mode === 'dialog' && width === 390) {
        await page.mouse.move(0, 0);
        await expect(toast).toHaveCount(0, { timeout: 7500 });
        await expect(form.getByText('Contacte-nos por telefone para confirmar este pedido.')).toBeVisible();
      }
      assert.deepEqual(errors,[]);console.log(`PASS contact toast ${mode} ${width}px; pending, success/error/retry, stable form, inline validation, duplicate guard, no real POST`);
    }catch(error){console.error(logs.slice(-1600));await page.screenshot({path:'.svelte-kit/contact-feedback-failure.png'});throw error;}finally{await context.close();}
  }
  assert.equal(backendPosts,0,'no contact reached even the mock backend');
}finally{await browser?.close();vite.kill();await new Promise(r=>backend.close(r));}
