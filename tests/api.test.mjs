import test from 'node:test';
import assert from 'node:assert/strict';
import { createTemplateClient, filterTemplates } from '../public/js/api.mjs';

const templates=[{id:'one',title:'Отчёт',subject:'Физика',priority:'high',days:3,description:'Лабораторная работа'}];
const ok=()=>({ok:true,status:200,json:async()=>({templates})});

test('успешный запрос: REST URL, JSON и фильтр',async()=>{
  const client=createTemplateClient({fetcher:async(url,options)=>{assert.equal(url,'/api/templates');assert.equal(options.headers.Accept,'application/json');return ok()}});
  const result=await client.getTemplates();assert.deepEqual(result,templates);
  assert.equal(filterTemplates(result,'физика').length,1);assert.deepEqual(filterTemplates(result,'нет совпадений'),[]);
});
test('HTTP 503: ошибка и повторный запрос после восстановления',async()=>{
  let requests=0;const client=createTemplateClient({fetcher:async()=>++requests===1?{ok:false,status:503}:ok()});
  await assert.rejects(client.getTemplates(),/HTTP 503/);assert.deepEqual(await client.getTemplates(),templates);
});
test('ошибка формата JSON',async()=>{
  const client=createTemplateClient({fetcher:async()=>({ok:true,json:async()=>({templates:[{id:'broken'}]})})});
  await assert.rejects(client.getTemplates(),/Некорректный формат/);
});
test('параллельные запросы и кеш: один HTTP-запрос, обновление: два',async()=>{
  let calls=0;const client=createTemplateClient({fetcher:async()=>{calls++;return ok()}});
  await Promise.all([client.getTemplates(),client.getTemplates()]);await client.getTemplates();assert.equal(calls,1);
  await client.getTemplates({force:true});assert.equal(calls,2);
});
