const {test,expect}=require('@playwright/test');
test('navigation and layout',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(page.locator('h1')).toContainText('VAZ');for(const button of await page.locator('nav button').all()){await button.click();await expect(page.locator('#panel')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBeTruthy()}expect(errors).toEqual([])});
test('core diagnostics',async({page})=>{await page.goto('/');await page.getByText('Диагностика расчётного ядра',{exact:true}).click();await page.getByRole('button',{name:'Запустить контрольные тесты'}).click();await expect(page.getByText('Пройдено: 9 / 9')).toBeVisible()});
test('garage persistence',async({page})=>{await page.goto('/');await page.getByRole('button',{name:'Гараж',exact:true}).click();await page.getByPlaceholder('Название автомобиля').fill('Test VAZ');await page.getByRole('button',{name:'Сохранить новый автомобиль'}).click();await expect(page.getByText('Test VAZ',{exact:true})).toBeVisible();await page.reload();await page.getByRole('button',{name:'Гараж',exact:true}).click();await expect(page.getByText('Test VAZ',{exact:true})).toBeVisible();page.on('dialog',d=>d.accept());await page.getByRole('button',{name:'Загрузить',exact:true}).click();await expect(page.getByText('Загружено: Test VAZ')).toBeVisible();await page.getByRole('button',{name:'Удалить',exact:true}).click();await expect(page.getByText('Test VAZ',{exact:true})).toHaveCount(0)});
test('offline reload',async({page,context})=>{await page.goto('/');await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBeTruthy();await context.setOffline(true);try{await page.reload();await expect(page.locator('h1')).toContainText('VAZ');await page.getByRole('button',{name:'Гараж',exact:true}).click();await expect(page.getByRole('heading',{name:'Мой гараж'})).toBeVisible()}finally{await context.setOffline(false)}});

test('offline with stopped origin',async({page})=>{
 const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
 const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.slice(1);if(!['index.html','sw.js','manifest.webmanifest','icon.svg'].includes(name)){res.writeHead(404);res.end();return}const types={'index.html':'text/html','sw.js':'application/javascript','manifest.webmanifest':'application/manifest+json','icon.svg':'image/svg+xml'};res.setHeader('Content-Type',types[name]);res.end(fs.readFileSync(path.resolve(name)))});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 try{await page.goto(url);await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBeTruthy();expect(await page.evaluate(async()=>!!(await caches.match(new URL('index.html',location.href).href)))).toBeTruthy();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});await page.reload();await expect(page.locator('h1')).toContainText('VAZ');await page.getByRole('button',{name:'Гараж',exact:true}).click();await expect(page.getByRole('heading',{name:'Мой гараж'})).toBeVisible()}finally{if(server.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}}
});

test('JSON backup round trip and invalid import',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Гараж',exact:true}).click();
 await page.getByPlaceholder('Название автомобиля').fill('Backup VAZ');await page.getByRole('button',{name:'Сохранить новый автомобиль'}).click();
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Резервная копия JSON'}).click();const download=await downloadPromise;
 const raw=require('node:fs').readFileSync(await download.path());const backup=JSON.parse(raw);expect(backup.format).toBe('vaz-garage');expect(backup.vehicles).toHaveLength(1);
 const input=page.locator('input[type=file]');await input.setInputFiles({name:'backup.json',mimeType:'application/json',buffer:raw});await expect(page.getByText('Добавлено профилей: 1')).toBeVisible();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('vaz-garage-v1')));expect(saved).toHaveLength(2);expect(saved[1].data).toEqual(backup.vehicles[0].data);expect(saved[1].id).not.toBe(saved[0].id);
 await input.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...backup,version:999}))});await expect(page.getByText('Несовместимый файл гаража')).toBeVisible();expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('vaz-garage-v1')))).toEqual(saved);
});
test('technical print report',async({page,browserName},testInfo)=>{
 await page.addInitScript(()=>{window.print=()=>{window.__printCalled=true}});await page.goto('/');await page.getByRole('button',{name:'Гараж',exact:true}).click();await page.getByPlaceholder('Название автомобиля').fill('Report VAZ');await page.getByRole('button',{name:'Отчёт / PDF',exact:true}).click();
 expect(await page.evaluate(()=>window.__printCalled)).toBe(true);const report=page.locator('#printReport');await expect(report).toContainText('Report VAZ');await expect(report).toContainText('Топливная система');await expect(report).toContainText('Классика — передняя ось');await expect(report).toContainText('Нива — задняя ось');expect(await report.locator('table').count()).toBeGreaterThan(5);await page.emulateMedia({media:'print'});await expect(report).toBeVisible();
 if(browserName==='chromium'){const pdf=await page.pdf({format:'A4',printBackground:true});expect(pdf.subarray(0,5).toString()).toBe('%PDF-');await testInfo.attach('technical-report',{body:pdf,contentType:'application/pdf'})}
});

test('engineering reference and boundary cases',async({page})=>{
 await page.goto('/');
 const results=await page.evaluate(()=>{
 const out=[];const check=(name,a,b,t=1e-6)=>out.push({name,pass:Number.isNaN(b)?Number.isNaN(a):Number.isFinite(a)&&Math.abs(a-b)<=t,actual:String(a),expected:String(b)});
 const engine={cyl:4,b:80,s:80,r:144,h:210,p:26,ch:40,pv:0,gb:80,gt:1,target:0,n:6000};
 for(const [b,s,cyl] of [[76,66,4],[79,80,4],[82,80,4],[83,88,4],[82,75.6,4],[80,80,1],[80,80,6]])check('volume '+[b,s,cyl],modules[0].calc({...engine,b,s,cyl})[0][1],Math.PI*b*b*s*cyl/4000);
 for(const n of [0,1000,3000,6000,8000])check('piston speed '+n,modules[0].calc({...engine,n})[4][1],n*0.16/60);
 for(const cyl of [0,-1,2.5])check('invalid cylinder count '+cyl,modules[0].calc({...engine,cyl})[0][1],NaN);
 check('zero deck',modules[0].calc(engine)[3][1],0);check('compression',modules[0].calc(engine)[1][1],1+128*Math.PI/(40+1.6*Math.PI));check('invalid chamber',modules[0].calc({...engine,ch:0})[1][1],NaN);
 for(const a of [0,30,60,90,120,150]){const theta=a*Math.PI/180;const e=40*(1+Math.cos(theta))+144-Math.sqrt(144**2-(40*Math.sin(theta))**2);check('DCR '+a,dcrCalc(11,80,144,a)[0],1+e/8)}
 for(const x of [[1,80,144,0],[11,0,144,0],[11,80,40,0],[11,80,144,-1],[11,80,144,180]])check('invalid DCR '+x,dcrCalc(...x)[0],NaN);
 const tr={w:155,a:65,d:14,f:4.1,n:6000,transfer:1,g1:3.667,g2:2.1,g3:1.361,g4:1,g5:.82};
 for(const n of [0,3000,6000])for(const i of [1,2,3,4,5])check('speed '+n+'/'+i,modules[1].calc({...tr,n})[i-1][1],Math.PI*.5571*n*60/1000/(4.1*tr['g'+i]));
 check('four speed count',modules[1].calc({...tr,g5:0}).length,4);
 const ax={t:1365,e:29,z:40,w:5,n:6,a:55,s:0};for(const s of [0,10,30,60]){const v=suspensionCalc({...ax,s});check('track '+s,v.track,1398+2*s);check('ET '+s,v.et,40-s)}
 const fuel={power:150,count:4,q:192,p:3,rail:3,boost:0,duty:80,bsfc:330,density:.745,pump:90,reserve:25,mode:'ref'};
 for(const boost of [0,1,2]){check('reference pressure '+boost,fuelCalc({...fuel,boost}).dp,3);check('reference injector '+boost,fuelCalc({...fuel,boost}).q,192)}
 check('fixed pressure',fuelCalc({...fuel,mode:'fixed',boost:2}).q,192/Math.sqrt(3));check('pump reserve',fuelCalc(fuel).pumpNeed,150/1.35962*330/.745/1000*1.25);
 return out;
 });expect(results.length).toBeGreaterThanOrEqual(50);expect(results.filter(x=>!x.pass)).toEqual([]);
});

test('invalid inputs and complete garage restoration',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(()=>{
 const e={...states[0]},t={...states[1]},f={...fuel},a={...suspension[0]};
 const checks=[Number.isNaN(modules[0].calc({...e,b:-80})[0][1]),Number.isNaN(modules[0].calc({...e,s:0})[2][1]),Number.isNaN(modules[0].calc({...e,n:-1})[4][1]),Number.isNaN(modules[1].calc({...t,f:0})[0][1]),Number.isNaN(modules[1].calc({...t,g1:-1})[0][1]),Number.isNaN(fuelCalc({...f,density:0}).flow),Number.isNaN(fuelCalc({...f,duty:101}).q),Number.isNaN(fuelCalc({...f,mode:'fixed',boost:f.rail}).q),Number.isNaN(suspensionCalc({...a,s:-1}).track)];
 const before=garageSnapshot();states[0].b=83;states[1].f=4.44;fuel.power=175;transExtra.torque=190;suspension[0].s=30;const saved=garageSnapshot();garageRestore(before);garageRestore(saved);checks.push(JSON.stringify(garageSnapshot())===JSON.stringify(saved));return checks;
 });expect(result).toEqual(Array(10).fill(true));
});

test('service worker update preserves garage and offline launch',async({page})=>{
 const http=require('node:http'),fs=require('node:fs');let version=1;
 const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.split('?')[0].slice(1);const types={'index.html':'text/html','sw.js':'application/javascript','manifest.webmanifest':'application/manifest+json','icon.svg':'image/svg+xml'};if(!types[name]){res.writeHead(404);res.end();return}let body=fs.readFileSync(name,'utf8');if(name==='sw.js')body=body.replace(/const CACHE="[^"]+"/,'const CACHE="vaz-lab-update-test-'+version+'"');if(name==='index.html')body=body.replace('</head>','<meta name="test-version" content="'+version+'"></head>');res.setHeader('Content-Type',types[name]);res.setHeader('Cache-Control','no-store');res.end(body)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port+'/';
 try{await page.goto(url);await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBeTruthy();await page.getByRole('button',{name:'Гараж',exact:true}).click();await page.getByPlaceholder('Название автомобиля').fill('Upgrade VAZ');await page.getByRole('button',{name:'Сохранить новый автомобиль'}).click();const saved=await page.evaluate(()=>localStorage.getItem('vaz-garage-v1'));expect(saved).toBeTruthy();
 version=2;await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});await expect.poll(()=>page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r.waiting||((await caches.keys()).includes('vaz-lab-update-test-2')&&!(await caches.keys()).includes('vaz-lab-update-test-1'))})).toBeTruthy();
 const context=page.context(),next=await context.newPage();await page.close();await next.goto(url);await expect.poll(()=>next.evaluate(async()=>{const k=await caches.keys();return k.includes('vaz-lab-update-test-2')&&!k.includes('vaz-lab-update-test-1')})).toBeTruthy();await next.reload();await expect(next.locator('meta[name=test-version]')).toHaveAttribute('content','2');expect(await next.evaluate(()=>localStorage.getItem('vaz-garage-v1'))).toBe(saved);
 await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});await next.reload();await next.getByRole('button',{name:'Гараж',exact:true}).click();await expect(next.getByText('Upgrade VAZ',{exact:true})).toBeVisible();expect(await next.evaluate(()=>localStorage.getItem('vaz-garage-v1'))).toBe(saved);
 }finally{if(server.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}}
});
