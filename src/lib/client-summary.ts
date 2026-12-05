import {scheduled,type Data,today} from "./model";
import {orderDeliveries} from "./deliveries";
export function clientSummary(data:Data,clientId:string,month:string,now=today()) {
 const charges=scheduled(data,month).filter(e=>e.clientId===clientId&&e.type==="income"&&e.dueDate.startsWith(month));
 const tasks=data.tasks.filter(t=>!t.archived&&t.clientId===clientId);
 const sum=(items:typeof charges)=>items.reduce((n,e)=>n+e.amount,0);
 return {charges,confirmed:sum(charges.filter(e=>Boolean(e.paidDate))),open:sum(charges.filter(e=>!e.paidDate)),overdue:sum(charges.filter(e=>!e.paidDate&&e.dueDate<now)),tasks:tasks.filter(t=>t.status!=="done").sort(orderDeliveries),completed:tasks.filter(t=>t.status==="done").length};
}
