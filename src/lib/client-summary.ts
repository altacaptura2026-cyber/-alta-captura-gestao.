import {scheduled,type Data,today,paidSoFar,remaining} from "./model";
import {orderDeliveries} from "./deliveries";
export function clientSummary(data:Data,clientId:string,month:string,now=today()) {
 const charges=scheduled(data,month).filter(e=>e.clientId===clientId&&e.type==="income"&&e.dueDate.startsWith(month));
 const tasks=data.tasks.filter(t=>!t.archived&&t.clientId===clientId);
 return {charges,confirmed:charges.reduce((n,e)=>n+paidSoFar(e),0),open:charges.filter(e=>!e.paidDate).reduce((n,e)=>n+remaining(e),0),overdue:charges.filter(e=>!e.paidDate&&e.dueDate<now).reduce((n,e)=>n+remaining(e),0),tasks:tasks.filter(t=>t.status!=="done").sort(orderDeliveries),completed:tasks.filter(t=>t.status==="done").length};
}
