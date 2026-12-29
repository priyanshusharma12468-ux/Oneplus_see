import {z} from 'zod';

export const shortcuts={
  chat:['Ask AI','/chat','violet'],camera:['Camera','/scan','blue'],shopping:['Smart Buy','/shopping','green'],
  history:['History','/history','purple'],compare:['Compare','/compare','pink'],
  translate:['Translate','/scan?mode=translate','blue'],inside:['SeeThrough','/scan?mode=inside','green'],
  tools:['Saved tools','/library?tab=tools','violet'],saved:['Saved','/history?tab=saved','blue'],
  emi:['EMI calculator','/chat?tool=emi','blue'],cgpa:['CGPA calculator','/chat?tool=cgpa','green'],
  pendulum:['Pendulum','/chat?tool=pendulum','violet'],
  liked:['Liked','/history?tab=liked','pink'],collections:['Collections','/library?tab=folders','green']
};
export const defaults=['camera','chat','shopping','inside'];
export function cleanShortcuts(ids){
  const list=Array.isArray(ids)?[...new Set(ids.filter(id=>typeof id==='string'&&Object.hasOwn(shortcuts,id)))]:[];
  return list.length?list:[...defaults];
}
export const choices={
  theme:['system','light','dark'],accent:['Spectrum','Aurora','Ocean','Emerald','Sunset','Rose','Monochrome'],
  typeScale:['Default','Small','Large','Extra large'],motion:['Full','Reduced','Minimal'],
  glass:['Automatic','Full','Balanced','Minimal'],landing:['Home','AI Search','Camera','Smart Buying','Library','Tools','Last used'],
  startup:['Offer to continue','Resume last','Show home','Fresh session'],
  answerLanguage:['Automatic','English','Hindi','Hinglish','Spanish','French','German','Japanese','Arabic','Tamil','Bengali','Portuguese','Chinese'],
  responseDetailLevel:['adaptive','concise','balanced','detailed'],
  explanationStyle:['auto','simple','professional','technical','academic'],
  visuals:['Automatic','Visual','Text first'],performance:['balanced','auto','saver','high']
};
export const flags={restoreActivity:true,restoreDrafts:true,suggestShortcuts:false,privateSession:false,
  hapticsEnabled:true,soundEffectsEnabled:true,shutterFeedback:true,buttonFeedback:true,successFeedback:true,
  practice:true,examples:true,videos:true,related:true,followups:true};
export const personalDefaults={...Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v[0]])),...flags,shortcuts:defaults};
export function sanitize(input={}){
  const result={};
  for(const [k,list] of Object.entries(choices))if(list.includes(input?.[k]))result[k]=input[k];
  for(const k of Object.keys(flags))if(typeof input?.[k]==='boolean')result[k]=input[k];
  if(input?.shortcuts)result.shortcuts=cleanShortcuts(input.shortcuts);
  return result;
}
export const answerOptions=z.object({
  answerLanguage:z.enum(choices.answerLanguage),responseDetailLevel:z.enum(choices.responseDetailLevel),
  visuals:z.enum(choices.visuals),practice:z.boolean(),examples:z.boolean(),videos:z.boolean(),related:z.boolean(),followups:z.boolean()
}).strict();
export function aiDefaults(prefs){
  return Object.fromEntries(Object.keys(answerOptions.shape).map(k=>[k,prefs[k]??personalDefaults[k]]));
}
export function guidance(p){
  if(!p)return '';
  return ['Defaults only. Explicit requirements in the current question always take priority.',
    p.answerLanguage!=='Automatic'&&'Respond in '+p.answerLanguage+' while preserving code and JSON keys.',
    p.responseDetailLevel!=='adaptive'&&'Prefer '+p.responseDetailLevel+' answers.',
    p.visuals==='Visual'&&'Prefer relevant visual blocks when useful.',
    p.visuals==='Text first'&&'Prefer text, omit optional visual blocks.',
    !p.followups&&'Leave suggestedQuestions empty.',!p.related&&'Omit related topics.',
    !p.examples&&'Omit unsolicited interactive examples.',!p.practice&&'Omit optional exercises.',
    !p.videos&&'Omit optional videos.'].filter(Boolean).join(' ');
}

export function syncDecision(remote, known, pending){
  if(!remote)return 'create';
  if(remote.revision!==known)return 'pull';
  return pending?'update':'skip';
}
