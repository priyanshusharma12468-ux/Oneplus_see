import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getAIProvider, setAIProvider } from '../src/services/aiProvider.service.js';
import { detectImageMimeFromBuffer, validateUploadedImage } from '../src/utils/imageValidation.js';

const app = createApp();

test('GET /api/health returns 200 and consistent envelope without leaking secrets', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.match(res.headers['cache-control'],/no-store/);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.integrations, undefined);
  assert.equal(res.body.environment, undefined);
  assert.equal(res.body.GEMINI_API_KEY, undefined);
  assert.equal(res.body.SUPABASE_SERVICE_ROLE_KEY, undefined);
});

test('protected routes reject missing Bearer tokens with 401', async () => {
  const prevBypass = process.env.DB_BYPASS;
  process.env.DB_BYPASS = 'false';
  try {
    const res = await request(app).get('/api/scans');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  } finally {
    process.env.DB_BYPASS = prevBypass;
  }
});

test('public image analysis route accepts requests without sign-in', async () => {
  const res = await request(app).post('/api/scan');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'IMAGE_REQUIRED');
});

test('public image analysis returns Gemini results without exposing the API key', async () => {
  const originalProvider = getAIProvider();
  setAIProvider({
    async generate() {
      return {
        parsedJson: {
          category: 'general',
          title: 'Test image',
          summary: 'A test image for API route validation.',
          visibleTextPresent: false,
          containsFood: false,
          needsExternalSpecs: false,
          confidence: 0.9,
          details: [{ label: 'Subject', value: 'Test image', kind: 'visual' }],
          suggestedQuestions: [],
        },
        text: '',
        usage: { inputTokens: 1, outputTokens: 1, estimatedCostUsd: 0 },
      };
    },
  });

  try {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
    const res = await request(app)
      .post('/api/scan')
      .field('mode', 'vision')
      .attach('image', pngHeader, { filename: 'test.png', contentType: 'image/png' });

    assert.equal(res.status, 201);
    assert.equal(res.body.title, 'Test image');
    assert.match(res.body.imageUrl, /^data:image\/png;base64,/);
    assert.equal(res.body.GEMINI_API_KEY, undefined);
  } finally {
    setAIProvider(originalProvider);
  }
});

test('POST /api/auth/login validates email and password via Zod', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'not-an-email', password: '' });

  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(res.body.error.details));
});

test('CORS blocks disallowed origins with 403', async () => {
  const res = await request(app)
    .get('/api/health')
    .set('Origin', 'https://malicious-site.example');
  assert.equal(res.status, 403);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'CORS_FORBIDDEN');
});

test('unknown routes return consistent 404 JSON envelope', async () => {
  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

test('image magic-byte validator accepts valid PNG/JPEG and rejects spoofed buffers', () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
  assert.equal(detectImageMimeFromBuffer(pngHeader), 'image/png');

  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  assert.equal(detectImageMimeFromBuffer(jpegHeader), 'image/jpeg');

  const spoofedFile = {
    mimetype: 'image/png',
    size: 20,
    buffer: Buffer.from('not really a png image!'),
  };
  assert.throws(() => validateUploadedImage(spoofedFile, 1024 * 1024), /does not match/);
});

test('photo questions return a dedicated answer independently of the general summary',async t=>{
  const previous=getAIProvider();
  t.after(()=>setAIProvider(previous));
  const question='What colour is the rectangle?';
  setAIProvider({
    async generate({prompt}) {
      return {parsedJson:{category:'general',title:'Rectangle',summary:'A geometric illustration.',
        directAnswer:prompt.includes(question)?'Blue.':'',details:[],confidence:0.96},usage:{}};
    },
  });
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const res=await request(app).post('/api/scan').field('mode','auto').field('prompt',question).attach('image',png,'photo.png');
  assert.equal(res.status,201);
  assert.equal(res.body.prompt,question);
  assert.equal(res.body.directAnswer,'Blue.');
  assert.equal(res.body.summary,'A geometric illustration.');
});

test('unknown API routes do not echo query data or malformed request IDs',async()=>{
  const res=await request(app).get('/api/unknown?value=private-example').set('X-Request-Id','private example');
  assert.equal(res.status,404);
  assert.doesNotMatch(res.text,/private-example/);
  assert.notEqual(res.headers['x-request-id'],'private example');
});
