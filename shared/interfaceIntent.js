export const textOnly=q=>/\b(text only|no (interactive|tools?|graphs?)|just (the )?answer)\b/i.test(q);
export function requestedTool(q){
  if(textOnly(q))return false;
  return /\b(interactive|calculators?|simulat(?:e|ion|or)|dashboard|visuali[sz](?:e|ation)|flash ?cards?|quiz|mcqs?|expense planner|budget planner|study plan|adjustable|change my priorities|adjust (the )?weights)\b/i.test(q);
}
export const revision=/^(?:please )?(?:add|remove|make|change|turn|replace|switch|simplify|modify|show only|include|update|hide|convert|set|plot this|explain (?:this|the) result)\b/i;
