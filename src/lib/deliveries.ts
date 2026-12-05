
import type {Task} from "./model";
export type DeliveryScope="all"|"today"|"overdue"|"unplanned";
export function matchesDeliveryScope(task:Task,scope:DeliveryScope,date:string):boolean {
 if(scope==="all")return true;
 if(task.status==="done")return false;
 if(scope==="unplanned")return !task.dueDate;
 if(scope==="today")return task.dueDate===date;
 return Boolean(task.dueDate&&task.dueDate<date);
}
export function orderDeliveries(a:Task,b:Task){
 return (a.dueDate||"9999").localeCompare(b.dueDate||"9999")||a.title.localeCompare(b.title,"pt-BR");
}
