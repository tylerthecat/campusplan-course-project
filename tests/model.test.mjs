import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTask, makeDemoTasks, selectTasks, summarize, fromTemplate } from '../public/js/model.mjs';
import { loadTasks, saveTasks, STORAGE_KEY } from '../public/js/storage.mjs';
import { element, renderTasks } from '../public/js/ui.mjs';

const date = new Date(2026, 11, 27, 12);
const seed = () => makeDemoTasks(date);
const valid = { title:'Отчёт', subject:'Информатика', due:'2026-12-29', priority:'high', status:'todo', description:'Текст' };

test('валидная задача: пробелы удаляются, значения сохраняются', () => {
  const result = validateTask({ ...valid, title:'  Отчёт  ' });
  assert.equal(result.ok, true); assert.deepEqual(result.value, valid);
});
test('некорректный ввод и невозможная дата отклоняются', () => {
  const result = validateTask({ ...valid, title:' ', subject:'А', due:'2026-02-30', priority:'wrong', status:'bad', description:'x'.repeat(501) });
  assert.equal(result.ok,false); assert.equal(result.errors.length,6);
});
test('поиск, фильтрация, сортировка без изменения исходного массива', () => {
  const tasks = seed(); const before = tasks.map(t => t.id);
  assert.deepEqual(selectTasks(tasks,{query:'JAVASCRIPT',status:'progress',priority:'high'}).map(t => t.id),['demo-1']);
  assert.equal(selectTasks(tasks,{sort:'priority'})[0].id,'demo-1');
  assert.deepEqual(selectTasks(tasks,{query:'неизвестный термин'}),[]);
  assert.deepEqual(tasks.map(t => t.id),before);
});
test('статистика четырёх задач и изменение статуса', () => {
  const tasks = seed();
  assert.deepEqual(summarize(tasks,'2026-12-27'),{total:4,active:3,done:1,soon:2,percent:25});
  tasks[0].status = 'done'; assert.equal(summarize(tasks,'2026-12-27').percent,50);
});
test('восстановление записанных задач при повторной инициализации', () => {
  const data = new Map(); const storage = {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const initial = loadTasks(storage,seed); assert.equal(initial.firstRun,true);
  const edited = [...initial.tasks,{...valid,id:'test-1',createdAt:100}];
  assert.equal(saveTasks(storage,edited),true);
  const next = loadTasks(storage,seed); assert.equal(next.firstRun,false); assert.deepEqual(next.tasks,edited);
});
test('повреждённое хранилище и отказ записи обрабатываются', () => {
  const storage = { getItem:k=>k===STORAGE_KEY?'invalid JSON':null, setItem:()=>{throw new Error('quota');} };
  assert.deepEqual(loadTasks(storage).tasks,[]); assert.ok(loadTasks(storage).warning);
  assert.equal(saveTasks(storage,seed()),false);
});
test('шаблон формирует валидную задачу и вычисляет дату', () => {
  const task = fromTemplate({title:'Доклад',subject:'История',priority:'medium',days:4,description:'План'},date);
  assert.equal(task.due,'2026-12-31'); assert.equal(task.status,'todo'); assert.equal(validateTask(task).ok,true);
});
test('пользовательский текст передаётся только в textContent', () => {
  class Node {
    constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.textContent='';}
    append(...children){this.children.push(...children)}
    replaceChildren(...children){this.children=children}
    setAttribute(){}
    set innerHTML(_){throw new Error('Запрещённая вставка HTML')}
  }
  globalThis.document={createElement:tag=>new Node(tag),createDocumentFragment:()=>new Node('fragment')};
  const input='<img src=x onerror=alert(1)>';
  assert.equal(element('p','',input).textContent,input);
  const root=new Node('root'); renderTasks(root,[{...seed()[0],title:input}]);
  assert.equal(root.children[0].children[0].children[1].children[0].textContent,input);
  delete globalThis.document;
});
