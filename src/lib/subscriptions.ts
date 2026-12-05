import {onDay, shiftMonth, scheduled, today, type Subscription, type Data} from "./model";
export function nextRenewal(subscription: Subscription, now = today()): string | null {
 if(subscription.archived || subscription.active === false) return null;
 if(subscription.renewalDate >= now) return subscription.renewalDate;
 const day=Number(subscription.renewalDate.slice(8));
 if(subscription.frequency === "monthly") {
  const date=onDay(now.slice(0,7),day);
  return date >= now ? date : onDay(shiftMonth(now.slice(0,7),1),day);
 }
 const month=now.slice(0,4)+subscription.renewalDate.slice(4,7);
 const date=onDay(month,day);
 return date >= now ? date : onDay(String(Number(now.slice(0,4))+1)+subscription.renewalDate.slice(4,7),day);
}
export function subscriptionWindow(data: Data, now=today()) {
 const end=new Date(now+"T12:00:00Z"); end.setUTCDate(end.getUTCDate()+29);
 const until=end.toISOString().slice(0,10);
 const months: string[]=[];
 for(let month=now.slice(0,7);month<=until.slice(0,7);month=shiftMonth(month,1)) months.push(month);
 const active=new Set(data.subscriptions.filter(s=>!s.archived&&s.active!==false).map(s=>s.id));
 const entries=months.flatMap(month=>scheduled(data,month).filter(e=> e.subscriptionId && active.has(e.subscriptionId) && e.type==="expense" && !e.paidDate && e.dueDate.startsWith(month) && e.dueDate>=now && e.dueDate<=until));
 return {until,entries,total:entries.reduce((sum,e)=>sum+e.amount,0)};
}
