# Interactive answers in Ask Luminous

Ask for an interactive CGPA calculator, an adjustable projectile trajectory, a weighted comparison, a binary search demonstration, a ten-question Java quiz, compound interest with a graph, an FCFS schedule or a monthly budget. Streaming text arrives before the optional tool. No extra mode or API key is needed.

## How tools work

- The chat agent flags useful interactions. Explicit tool requests also work without that flag. A separate authenticated, rate-limited request to `/api/learn/interface` uses Gemini structured output. The planner accepts one calculation or exercise family per tool with an ordered set of blocks. A second pass can repair an invalid plan. If generation fails the answer remains readable.
- `shared/interfaces.js` validates version 1 on the server and in the browser. The compiler supplies key-based bindings, input constraints, applicable blocks and allowed actions. Gemini cannot supply executable code, custom styles, event handlers or fetch targets. Function expressions run through the existing restricted parser and worker. Other simulations have bounded local loops.
- Up to 30 rows, 15 quiz items, 11 blocks and 120 plotted samples for ordinary datasets are supported. Bubble sort can have up to 436 steps. Function plots use the existing worker sampling limits. Educational models are simplified. Quiz answer keys and explanations come from the model and can contain mistakes.
- Comparison scores use your own ratings. Enter prices in one currency. Open Smart Buying to check product details. When comparing a scan, confirm extracted measurements against labels. A weighted score is a preference, never a verified product specification.
- Change individual fields locally. Use the tool's change field for a revision. Gemini receives the earlier specification and the request, without locally edited values. The main conversation also accepts follow-up edits to the most recent tool. Unsupported changes may require a new question. Up to 12 prior states are available for undo during the session.
- Use Save, then Chats → Saved tools to reopen. Storage is local to the browser and current account, with guest saves scoped to a tab. There is no Supabase learning-library dependency. Up to 20 tools can be saved. Resetting personal memory also removes stored tools. Reopening a tool resumes its step paused.
- Preview results before sharing them. Export downloads a results summary. Sharing a blank tool links to an approved starter with fresh defaults and no conversation contents. Generated exercises and diagrams have no blank starter.
- In Live opened from chat, choose Send frame and question to chat to send the current image and displayed question through the existing image chat flow. This ends Live. Frames are not automatically attached to text chat.

## Verification

Run `node --test interface.test.js` for schema, persistence, calculations, simulation steps, repairs and patch checks. Run `npm run build` to verify the lazy UI bundle. Mobile browser checks should include the full-screen view, undo, saved tools, quiz feedback, ranking changes, an invalid starter, and a factual question that does not request a tool.
