# Luminous search and study tools

Ask Luminous accepts typed questions, image attachments and short TXT or Markdown excerpts. The 4,000-character limit includes the question and filename. For longer documents, submit the relevant page as an image. Scanning a single legible exercise can also open the worked answer directly.

Chat clients can request application/x-ndjson to see partial replies. Only the final answer is stored. Evidence-dependent research waits for grounding. Chat sessions use the existing in-memory backend and may expire when it restarts. Save an answer to revisit it from Intelligence Center.

## Setup

Install dependencies from the root and server lockfiles. Use the existing Gemini configuration. Keep the shared directory alongside server and src when deploying. Configure YOUTUBE_API_KEY on the backend for discovery, restricted to YouTube Data API v3. Without it, the video panel offers a YouTube search link. Real video playback needs the YouTube iframe API to be allowed by the deployment's content security policy.

Apply [the learning library migration](../supabase/migrations/006_learning_library.sql) to the connected Supabase database to enable manual backup. Only authenticated Supabase users can save, restore or delete their private copy. Guest and device-only accounts use the existing local storage scope. Bookmarks are saved explicitly. Automatic learning progress and format preferences require Personal memory. Resetting local data does not delete a manual backup.

## Limits and checks

- Practice generation uses a second Gemini pass for review. These checks can miss errors. Supported numeric expressions also run in a restricted worker. Symbolic or prose answers use model review.
- Charts use user-provided values or calculated samples. Values are checked for presence, not independently verified against original documents. Check units, series and labels before relying on them. Function plots sample x between −20 and 20. Crossing markers can miss tangent roots and steep curves. Slopes and integrals are numerical approximations. Diagrams show conceptual relationships.
- Video search uses the selected language and a topic. Review the search phrase before opening an external search. The server filters video availability and ranks metadata. It does not read transcripts. Region hints come from browser locale and may differ from actual playback territory. Discovery request counters and the ten-minute cache are per server instance. Use the Google Cloud console for project-wide quota.
- Run node --test learning.test.js and npm run build from the repository root. Use the existing frontend and backend development commands for an interactive check.

API references include [YouTube search](https://developers.google.com/youtube/v3/docs/search/list), [video metadata](https://developers.google.com/youtube/v3/docs/videos/list) and [embedded player events](https://developers.google.com/youtube/iframe_api_reference).
