export type Delivery={quote_id:number;recipient:string;phone:string;destination:string;courier:string;tracking_reference:string;share_tracking:boolean;updated_at:string;dispatched_at:string|null;delivered_at:string|null};
export type DeliveryDraft=Pick<Delivery,"recipient"|"phone"|"destination"|"courier"|"tracking_reference"|"share_tracking">;
export function validDelivery(d:DeliveryDraft){
 const inRange=(s:string,min:number,max:number)=>s.trim().length>=min&&s.trim().length<=max;
 return inRange(d.recipient,2,120)&&/^[+0-9 ()-]{9,24}$/.test(d.phone.trim())&&/^\d{9,15}$/.test(d.phone.replace(/\D/g,""))&&inRange(d.destination,3,300)&&inRange(d.courier,2,100)&&inRange(d.tracking_reference,d.share_tracking?3:0,80);
}
export function paymentState(total:number,paid:number){
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(paid)||total<=0||paid<0||paid>total)throw Error("Invalid recorded order balance.");
 return paid===0?"Unpaid":paid===total?"Paid in full":"Part payment recorded";
}
