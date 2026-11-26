// Only the visible basics are offered to the existing, separately submitted
// consultation form. The caller holds this draft in the current account's memory.
export function planConsultationDraft(plan){
 if(!plan||typeof plan!=='object')throw new TypeError('这份计划暂时无法读取');
 const party=plan.party||{},adults=party.adults??1,children=party.children??0,seniors=party.seniors??0;
 if(![adults,children,seniors].every(value=>Number.isSafeInteger(value)&&value>=0)||adults<1||adults+children+seniors>100)throw new RangeError('请核对计划中的同行人数');
 const exactBudgetCents=plan.budget_cents??null;if(exactBudgetCents!==null&&(!Number.isSafeInteger(exactBudgetCents)||exactBudgetCents<0))throw new RangeError('请核对计划预算');
 const budgetLabel=exactBudgetCents===null?'未确定':`计划预算 ¥${(exactBudgetCents/100).toFixed(2)}`;
 const pace={slow:'慢一点',balanced:'均衡安排',full:'充实一点'}[plan.pace]||'均衡安排';
 return {exactBudgetCents,budgetLabel,draft:{destination:typeof plan.destination==='string'?plan.destination:'',start_date:plan.start_date||'',end_date:plan.end_date||'',adults:adults+seniors,children,budget_range:budgetLabel,interests:Array.isArray(plan.interests)?plan.interests.filter(item=>typeof item==='string').join('、'):'',wishes:'',notes:`计划节奏：${pace}。${seniors?`成人中包含老人${seniors}位。`:''}`}};
}
