import {AudioLines,MessageCircle,Camera,ShoppingBag,Columns2,Bookmark,History,SlidersHorizontal,Palette,Calculator,Languages,Box,ScanText,Mic,Orbit} from 'lucide-react';
const definitions=[
 ['ai-search','Ask Luminous',MessageCircle,'Ask anything. Luminous chooses how to explain it. Tap Ask AI to try a sample.','tap','/chat'],
 ['answer','Visual answers',MessageCircle,'Send the example, then open the diagram or try a follow-up.','tap','/chat'],
 ['tools','Interactive tools',Calculator,'Change a loan amount to see the monthly payment update instantly.','drag','/chat?tool=emi'],
 ['camera','Smart capture',Camera,'Point, capture and understand. Tap the shutter to identify this sample laptop.','tap','/scan'],
 ['buy','Smart Buying',ShoppingBag,'Set a budget and a priority. Open a sample listing or bookmark your pick.','bookmark','/shopping'],
 ['compare','Compare',Columns2,'Pick a feature to compare two laptops side by side.','swipe','/scan?mode=compare'],
 ['library','History & collections',Bookmark,'Save or like discoveries to keep them. Unsaved and unliked history expires after seven days.','bookmark','/history'],
 ['continue','Continue later',History,'Pick up where you stopped. Reopen a sample search, conversation or tool.','tap','/home'],
 ['quick-actions','Quick actions',SlidersHorizontal,'Edit, drag or remove shortcuts. Preview your order or reset it.','hold','/home'],
 ['personalization','Make it yours',Palette,'Try a different look or answer style. Your real preferences stay unchanged.','tap','/settings/custom'],
 ['inside','SeeThrough',Box,'Freeze a photo and explore likely internal parts. The diagram is an estimate.','pinch','/scan?mode=inside'],
 ['angles','360° scan',Orbit,'Keep the object centered. Capture eight views at 45° intervals, then one from above.','tap','/scan?mode=inside'],
 ['translate','Translate',Languages,'Pick a language and point at text. Capture a frame for follow-up questions.','tap','/scan?mode=translate'],
 ['ocr','Read text',ScanText,'Hold text in focus. Check the transcription against the original before using it.','double','/scan'],
 ['live','Luminous Live',AudioLines,'Real Live shares audio and camera frames with Gemini. Practise muting and pausing here without device access.','tap','/chat'],
 ['voice','Voice questions',Mic,'Use the microphone to dictate a question. Check the text before sending.','tap','/chat']
];
export const steps=Object.fromEntries(definitions.map(([id,title,Icon,description,gesture,live])=>[id,{id,title,Icon,description,gesture,live}]));
export const core=['ai-search','answer','camera','buy','library','quick-actions','personalization'];
export const courses={core,...Object.fromEntries(Object.keys(steps).filter(id=>id!=='answer').map(id=>[id,id==='ai-search'?['ai-search','answer']:[id]]))};
export const route=(course,id=courses[course][0])=>'/guide/'+course+'/'+id;
