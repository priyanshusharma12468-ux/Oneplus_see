import {shortcuts} from '../../shared/personal.js';
import {Sparkles,Folder,Calculator,GraduationCap,Orbit,Box,Camera,Columns2,Heart,Languages,Settings,ShoppingBag,Star,User,Wrench,Bookmark,SlidersHorizontal,ScanText,ScanLine} from 'lucide-react';

const extra={
  study:['Study Assistant','/chat?q=Help%20me%20solve%20this%20step%20by%20step%3A%20','violet'],
  visual:['Visual explanations','/chat?q=Explain%20with%20a%20diagram%3A%20','purple'],
  watch:['Shopping list','/shopping?saved=1','green'],

  capture:['Smart Capture','/scan','blue'],ocr:['Extract text','/scan?prompt=Extract%20the%20visible%20text','blue'],
  settings:['Settings','/settings','blue'],profile:['Profile','/profile','purple'],
  custom:['Personalization','/settings/custom','violet'],guide:['Guided tour','/guide','green']
};
const groups={
 Study:{study:[GraduationCap,'Solve and understand questions','education learning tutor homework']},
 Discover:{camera:[Camera,'Identify objects from photos','scan photo gallery'],capture:[ScanLine,'Scan and understand an object','auto detect smart scan'],inside:[Box,'Explore what’s inside an object','see through inside 3d xray model']},
 Understand:{visual:[Sparkles,'Ask for a diagram or graph','visual chart illustration explain'],chat:[Sparkles,'Ask a question or start a conversation','ask ai live voice assistant chat ask luminous luminux'],translate:[Languages,'Translate text with your camera','translation language translator'],ocr:[ScanText,'Read text from a photo','ocr copy document transcription']},
 Decide:{shopping:[ShoppingBag,'Find products within your budget','smart buying products shop deals'],compare:[Columns2,'Compare objects side by side','comparison versus differences']},
 Create:{emi:[Calculator,'Estimate loan payments','finance calculator'],cgpa:[GraduationCap,'Calculate your grade average','gpa calculator grades'],pendulum:[Orbit,'Explore a pendulum simulation','physics interactive simulation']},
 Organize:{watch:[ShoppingBag,'Revisit product research','watchlist products shopping'],history:[Folder,'Reopen scans and activity','library history folders'],saved:[Bookmark,'Find bookmarked discoveries','bookmarks saved folders'],tools:[Wrench,'Open saved interactive tools','calculators widgets'],liked:[Heart,'See liked results','favorites favourites'],collections:[Star,'Organize saved items into folders','collections shopping saved products']},
 Personal:{profile:[User,'Manage your account','login sign in'],settings:[Settings,'Adjust the app','preferences'],custom:[SlidersHorizontal,'Customize appearance and shortcuts','theme quick actions'],guide:[Orbit,'Learn to use Luminous','help tutorials']}
};
export const registry=Object.entries(groups).flatMap(([category,items])=>Object.entries(items).map(([id,[Icon,description,keywords]])=>{
 const [label,path,tone]=extra[id]||shortcuts[id];
 return {id,name:({history:'Library',inside:'See Through'})[id]||label,path,tone,Icon,description,keywords,category,available:true,
 permissions:path.startsWith('/scan')?['camera (optional)']:id==='chat'?['microphone (optional)','camera (optional)']:[]};
}));
export const byId=Object.fromEntries(registry.map(f=>[f.id,f]));
const normalize=s=>s.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function close(a,b){
 if(a.length<4||Math.abs(a.length-b.length)>1)return false;
 let i=0;
 while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i+Number(a.length>b.length))===b.slice(i+Number(b.length>a.length));
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
export function findFeatures(query){
 const term=normalize(query);
 if(!term)return [];
 return registry.filter(f=>f.available).map(f=>{
   const name=normalize(f.name),body=normalize([name,f.keywords,f.description,f.category].join(' '));
   const score=name===term?5:name.startsWith(term)?4:body.includes(term)?3:
    term.split(' ').every(q=>body.includes(q)||body.split(' ').some(w=>close(q,w)))?1:0;
   return {f,score};
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.f);
}
