// Local copy only. No synthetic steps, percentages or provider calls.
export const messages={
  general:[
    'Connecting the visual clues.','Looking beyond the first impression.','Taking in the whole scene.',
    'Looking for the details that matter.','Considering the surrounding context.','Small details can change the answer.',
    'Looking for a useful starting point.','Finding what stands out.','A closer look can reveal a lot.',
    'Every object has a story.','Let’s see what we can learn.','Looking for patterns in the image.',
    'Considering how the pieces fit together.','Finding the clearest way to explain this.',
    'Taking a moment to look closely.','Considering more than one possibility.',
    'Putting the picture in context.','Looking at the shapes and textures.','Making sense of the scene.',
    'Looking for distinctive features.','What can we tell from this view?','Small differences are worth noticing.',
    'Looking for clues in the foreground.','Thinking about what the image shows.'
  ],
  object:[
    'A familiar shape can have many uses.','Materials can hint at an object’s purpose.',
    'Edges and seams often reveal how something works.','A logo can narrow down a match.',
    'Scale can be hard to judge from one angle.','Even a handle can be a clue.',
    'Looking for defining details.','Similar designs can serve different purposes.'
  ],
  tech:[
    'Ports can help distinguish similar devices.','A model number can identify a specific version.',
    'The layout of the controls can be a clue.','Two devices can share a case and differ inside.',
    'Labels often reveal the generation.','Connector shapes tell part of the story.',
    'A close view of the back can help.','A product family can span many models.'
  ],
  food:[
    'Textures can suggest how a dish was prepared.','A garnish can be a useful clue.',
    'Ingredients can look different after cooking.','Portion sizes are estimates from a photo.',
    'A label can help confirm the ingredients.','A photo alone cannot rule out allergens.',
    'Similar dishes can have different names.','A side view can reveal hidden layers.'
  ],
  nature:[
    'Leaf edges can help distinguish species.','Vein patterns offer clues about plants.',
    'New growth can look different from mature leaves.','Flower shapes can narrow the possibilities.',
    'The arrangement of leaves matters.','A stem can tell us as much as a leaf.',
    'Light changes how green a leaf looks.','A close view of the underside may help.'
  ],
  vehicle:[
    'Headlight shapes can help identify a generation.','Badges can indicate a trim level.',
    'Wheels are often customized.','The silhouette can hint at the body style.',
    'Grilles often change between model years.','Tail lights can distinguish similar models.',
    'A side view helps show the proportions.','Details can vary by market.'
  ],
  study:[
    'Looking for the main idea.','A good explanation starts with the question.',
    'The units can point to a useful method.','A diagram can clarify relationships.',
    'Small symbols can change the meaning.','A worked example can make a rule clearer.',
    'Reading the problem in context.','A clear view of every line helps.'
  ],
  clothing:[
    'Stitching can reveal construction details.','The cut helps define the style.',
    'A fabric label can confirm the material.','The weave affects how fabric catches light.',
    'Closures can help identify the design.','Texture can be easier to see up close.',
    'Lighting can change how a colour appears.','The silhouette offers a starting point.'
  ],
  facts:[
    'A megapixel is one million pixels.','A byte contains eight bits.','A triangle has three sides.',
    'A hexagon has six sides.','A right angle measures 90 degrees.','A metre contains 100 centimetres.'
  ],
  tips:[
    'Soft light can make details easier to see.','For small text, hold the camera parallel to the page.',
    'A plain background can help isolate an object.','Avoid glare on shiny labels.',
    'Try filling the frame with the subject.','Keep the entire question in view.',
    'A steady hand helps preserve fine detail.','A clean lens can improve contrast.'
  ],
  playful:[
    'Sherlock mode activated.','No magnifying glass needed.','Putting my digital brain cells to work.',
    'My imaginary notebook is open.','Curiosity looks good on you.','A little detective work never hurts.',
    'Zooming in, metaphorically.','My thinking cap fits perfectly.','Pixel detectives on duty.','No squinting required.'
  ],
  offline:['Your photo is still here.','Reconnect to continue this scan.','Your scan is paused while offline.'],
  slow:['The connection is taking a little longer.','Still waiting for the network.','A slower connection can take a moment.'],
  retry:['A little hiccup. Trying again.','Giving the connection another try.','Retrying the request.']
};
const recent=[];
const groups=[
  [/food|dish|fruit|meal/,'food'],[/plant|nature|flower|tree/,'nature'],[/car\b|vehicle|bike|truck/,'vehicle'],
  [/laptop|phone|tech|electronic|computer/,'tech'],[/education|study|math|homework|document/,'study'],
  [/cloth|fashion|shirt|shoe|dress/,'clothing'],[/object|product/,'object']
];
export function deck(){
  const used=new Set();
  return (subject='',phase='')=>{
    const category=groups.find(([pattern])=>pattern.test(subject.toLowerCase()))?.[1];
    const serious=/medical|health|safety|emergency|injur|danger|medicine|fire|wound|risk|pain|poison/i.test(subject);
    const special=['slow','offline','retry'].includes(phase);
    const pool=special?messages[phase]:serious?messages.general:
      [...(messages[category]||[]),...messages.general,...messages.tips,...(category?[...messages.facts,...messages.playful]:[])];
    const available=pool.filter(m=>!used.has(m));
    const fresh=available.filter(m=>!recent.includes(m));
    const list=fresh.length?fresh:available;
    if(!list.length)return null;
    const matching=list.filter(m=>messages[category]?.includes(m));
    const pick=matching.length&&Math.random()<.65?matching:list;
    const line=pick[Math.floor(Math.random()*pick.length)];
    used.add(line);
    recent.push(line);
    if(recent.length>16)recent.shift();
    return line;
  };
}
