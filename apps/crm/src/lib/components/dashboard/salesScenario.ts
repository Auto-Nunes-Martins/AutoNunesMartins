import type { Performance } from './performance';

/** Hypothetical units for the period, holding both operating expenses and
 * the average profit per vehicle constant. Don't round the per-unit
 * intermediate: three times 33,33 is not the same as 100,00. */
export function salesScenario({count,profit,expenses}:Pick<Performance['current'],'count'|'profit'|'expenses'>,units:number) {
  if(!Number.isSafeInteger(count)||count<=0||!Number.isFinite(profit)||!Number.isFinite(expenses))return null;
  const earned=Math.round(profit*100);
  const spent=Math.round(expenses*100);
  const limit=Math.max(10, Math.ceil(count * 1.65 / 5) * 5);
  const target=earned>0 && spent>0 ? Math.ceil(spent*count/earned) : null;
  const quantity=Math.min(limit,Math.max(0,Number.isFinite(units)? Math.round(units):count));
  return {limit,target,quantity,net:(Math.round(earned*quantity/count)-spent)/100,average:earned/count/100};
}
