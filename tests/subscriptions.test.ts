import {test} from "node:test";
import assert from "node:assert/strict";
import {nextRenewal,subscriptionWindow} from "../src/lib/subscriptions";
import {emptyData,type Subscription} from "../src/lib/model";
const base:Subscription={id:"s",name:"Software",amount:12000,frequency:"monthly",renewalDate:"2024-01-31"};
test("renovacao mensal preserva dia original apos fevereiro e inclui hoje",()=>{
 assert.equal(nextRenewal(base,"2026-02-01"),"2026-02-28");
 assert.equal(nextRenewal(base,"2026-02-28"),"2026-02-28");
 assert.equal(nextRenewal(base,"2026-03-01"),"2026-03-31");
 assert.equal(nextRenewal({...base,renewalDate:"2027-01-31"},"2026-03-01"),"2027-01-31");
});
test("renovacao anual respeita bissextos e fontes pausadas",()=>{
 const annual={...base,frequency:"yearly" as const,renewalDate:"2024-02-29"};
 assert.equal(nextRenewal(annual,"2026-03-01"),"2027-02-28");
 assert.equal(nextRenewal(annual,"2028-02-01"),"2028-02-29");
 assert.equal(nextRenewal({...base,active:false}),null);
 assert.equal(nextRenewal({...base,archived:true}),null);
});
test("janela de 30 dias soma cobrancas, exclui confirmadas, arquivadas e fontes pausadas",()=>{
 const data=emptyData();data.subscriptions=[{...base,renewalDate:"2026-01-01"}];
 const window=subscriptionWindow(data,"2026-02-01");
 assert.equal(window.until,"2026-03-02");assert.equal(window.total,24000);assert.equal(window.entries.length,2);
 data.entries=[{id:"paid",title:"Software",type:"expense",subscriptionId:"s",amount:12000,dueDate:"2026-02-01",paidDate:"2026-02-01"}];
 assert.equal(subscriptionWindow(data,"2026-02-01").total,12000);
 data.entries[0].archived=true;
 assert.equal(subscriptionWindow(data,"2026-02-01").total,12000);
 data.subscriptions[0].active=false;
 assert.equal(subscriptionWindow(data,"2026-02-01").total,0);
});

test("janela entre janeiro e marco inclui fevereiro",()=>{const data=emptyData();data.subscriptions=[{...base,renewalDate:"2026-01-01"}];const result=subscriptionWindow(data,"2026-01-31");assert.equal(result.until,"2026-03-01");assert.deepEqual(result.entries.map(e=>e.dueDate),["2026-02-01","2026-03-01"]);});
