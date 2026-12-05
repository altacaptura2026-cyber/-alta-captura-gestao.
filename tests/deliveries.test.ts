
import {test} from "node:test";
import assert from "node:assert/strict";
import {matchesDeliveryScope,orderDeliveries} from "../src/lib/deliveries";
const task={id:"a",title:"Campanha",status:"todo" as const,dueDate:"2026-10-12"};
test("entrega atrasada nao e confundida com entrega de hoje",()=>{
 assert.equal(matchesDeliveryScope(task,"overdue","2026-10-13"),true);
 assert.equal(matchesDeliveryScope(task,"today","2026-10-13"),false);
 assert.equal(matchesDeliveryScope({...task,dueDate:"2026-10-13"},"today","2026-10-13"),true);
});
test("entregas concluidas saem dos filtros de atencao mas permanecem em Todas",()=>{
 const done={...task,status:"done" as const};
 assert.equal(matchesDeliveryScope(done,"overdue","2026-10-13"),false);
 assert.equal(matchesDeliveryScope(done,"all","2026-10-13"),true);
 assert.equal(matchesDeliveryScope({...done,dueDate:undefined},"unplanned","2026-10-13"),false);
});
test("sem prazo continua sendo uma entrega valida",()=>{
 assert.equal(matchesDeliveryScope({...task,dueDate:undefined},"unplanned","2026-10-13"),true);
 assert.equal(matchesDeliveryScope({...task,dueDate:undefined},"overdue","2026-10-13"),false);
});
test("prazo mais proximo precede entregas sem prazo e nao altera a colecao original",()=>{
 const tasks=[{...task,id:"b",dueDate:undefined},{...task,id:"c",dueDate:"2026-10-14"},task];
 const sorted=[...tasks].sort(orderDeliveries);
 assert.deepEqual(sorted.map(t=>t.id),["a","c","b"]);
 assert.deepEqual(tasks.map(t=>t.id),["b","c","a"]);
});
