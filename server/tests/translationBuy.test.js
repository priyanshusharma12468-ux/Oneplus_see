import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setAIProvider,getAIProvider,GeminiAIProvider } from '../src/services/aiProvider.service.js';
import { getSerpApiService,setSerpApiService,SerpApiGoogleLensService } from '../src/services/serpapi.service.js';

const app=createApp();
function mock(t,generate){
  const previous=getAIProvider();
  t.after(()=>setAIProvider(previous));
  setAIProvider({generate});
}
const menu='Contiene leche. 12,50 EUR. $9.';
test('translation filters unprinted warnings, ambiguous currency and mismatched amounts',async t=>{
  mock(t,async()=>({parsedJson:{language:'es',original:menu,translated:'Contains milk. 12.50 EUR. $9.',
    highlights:[{kind:'Allergen',quote:'leche',meaning:'milk'},{kind:'Warning',quote:'nuts',meaning:'nuts'}],
    prices:[{quote:'12,50 EUR',amount:12.50,currency:'EUR'},{quote:'12,50 EUR',amount:1250,currency:'EUR'},{quote:'$9',amount:9,currency:'USD'}]}}));
  const res=await request(app).post('/api/camera-translate').field('text',menu).field('target','en');
  assert.equal(res.status,200);
  assert.equal(res.body.translation.highlights.length,1);
  assert.equal(res.body.translation.prices.length,1);
  assert.equal(res.body.translation.prices[0].amount,12.5);
});
test('live OCR handles a blank photo, and reply requires source and intent',async t=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  mock(t,async ({image,prompt,systemInstruction})=>{
    if(JSON.parse(prompt).task==='live'){
      assert.equal(image.mimeType,'image/png');
      return {parsedJson:{original:''}};
    }
    assert.match(systemInstruction,/selected output language is English/);
    return {parsedJson:{answer:'Thank you',originalDraft:'Gracias'}};
  });
  const res=await request(app).post('/api/camera-translate').field('task','live').field('target','en').attach('image',png,'test.png');
  assert.equal(res.body.translation,null);
  const reply={task:'reply',target:'en',text:menu};
  assert.equal((await request(app).post('/api/camera-translate').send(reply)).status,400);
  const {body}=await request(app).post('/api/camera-translate').send({...reply,question:'Say thanks'});
  assert.equal(body.answer,'Thank you');
  assert.equal(body.originalDraft,'Gracias');
});

test('selected Hindi is primary for Ask and Reply even when the question is in English',async t=>{
  mock(t,async ({prompt,systemInstruction})=>{
    assert.match(systemInstruction,/selected output language is Hindi \(hi\)/);
    return {parsedJson:JSON.parse(prompt).task==='ask'
      ? {answer:'दोपहर में'} : {answer:'धन्यवाद',originalDraft:'Thank you'}};
  });
  for(const task of ['ask','reply']){
    const res=await request(app).post('/api/camera-translate').send({task,target:'hi',text:'See you at noon.',question:'When?'});
    assert.equal(res.status,200);
    assert.equal(res.body.answer,task==='ask'?'दोपहर में':'धन्यवाद');
  }
});

const guide={model:'Sample 128GB',exact:true,verdict:'Consider',reason:'Fits your needs',check:'Check the warranty',
  offers:[{store:'Example',model:'Sample 128GB',price:500},{store:'Unverified',model:'Sample 128GB',price:350}]};
test('price comparison uses only matched grounding segments and respects maximum budget',async t=>{
  const provider=new GeminiAIProvider('test-api-key');
  provider.client.models.generateContent=async()=>({text:JSON.stringify(guide),candidates:[{groundingMetadata:{
    groundingChunks:[{web:{uri:'https://example.com/offer',title:'Example'}}],
    groundingSupports:[{groundingChunkIndices:[0],segment:{text:JSON.stringify(guide.offers[0])}}],
  }}]});
  mock(t,provider.generate.bind(provider));
  const res=await request(app).post('/api/smart-buy').send({product:guide.model,budget:400});
  assert.equal(res.status,200);
  assert.equal(res.body.guide.prices.length,1);
  assert.equal(res.body.guide.prices[0].store,'Example');
  assert.equal(res.body.guide.verdict,'Wait');
});
test('no invented listings when search is rate limited or model ambiguous',async t=>{
  mock(t,async ({useSearchGrounding})=>{
    if(useSearchGrounding)throw Object.assign(new Error('Limit'),{statusCode:429});
    return {parsedJson:{...guide,exact:false}};
  });
  const res=await request(app).post('/api/smart-buy').send({product:'blue device'});
  assert.equal(res.body.guide.researched,false);
  assert.equal(res.body.guide.verdict,'Check model');
  assert.deepEqual(res.body.guide.prices,[]);
});

test('live translation returns separate anchored phrases and rejects unsupported or invalid locations',async t=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const regions=[
    {quote:'Entrada',translated:'Entrance',box_2d:[100,200,300,500]},
    {quote:'Salida',translated:'Exit',box_2d:[400,200,600,500]},
  ];
  mock(t,async()=>({parsedJson:{language:'es',original:'Entrada\nSalida',translated:'Entrance\nExit',
    regions:[...regions,{...regions[0],quote:'Cerrado'},{...regions[1],box_2d:[0,100,500,1001]},
      {...regions[0],box_2d:[500,0,100,50]},null]}}));
  const res=await request(app).post('/api/camera-translate').field('task','live').field('target','en').attach('image',png,'test.png');
  assert.equal(res.status,200);
  assert.deepEqual(res.body.translation.regions,regions);
});

test('Smart Buy keeps the lowest supported offer even if another listing is malformed',async t=>{
  const under={...guide.offers[0],price:390.5};
  mock(t,async ({prompt})=>{
    assert.equal(JSON.parse(prompt).budget,400);
    return {parsedJson:{...guide,offers:[null,guide.offers[0],under]},
      groundingSources:[{origin:'retrieved',title:'Example',url:'https://example.com/offer',
        support:[JSON.stringify(guide.offers[0]),JSON.stringify(under)]}]};
  });
  const res=await request(app).post('/api/smart-buy').send({product:guide.model,budget:400});
  assert.equal(res.status,200);
  assert.deepEqual(res.body.guide.prices.map(p=>p.price),[390.5]);
});

test('a malformed search response falls back to advice without invented prices',async t=>{
  mock(t,async ({useSearchGrounding})=>({parsedJson:useSearchGrounding?null:guide}));
  const res=await request(app).post('/api/smart-buy').send({product:guide.model,budget:400});
  assert.equal(res.status,200);
  assert.equal(res.body.guide.researched,false);
  assert.deepEqual(res.body.guide.prices,[]);
});

test('batch text translation translates OCR segments without image upload',async t=>{
  mock(t,async ({image,prompt})=>{
    assert.equal(image ?? null,null);
    const parsed=JSON.parse(prompt);
    assert.equal(parsed.target,'en');
    assert.deepEqual(parsed.texts,['Entrada','Salida']);
    return {parsedJson:{language:'es',translations:['Entrance','Exit']}};
  });
  const res=await request(app).post('/api/camera-translate')
    .send({task:'batch',source:'auto',target:'en',texts:['Entrada','Salida']});
  assert.equal(res.status,200);
  assert.equal(res.body.language,'es');
  assert.deepEqual(res.body.translations,['Entrance','Exit']);
});

test('SerpApiGoogleLensService handles image upload and parses visual_matches with currency safety',async()=>{
  const calls=[];
  const mockFetch=async(url,init)=>{
    calls.push({url,method:init?.method || 'GET'});
    if(url==='https://serpapi.com/image'){
      return new Response(JSON.stringify({image_id:'img_123'}),{status:200});
    }
    return new Response(JSON.stringify({
      visual_matches:[
        {position:1,title:'Sample 128GB',source:'Flipkart',link:'https://flipkart.com/sample',price:{value:'₹380',extracted_value:380,currency:'₹'},in_stock:true},
        {position:2,title:'Sample 128GB Global',source:'US Store',link:'https://us.example.com/sample',price:{value:'$260',extracted_value:260,currency:'$'},in_stock:true},
        {position:3,title:'Invalid Link',source:'Bad',link:'javascript:alert(1)'},
      ],
    }),{status:200});
  };
  const service=new SerpApiGoogleLensService();
  const out=await service.search({
    imageBuffer:Buffer.from([1,2,3]),
    mimeType:'image/png',
    query:'Sample 128GB',
    apiKey:'test-serp-key',
    fetchImpl:mockFetch,
  });
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,'https://serpapi.com/image');
  assert.match(calls[1].url,/engine=google_lens/);
  assert.match(calls[1].url,/image_id=img_123/);
  assert.equal(out.visualMatches.length,2);
  assert.equal(out.visualMatches[0].isInr,true);
  assert.equal(out.visualMatches[1].isInr,false);
});

test('Smart Buy merges verified INR SerpApi Google Lens matches from uploaded image',async t=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const prevSerp=getSerpApiService();
  t.after(()=>setSerpApiService(prevSerp));
  setSerpApiService({
    async search({imageBuffer,query}){
      assert.ok(Buffer.isBuffer(imageBuffer));
      assert.equal(query,'Sample 128GB');
      return {
        enabled:true,
        visualMatches:[
          {position:1,title:'Sample 128GB',store:'Croma',url:'https://croma.com/sample',price:395,currency:'₹',formattedPrice:'₹395',inStock:true,isInr:true,thumbnail:'https://img.example.com/1.jpg'},
          {position:2,title:'Sample 128GB US',store:'BestBuy',url:'https://bestbuy.com/sample',price:260,currency:'$',formattedPrice:'$260',inStock:true,isInr:false,thumbnail:null},
        ],
      };
    },
  });
  mock(t,async()=>({parsedJson:{...guide,offers:[]}}));
  const res=await request(app).post('/api/smart-buy')
    .field('product','Sample 128GB')
    .field('budget','400')
    .attach('image',png,'product.png');
  assert.equal(res.status,200);
  assert.equal(res.body.guide.lensResearched,true);
  assert.equal(res.body.guide.visualMatches.length,2);
  assert.equal(res.body.guide.prices.length,1);
  assert.equal(res.body.guide.prices[0].store,'Croma');
  assert.equal(res.body.guide.prices[0].price,395);
  assert.equal(res.body.guide.verdict,'Consider');
});
