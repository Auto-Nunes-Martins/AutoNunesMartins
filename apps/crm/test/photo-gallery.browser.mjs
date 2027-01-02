// Hydrate the real photo draft. Images and vehicle state are local fixtures.
// No vehicle is created and each page uses an isolated browser context.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
let directory, vite, server, browser, origin;
before(async () => {
  const cache = path.join(appRoot, '.svelte-kit');
  await mkdir(cache, { recursive: true });
  directory = await mkdtemp(path.join(cache, 'photo-gallery-browser-'));
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  const shell = await readFile(path.join(appRoot,'src/routes/+layout.svelte'),'utf8');
  const toastStyles = shell.match(/<style>([\s\S]*?)<\/style>/)[1];
  await write(
    'App.svelte',
    `<script>
import {onMount} from 'svelte';
import VehiclePhotoDraft from '$review/VehiclePhotoDraft.svelte';
import {preparePhoto,readyPhoto} from '$lib/photos/photoPreparation';
import {Toaster,toast} from 'svelte-sonner';
import {vehicleSavedFeedback} from '$review/vehicleSaveFeedback';
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="gray"/></svg>');
let currentTheme=$state('dark');
let photos=$state(Array.from({length:12},(_,i)=>({path:'photo-'+i,url:image}))),selected=$state([]);
const persisted=photos.map(p=>p.path);
onMount(()=>{window.preparePhoto=preparePhoto;window.readyPhoto=readyPhoto;window.clearPhotos=()=>{photos=[];selected=[];};window.photoState=()=>photos.map(p=>({path:p.path,ready:!!p.preparedFile,error:p.preparationError,size:p.preparedFile?.size,type:p.preparedFile?.type}));window.waitPhotos=()=>Promise.all(photos.filter(p=>p.file).map(readyPhoto));window.showPreparedSaved=()=>vehicleSavedFeedback({vehicleId:"test-vehicle",title:"Fotografia guardada",brand:"Teste",model:"HEIC",year:2026,detail:"Pré-visualização preparada",photo:photos.find(p=>p.preparedFile)});window.setTheme=value=>{currentTheme=value;document.documentElement.dataset.theme=value;};window.photoOrder=()=>photos.map(p=>p.path);window.allPhotos=()=>selected;window.showSaved=(width,height)=>vehicleSavedFeedback({vehicleId:"test-vehicle",title:"Viatura adicionada ao CRM",brand:"Marca de demonstração",model:"ModeloComUmNomeMuitoCompridoSemEspaços".repeat(3),year:2026,detail:"A viatura e todas as fotografias foram guardadas com sucesso. ".repeat(3),photo:{url:"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><rect width="100%" height="100%" fill="teal"/></svg>')}});window.dismissSaved=()=>toast.dismiss();});
</script>
<main style="max-width:1100px;margin:auto;padding-top:180px;padding-bottom:1600px">
<form id="photo-form"></form><VehiclePhotoDraft bind:photos bind:selected {persisted} persistedCoverPath="photo-0" form="photo-form"/>
</main><Toaster theme={currentTheme} position="bottom-right" closeButton richColors duration={4500} expand visibleToasts={5}/><style>${toastStyles}</style>`,
  );
  await write(
    'client.js',
    `import './review.css';import '../../test/fixtures/brand.ts';import {hydrate} from 'svelte';import App from './App.svelte';hydrate(App,{target:document.querySelector('#app')});window.reviewReady=true;`,
  );
  await write(
    'ssr.js',
    `import {render} from 'svelte/server';import App from './App.svelte';export function html(){return render(App).body;}`,
  );
  await write('paths.js', "export const base='';");
  server = createHttpServer(async (request, response) => {
    if (request.url === '/') {
      try {
        const module = await vite.ssrLoadModule('/ssr.js');
        const html = await vite.transformIndexHtml(
          '/',
          `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app">${module.html()}</div><script type="module" src="/client.js"></script></body></html>`,
        );
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.end(html);
      } catch (error) {
        response.writeHead(500);
        response.end(String(error));
      }
    } else vite.middlewares(request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  vite = await createServer({
    configFile: false,
    root: directory,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    ssr: {noExternal:["svelte-sonner","lucide-svelte"]},
    resolve: {
      alias: [
        { find: '$review', replacement: path.join(appRoot, 'src/lib/components/vehicle') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$lib', replacement: path.join(appRoot, 'src/lib') },
      ],
    },
    server: {
      hmr: { server, host: '127.0.0.1', clientPort: Number(new URL(origin).port) },
      middlewareMode: true,
      fs: {
        allow: [
          path.resolve(appRoot, '../..'),
          await realpath(path.resolve(appRoot, '../../node_modules')),
        ],
      },
    },
    optimizeDeps: { entries: ['client.js'], include: ['heic-to/next'] },
    logLevel: 'error',
  });
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL }
      : {}),
  });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (
    directory &&
    path.dirname(directory) === path.join(appRoot, '.svelte-kit') &&
    path.basename(directory).startsWith('photo-gallery-browser-')
  )
    await rm(directory, { recursive: true, force: true });
});

for (const width of [1366,390]) for (const theme of ['light','dark'])
test(`whole photo card drag, scroll and saved toast ${width}px ${theme}`,{timeout:90000},async()=>{
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(30000);page.on('pageerror',error=>errors.push(error.message));
  const cards=()=>page.locator('.photo-grid > .photo-card');
  try {
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await page.goto(origin);await page.waitForFunction(()=>window.allPhotos?.().length===12);
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    assert.equal(await page.locator('.drag-handle').count(),0);
    assert.equal(await page.getByRole('checkbox').count(),0);
    const count = page.locator('.photo-draft .meta-count');
    await count.filter({hasText:'12 / 20'}).waitFor();
    assert.equal(await count.evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
    const wheel=async target=>{
      await target.scrollIntoViewIfNeeded();await target.hover();const before=await page.evaluate(()=>scrollY);
      await page.mouse.wheel(0,230);await page.waitForTimeout(250);
      assert.ok(await page.evaluate(()=>scrollY)>before,'wheel scrolls page over photo/control');
    };
    await wheel(cards().first().locator('img'));
    await wheel(page.getByRole('button',{name:'Eliminar fotografia 3',exact:true}));
    await wheel(cards().nth(1).locator('.photo-footer'));
    const help=page.getByText('Como funciona a publicação?',{exact:true});
    const motion = await help.evaluate(el => getComputedStyle(el.parentElement, '::details-content').transitionDuration);
    assert.match(motion, /0\.12s/);
    await wheel(help);await help.click();await wheel(page.locator('.publication-help p'));await help.click();
    if(width===390){
      const image=cards().first().locator('img');await image.scrollIntoViewIfNeeded();
      const box=await image.boundingBox(),before=await page.evaluate(()=>scrollY),order=await page.evaluate(()=>window.photoOrder());
      const cdp=await context.newCDPSession(page),x=box.x+box.width/2,y=box.y+box.height/2;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*18}]});await page.waitForTimeout(25);}
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(250);
      assert.ok(await page.evaluate(()=>scrollY)>before,'touch swipe scrolls instead of dragging');
      assert.deepEqual(await page.evaluate(()=>window.photoOrder()),order);
    }
    await cards().first().scrollIntoViewIfNeeded();await cards().first().focus();
    await page.keyboard.press('Space');await page.keyboard.press('ArrowRight');await page.keyboard.press('Space');await page.waitForTimeout(250);
    assert.deepEqual((await page.evaluate(()=>window.photoOrder())).slice(0,2),['photo-1','photo-0']);
    // Image and body both initiate drag. Sample the real clone while moving, not only after drop.
    for(const region of ['.photo-media img','.photo-footer']){
      await cards().first().scrollIntoViewIfNeeded();
      const original=await cards().first().boundingBox(),image=await cards().first().locator('.photo-media').boundingBox();
      const a=await cards().first().locator(region).boundingBox(),b=await cards().nth(1).boundingBox();if(region==='.photo-footer')a.height=8;
      const before=await page.evaluate(()=>window.photoOrder());
      await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
      await page.mouse.move(a.x+a.width/2+10,a.y+a.height/2,{steps:3});
      await page.locator('#dnd-action-dragged-el').waitFor();
      for(const fraction of [.4,.7,1]){
        await page.mouse.move(a.x+(b.x+b.width/2-a.x)*fraction,a.y+(b.y+b.height/2-a.y)*fraction,{steps:8});await page.waitForTimeout(180);
        const clone=await page.locator('#dnd-action-dragged-el').boundingBox(),media=await page.locator('#dnd-action-dragged-el .photo-media').boundingBox();
        assert.ok(Math.abs(clone.width-original.width)<1&&Math.abs(clone.height-original.height)<1,'drag clone keeps original dimensions');
        assert.ok(Math.abs(media.height-image.height)<1,'drag image keeps its frame');
      }
      await page.screenshot({path:path.join(appRoot,'.svelte-kit',`photo-drag-${width}-${theme}.png`)});
      await page.mouse.up();await page.waitForTimeout(350);
      assert.deepEqual((await page.evaluate(()=>window.photoOrder())).slice(0,2),[before[1],before[0]]);
    }
    if(width===390){
      // Deliberate long press starts whole-card touch drag, while the earlier quick swipe did not.
      await cards().first().scrollIntoViewIfNeeded();
      const a=await cards().first().locator('img').boundingBox(),b=await cards().nth(1).boundingBox();
      const before=await page.evaluate(()=>window.photoOrder()),cdp=await context.newCDPSession(page);
      const x=a.x+a.width/2,y=a.y+a.height/2;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await page.waitForTimeout(420);
      await page.locator('#dnd-action-dragged-el').waitFor();
      for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(b.x+b.width/2-x)*i/10,y:y+(b.y+b.height/2-y)*i/10}]});await page.waitForTimeout(45);}
      await page.waitForTimeout(200);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(350);
      assert.deepEqual((await page.evaluate(()=>window.photoOrder())).slice(0,2),[before[1],before[0]]);
    }
    await page.getByRole('button',{name:'Definir fotografia 3 como principal',exact:true}).click();
    assert.equal((await page.evaluate(()=>window.photoOrder()))[0],'photo-2');
    await page.getByRole('button',{name:'Eliminar fotografia 2',exact:true}).click();assert.equal(await cards().count(),11);
    await page.locator('input[type=file]').setInputFiles({name:'added.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC','base64')});
    await page.waitForFunction(()=>window.allPhotos().length===12);await page.waitForFunction(()=>{const photo=window.photoState().at(-1);return photo.ready||photo.error;});await page.waitForTimeout(400);
    const boxes=await cards().evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}));
    for(const a of boxes) assert.ok(a.width >= 90 && a.height >= 90, 'thumbnails retain space for touch controls');
    for (const card of await cards().all()) {
      assert.ok(await card.evaluate(node => {
        const area = node.getBoundingClientRect();
        return [...node.querySelectorAll('button')].filter(control=>control.offsetWidth).every(control=>{
          const rect = control.getBoundingClientRect();
          return rect.left >= area.left && rect.right <= area.right + .1 && rect.top >= area.top && rect.bottom <= area.bottom + .1;
        });
      }), 'all controls remain inside the photo');
    }
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(Math.min(a.right,b.right)-Math.max(a.x,b.x)<=1||Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)<=1,'cards do not overlap');}
    await cards().first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(appRoot,'.svelte-kit',`photo-cards-${width}-${theme}.png`)});
    for(const dimensions of [[4000,700],[700,4000]]){
      await page.evaluate(([w,h])=>window.showSaved(w,h),dimensions);
      await page.locator('.vehicle-success img').waitFor();await page.waitForTimeout(400);
      const savedToast = page.locator('.vehicle-success');
      assert.equal(await savedToast.getAttribute('data-tone'), 'success');
      assert.equal(await savedToast.locator('.copy p').evaluate(label => getComputedStyle(label).fontWeight), '700');
      const statusColors = await savedToast.locator('strong, .copy p, .copy small, .status-surface-icon').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
      assert.equal(new Set(statusColors).size, 3, 'confirmation, vehicle and supporting text have distinct emphasis');
      const bounds=await page.locator('.vehicle-success').evaluate(root=>{
        const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
        return {root:box(root),frame:box(root.querySelector('.vehicle-image')),image:box(root.querySelector('img')),badge:box(root.querySelector('.status-surface-icon')),copy:box(root.querySelector('.copy')),title:box(root.querySelector('.saved-title')),titleCopy:box(root.querySelector('.vehicle-link > span:first-child'))};
      });
      for(const child of [bounds.image,bounds.frame,bounds.copy])assert.ok(child.x>=bounds.root.x&&child.right<=bounds.root.right+1&&child.y>=bounds.root.y&&child.bottom<=bounds.root.bottom+1,'toast image and text stay inside card '+JSON.stringify(bounds));
      assert.ok(bounds.image.right<=bounds.frame.right+1&&bounds.image.bottom<=bounds.frame.bottom+1,'image stays in thumbnail frame');
      assert.ok(bounds.frame.right < bounds.copy.x, 'vehicle details sit beside the thumbnail');
      assert.ok(bounds.title.bottom < bounds.frame.y && bounds.title.x === bounds.frame.x, 'the toast title sits above the thumbnail');
      assert.ok(bounds.badge.right < bounds.titleCopy.x &&
        bounds.badge.bottom < bounds.frame.y, 'the success badge precedes the heading above the thumbnail');
      const cardLink = savedToast.getByRole('link', { name: /Abrir ficha da viatura no CRM/ });
      assert.equal(await cardLink.getAttribute('href'), '/viaturas/test-vehicle');
      assert.ok(await cardLink.evaluate(link => {
        const photo = link.closest('.vehicle-success').querySelector('.vehicle-image').getBoundingClientRect();
        return document.elementFromPoint(photo.left + photo.width / 2, photo.top + photo.height / 2) === link;
      }), 'the thumbnail opens the CRM card link');
      assert.ok(bounds.root.right<=width&&bounds.root.x>=0,'toast stays inside viewport');
      assert.equal(bounds.root.width, width === 1366 ? 488 : width - 32, 'the larger toast uses the available width');
      await page.screenshot({path:path.join(appRoot,'.svelte-kit',`vehicle-toast-${width}-${theme}.png`)});
      if(width===1366&&theme==='light'&&dimensions[0]===700){await page.mouse.move(0,0);await page.locator('.vehicle-success').waitFor({state:'detached',timeout:8500});}
      else{await savedToast.getByRole('button',{name:'Fechar notificação'}).click();await page.locator('.vehicle-success').waitFor({state:'detached'});}
    }
    assert.deepEqual(errors,[]);
  }catch(error){await page.screenshot({path:path.join(appRoot,'.svelte-kit',`photo-failure-${width}-${theme}.png`)});throw error;}
  finally{await context.close();}
});


test('local preparation: real JPEG, large dimensions, queue, cancellation and failed input', {timeout:90000}, async()=>{
  const context=await browser.newContext(); const page=await context.newPage();
  try {
    await page.goto(origin); await page.waitForFunction(()=>window.preparePhoto);
    const jpeg=await readFile(path.resolve(appRoot,'../website/static/images/about/auto-nunes-martins-fachada-v2-1024.jpg'));
    const result=await page.evaluate(async bytes=>{
      const file=new File([new Uint8Array(bytes)],'real.jpg',{type:'image/jpeg'});
      let active=0,max=0,created=0;
      const NativeWorker=window.Worker;
      window.Worker=class extends NativeWorker {constructor(...args){super(...args);active++;created++;max=Math.max(max,active);const terminate=this.terminate.bind(this);this.terminate=()=>{active--;terminate();};}};
      const outputs=await Promise.all([window.preparePhoto(file),window.preparePhoto(file),window.preparePhoto(file)]);
      const unchanged=(await outputs[0].arrayBuffer()).byteLength===bytes.length && new Uint8Array(await outputs[0].arrayBuffer()).every((v,i)=>v===bytes[i]);
      const controller=new AbortController();
      const cancelled=window.preparePhoto(file,controller.signal).catch(e=>e.name);controller.abort();
      const error=await window.preparePhoto(new File(['broken'],'broken.jpg',{type:'image/jpeg'})).catch(e=>e.message);
      const after=await window.preparePhoto(file);
      const limit=await window.preparePhoto(new File([new Uint8Array(50*1024*1024+1)],'large.jpg',{type:'image/jpeg'})).catch(e=>e.message);
      const padding=new Uint8Array(26*1024*1024-file.size);
      const pair=await Promise.all([1,2].map(i=>window.preparePhoto(new File([file,padding],'26MB-'+i+'.jpg',{type:'image/jpeg'}))));
      const pairSizes=pair.map(file=>file.size);
      window.Worker=NativeWorker;
      return {unchanged,max,created,active,cancelled:await cancelled,error,after:after.size,limit,pairSizes};
    },[...jpeg]);
    assert.equal(result.unchanged,true); assert.equal(result.max,1);assert.equal(result.active,0);
    assert.equal(result.cancelled,'AbortError');assert.match(result.error,/inválida/);assert.match(result.limit,/50 MB/);assert.ok(result.after>0);assert.equal(result.pairSizes.length,2);assert.ok(result.pairSizes.every(size=>size>0&&size<=20*1024*1024),'limits apply per photograph, not to selection total');
    const sharp=(await import('sharp')).default;
    const large=await sharp({create:{width:6000,height:5000,channels:3,background:'#a04020'}}).withMetadata({orientation:6}).jpeg().toBuffer();
    const oversized=await sharp({create:{width:7200,height:7200,channels:3,background:'#a04020'}}).jpeg().toBuffer();
    const reduced=await page.evaluate(async({large,oversized})=>{
      const output=await window.preparePhoto(new File([new Uint8Array(large)],'30MP.jpg',{type:'image/jpeg'}));
      const image=await createImageBitmap(output);const pixels=image.width*image.height,width=image.width,height=image.height;image.close();
      const error=await window.preparePhoto(new File([new Uint8Array(oversized)],'52MP.jpg',{type:'image/jpeg'})).catch(e=>e.message);
      return {pixels,width,height,size:output.size,type:output.type,error,hasExif:new TextDecoder().decode(await output.arrayBuffer()).includes('Exif\0\0')};
    },{large:[...large],oversized:[...oversized]});
    assert.ok(reduced.pixels<=24_000_000);assert.ok(reduced.width<reduced.height,'EXIF rotation preserved');assert.equal(reduced.hasExif,false);assert.ok(reduced.size<=20*1024*1024);assert.equal(reduced.type,'image/jpeg');assert.match(reduced.error,/50 megapíxeis/);
  } finally {await context.close();}
});

test('a HEIC converter download error is explained and a second attempt can load the converter', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let blockConverter = true;
  const converterResponses = [];
  try {
    await page.route(/heic-to_next\.js|heic-to\/dist\/next\/heic-to\.js/, async route => {
      converterResponses.push(blockConverter ? 'blocked' : 'allowed');
      if (blockConverter) await route.abort();
      else await route.continue();
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.preparePhoto);
    const prepareInvalidHeic = () => page.evaluate(() =>
      window.preparePhoto(new File(['invalid fixture'], 'test.heic', { type: 'image/heic' }))
        .then(() => null, error => error.message),
    );
    assert.match(await prepareInvalidHeic(), /Não foi possível carregar o conversor HEIC\/HEIF/);
    assert.ok(converterResponses.includes('blocked'));
    blockConverter = false;
    assert.match(await prepareInvalidHeic(), /Não foi possível abrir esta fotografia HEIC\/HEIF/);
    assert.ok(converterResponses.includes('allowed'));
  } finally {
    await context.close();
  }
});

// HEIC_TEST_FILE: local HEIC fixture, e.g. libheif examples/example.heic from its upstream repository.
test('real HEIC fallback prepares a browser-decodable JPEG without an upload', {timeout:90000,skip:!process.env.HEIC_TEST_FILE},async()=>{
  const context=await browser.newContext();const page=await context.newPage();let uploads=0;
  try {
    await page.route('**/*',route=>{if(route.request().method()==='POST')uploads++;return route.continue();});
    await page.goto(origin);await page.waitForFunction(()=>window.preparePhoto);
    await page.locator('input[type=file]').setInputFiles(process.env.HEIC_TEST_FILE);
    await page.waitForFunction(()=>window.photoState().at(-1)?.ready,undefined,{timeout:60000});
    await page.locator('.preparation-status').waitFor({state:'hidden'});
    const photo=(await page.evaluate(()=>window.photoState())).at(-1);
    assert.equal(photo.ready,true);assert.equal(photo.type,'image/jpeg');assert.ok(photo.size<20*1024*1024);assert.equal(uploads,0);
    await page.evaluate(()=>window.waitPhotos());assert.equal(uploads,0);
    await page.locator('.photo-pending').scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(appRoot,'.svelte-kit','photo-heic-ready.png')});
    await page.evaluate(()=>window.showPreparedSaved());await page.waitForFunction(()=>document.querySelector('.vehicle-success img')?.naturalWidth>0);
    await page.evaluate(()=>window.dismissSaved());
  }finally{await context.close();}
});


for (const width of [1366, 390]) test(`one new photograph appears as soon as it is ready at ${width}px`, async () => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: width === 390 ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.preparePhoto);
    await page.route('**/*photoPreparation.worker*', async route => {
      if (new URL(route.request().url()).searchParams.has('worker_file')) await gate;
      await route.continue();
    });
    const jpeg = await readFile(path.resolve(appRoot, '../website/static/images/about/auto-nunes-martins-fachada-v2-1024.jpg'));
    await page.locator('input[type=file]').setInputFiles({ name: 'only-one.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    const card = page.locator('.photo-card').last();
    await card.locator('[data-photo-loading]').waitFor();
    assert.equal(await card.locator('[data-photo-loading] .skel').count(), 1);
    assert.equal(await card.locator('[data-photo-loading] svg').count(), 0);
    if (width === 1366) {
      // The decoded card must be revealed even if its mounted image's load event is missed.
      await page.evaluate(() => document.addEventListener('load', event => {
        if (event.target instanceof HTMLImageElement && event.target.closest('.photo-card') && event.target.src.startsWith('blob:'))
          event.stopImmediatePropagation();
      }, true));
    }
    const pending = await card.boundingBox();
    release();
    await page.waitForFunction(() => window.photoState().at(-1)?.ready);
    await card.locator('.photo-pending').waitFor();
    await card.locator('[data-photo-loading]').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => {
      const image = document.querySelectorAll('.photo-card img');
      const latest = image[image.length - 1];
      return latest?.complete && latest.naturalWidth > 0 && latest.src.startsWith('blob:');
    });
    const shown = await card.boundingBox();
    assert.equal(shown.width, pending.width);
    assert.equal(shown.height, pending.height);
    assert.equal(await page.locator('.photo-card').count(), 13);
  } finally {
    release();
    await context.close();
  }
});

test('removing pending photos cancels work; errors can retry and a new batch respects the 20-photo limit', {timeout:60000},async()=>{
  const context=await browser.newContext(),page=await context.newPage();let release,workerRequests=0;
  const gate=new Promise(resolve=>release=resolve);
  try{
    await page.goto(origin);await page.waitForFunction(()=>window.preparePhoto);
    await page.route('**/*photoPreparation.worker*',async route=>{if(new URL(route.request().url()).searchParams.has('worker_file')){workerRequests++;await gate;}return route.continue();});
    const jpeg=await readFile(path.resolve(appRoot,'../website/static/images/about/auto-nunes-martins-fachada-v2-1024.jpg'));
    const input=page.locator('input[type=file]');
    await input.setInputFiles([{name:'pending-one.jpg',mimeType:'image/jpeg',buffer:jpeg},{name:'pending-two.jpg',mimeType:'image/jpeg',buffer:jpeg}]);
    await page.locator('.photo-card [data-photo-loading]').last().waitFor();
    assert.equal(await page.locator('.photo-card [data-photo-loading]').count(),2);
    assert.equal(await page.locator('.photo-media[aria-busy="true"] img').count(),0);
    assert.equal(await page.locator('.photo-draft progress, .photo-notice, .preparation-status').count(),0);
    await page.getByRole('button',{name:'Eliminar fotografia 14',exact:true}).click();
    await page.getByRole('button',{name:'Eliminar fotografia 13',exact:true}).click();release();
    await page.waitForFunction(()=>window.photoState().length===12);assert.equal(await page.locator('.preparation-status').count(),0);
    await input.setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('not a photo')});
    await page.getByRole('button',{name:'Tentar novamente',exact:true}).waitFor();const before=workerRequests;
    await page.getByRole('button',{name:'Tentar novamente',exact:true}).click();
    await page.waitForFunction(()=>window.photoState().at(-1)?.error);assert.ok(workerRequests>before);
    await page.locator('.preparation-error').getByRole('button',{name:'Remover',exact:true}).click();
    await page.evaluate(()=>window.clearPhotos());
    await input.setInputFiles(Array.from({length:21},(_,i)=>({name:'batch-'+i+'.jpg',mimeType:'image/jpeg',buffer:jpeg})));
    await page.waitForFunction(()=>window.photoState().length===20&&window.photoState().every(photo=>photo.ready),undefined,{timeout:30000});
    await page.locator('.preparation-status').waitFor({state:'hidden'});
    assert.equal((await page.evaluate(()=>window.photoState())).length,20);assert.equal(await input.isDisabled(),true);
    await page.locator('.organize-panel .photo-capacity').getByText(/Ficou uma fotografia por adicionar/).waitFor();
    assert.equal(await page.locator('.notice-reasons').count(), 0);
    await page.setViewportSize({width:390,height:844});await page.locator('.photo-capacity').scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const badge = page.locator('.photo-pending').first();
    await badge.scrollIntoViewIfNeeded();
    const relativePosition = () => badge.evaluate(node => {
      const photo = node.closest('.photo-media').getBoundingClientRect();
      const label = node.getBoundingClientRect();
      return { x: label.x - photo.x, y: label.y - photo.y };
    });
    const badgePosition = await relativePosition();
    await page.evaluate(() => window.scrollBy({top:80,behavior:'instant'}));
    assert.deepEqual(await relativePosition(), badgePosition);
    await page.screenshot({path:path.join(appRoot,'.svelte-kit','photo-preparation-mobile.png')});
  }finally{release?.();await context.close();}
});
