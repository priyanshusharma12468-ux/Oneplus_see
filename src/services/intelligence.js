import {aiDefaults} from '../../shared/personal.js';
import { currentOwner, personalStorage, scoped } from '../utils/identity.js';
import { loadUserPreferences } from '../utils/preferences.js';

const day = 86400000;
const key = () => scoped('lumio.intelligence.v1');
export const surveyExamples = [
  'Did Luminous identify the right subject?',
  'Was the explanation easy to follow?',
  'Did this scan give you the details you needed?',
];
const blank = () => ({
  adaptive:true, semantic:false, enabled:false, learn:false, surveys:true, vision:true, reasoning:'auto', days:30,
  items:[], answers:[],progress:[], modes:{}, scanProgress:0,
  stats:{success:0,failed:0,ms:0,tokens:0,hits:0},
});

export function readMind() {
  try {
    const state = {...blank(), ...JSON.parse(personalStorage().getItem(key()))};
    const cutoff = Date.now() - state.days*day;
    if (state.pending?.time < cutoff) {
      delete state.pending;
      personalStorage().setItem(key(),JSON.stringify(state));
    }
    for (const list of ['items','answers','progress',...['choices','checks','plots'].filter(k=>Array.isArray(state[k]))]) {
      const kept = state[list].filter(row => row.time > cutoff);
      if (kept.length !== state[list].length) {
        state[list] = kept;
        personalStorage().setItem(key(), JSON.stringify(state));
      }
    }
    return state;
  } catch { return blank(); }
}

export function updateMind(change) {
  const state = readMind();
  const wasEnabled=state.enabled;
  const surveys = state.surveys;
  change(state);
  if(!state.learn)delete state.choices;
  if (surveys !== state.surveys) {
    state.scanProgress = 0;
    delete state.pending;
    delete state.lastSurveyScan;
  }
  if(wasEnabled&&!state.enabled){
    state.items=state.items.filter(i=>i.kind!=='shopping');
    clearShoppingHistory();
  }
  personalStorage().setItem(key(),JSON.stringify(state));
  return readMind();
}

export function resetMind() {
  personalStorage().removeItem(scoped('luminous.tools.v1'));
  personalStorage().removeItem(key());
  clearShoppingHistory();
  return blank();
}

function clearShoppingHistory(){
  const shopping=scoped('luminous.shopping.v1');
  const saved=personalStorage().getItem(shopping);
  if(saved){
    try{const {watch,alerts,saved:reports}=JSON.parse(saved);personalStorage().setItem(shopping,JSON.stringify({watch,alerts,saved:reports}))}
    catch{personalStorage().removeItem(shopping)}
  }
}

const norm = str => str.normalize('NFKC').toLowerCase().trim();
function words(str) {
  return new Set((norm(str).match(/[\p{L}\p{N}]+/gu) || []).filter(w =>
    w.length > 1 && !/^(the|this|that|are|what|how|for|and|was|can|you|with|from|about|is|my|it|to|of)$/.test(w)));
}

export function remember(state, kind, title, text) {
  if (!state.enabled || typeof title!=='string' || typeof text!=='string' || !title.trim() || !text.trim()) return;
  const subject = title.trim().slice(0,100);
  const same = item => norm(item.title) === norm(subject);
  // Supersede earlier claims about the same subject instead of sending both.
  if (kind !== 'correction' && state.items.some(item => same(item) && item.kind === 'correction')) return;
  const item = {id:crypto.randomUUID(),kind,title:subject,text:text.trim().slice(0,210),time:Date.now()};
  state.items = [item,...state.items.filter(row => !same(row))].slice(0,60);
}

export function retrieve(state, query) {
  if (!state.enabled) return [];
  const terms = words(query);
  return state.items.map(item => {
    const title = words(item.title);
    const all = words(item.title+' '+item.text);
    let matches = 0;
    for (const term of terms) matches += title.has(term) ? 3 : all.has(term) ? 1 : 0;
    const age = (Date.now()-item.time)/day;
    const score = age >= state.days ? 0 : matches * (item.kind==='correction' ? 2 : 1)/(1+age/state.days);
    return {item,score};
  }).filter(row=>row.score>0).sort((a,b)=>b.score-a.score).slice(0,3)
    .map(({item})=>({kind:item.kind,text:item.title+' — '+item.text}));
}

export function modeUsed(mode) {
  try {
    if(loadUserPreferences().privateSession)return;
    const state = readMind();
    if (state.learn) updateMind(s=>{ s.modes[mode]=(s.modes[mode]||0)+1; });
  } catch { /* Storage must never block the camera. */ }
}

export function suggestion(label, multiple, state) {
  if (!state.vision) return null;
  const modes = multiple ? ['compare'] : [];
  if (/laptop|phone|keyboard|clock|tv|mouse|camera|microwave|car|truck|motorcycle|bicycle/.test(label)) modes.push('inside');
  if (/book|sign|text|document|menu|label/.test(label)) modes.push('translate');
  return modes.sort((a,b)=>state.learn ? (state.modes[b]||0)-(state.modes[a]||0) : 0)[0];
}

export function feedback(state, answer, detail = '', rating = 0, issues = []) {
  if (!state.pending) return;
  if (answer!=='skip') state.answers = [{...state.pending,answer,rating,issues,detail:detail.trim().slice(0,240),time:Date.now()}, ...state.answers].slice(0,30);
  delete state.pending;
}

export async function semanticRequest(payload, signal) {
  const owner = currentOwner();
  const {apiFetch} = await import('./apiClient.js');
  if (currentOwner() !== owner) throw new Error('Account changed.');
  return apiFetch('/api/memory',{method:'POST',body:JSON.stringify(payload),signal});
}

export function mergeMatches(state, memories, ids) {
  const unique = new Map(memories.map(m=>[norm(m.text),m]));
  for (const id of ids) {
    const item = state.items.find(row=>row.id===id && row.indexed);
    if (!item) continue;
    const text = item.title+' — '+item.text;
    unique.set(norm(text),{kind:item.kind,text});
  }
  return [...unique.values()].slice(0,3);
}

// Resolve preferences per request so deleting feedback or switching off adaptation takes effect immediately.
export function answerPreferences(state,style=loadUserPreferences().explanationStyle){
  let reasoning=state.reasoning;
  if(!state.adaptive)return {reasoning,style};
  const recent=state.surveys?state.answers.slice(0,5):[];
  const tips=improvementProposals(recent);
  const repeated=values=>values.find(v=>values.filter(x=>x===v).length>=2);
  if(reasoning==='auto'){
    if(tips.some(t=>t.value==='verification'))reasoning='verification';
    else if(tips.some(t=>t.value==='fast'))reasoning='fast';
  }
  if(style==='auto'){
    const explicit=recent.map(a=>a.issues?.includes('Too detailed')?'simple':
      a.issues?.includes('Too brief')?'technical':null).filter(Boolean);
    const choices=state.learn?(state.choices||[]).filter(c=>c.time>Date.now()-state.days*day).map(c=>c.style):[];
    style=repeated(explicit)||repeated(choices)||style;
  }
  return {reasoning,style};
}

export async function intelligentRequest(kind, query, send) {
  const owner = currentOwner();
  const prefs=loadUserPreferences();
  if(prefs.privateSession){
    const result=await send({memories:[],survey:false,reasoning:readMind().reasoning,style:prefs.explanationStyle,presentation:aiDefaults(prefs)});
    if(owner!==currentOwner())throw new Error('Account changed.');
    return result;
  }
  const state = readMind();
  const start = performance.now();
  let memories = retrieve(state, query);
  if (state.enabled && state.semantic && query.trim() && memories.length===0 && state.items.some(item=>item.indexed)) {
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),1200);
    try {
      const {ids} = await semanticRequest({action:'match',text:query.slice(0,320)}, controller.signal);
      const latest = readMind();
      if (latest.enabled && latest.semantic) memories = mergeMatches(latest,memories,ids);
    } catch { /* Local retrieval remains available offline. */ }
    finally { clearTimeout(timeout); }
    if (currentOwner()!==owner) throw new Error('Account changed.');
  }
  if(loadUserPreferences().privateSession)throw new Error('Privacy settings changed. Please try again.');
  const survey = kind === 'scan' && state.surveys && state.scanProgress === 1;
  if(kind==='chat'&&state.enabled&&state.format){
    memories=[{kind:'preference',text:'Preferred explanation style when relevant: '+state.format},...memories].slice(0,3);
  }
  const options = {memories,survey,...answerPreferences(state),presentation:aiDefaults(loadUserPreferences())};
  let result;
  try {
    result = await send(options);
    if (owner !== currentOwner()) throw new Error('Account changed.');
    return result;
  } finally {
    // Always recheck consent after async work. A late result cannot recreate a cleared profile.
    if (owner === currentOwner() && !loadUserPreferences().privateSession && (state.enabled || state.learn || state.surveys)) {
      try {
        const current = readMind();
        if ((state.enabled && current.enabled) || (state.learn && current.learn) ||
            (kind === 'scan' && result && state.surveys && current.surveys)) updateMind(s=>{
          if (state.learn && s.learn) {
            if (!result) { s.stats.failed++; return; }
            s.stats.success++;
            s.stats.ms += Math.round(performance.now()-start);
            s.stats.tokens += result.intelligence?.tokens || 0;
            if (memories.length) s.stats.hits++;
          }
          if (!result) return;
          if (state.enabled && s.enabled) {
            if (kind === 'scan') remember(s,kind,result.title,result.summary);
            else remember(s,kind,query,result.assistantMessage?.content);
          }
          if (kind === 'scan' && state.surveys && s.surveys) {
            const scanId = result.scanId || result.id;
            if (scanId && s.lastSurveyScan === scanId) return;
            s.lastSurveyScan = scanId;
            s.scanProgress = (s.scanProgress + 1) % 2;
            if (!s.scanProgress) {
              const suggested = result.intelligence?.survey?.trim?.();
              const previous = s.answers[0]?.question;
              const index = s.questionIndex || 0;
              const question = suggested && suggested !== previous ? suggested : surveyExamples[index];
              s.questionIndex = (index + 1) % surveyExamples.length;
              s.pending = {question, kind, scanId, time:Date.now()};
            }
          }
        });
      } catch { /* Quota or browser privacy settings must not lose an answer. */ }
    }
  }
}

export function improvementProposals(answers) {
  const rules = {
    'Too detailed':['Try shorter explanations','simple'],
    'Too brief':['Try more detailed explanations','technical'],
    'Incorrect identification':['Use Verification','verification'],
    'Too slow':['Use Fast reasoning','fast'],
  };
  return Object.entries(rules).flatMap(([issue,[label,value]])=>{
    const count=answers.filter(a=>a.issues?.includes(issue)).length;
    return count>=2 ? [{issue,count,label,value}] : [];
  });
}
