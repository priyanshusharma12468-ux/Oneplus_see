# Smart Buying

Open /shopping from Profile, the Shopping shortcut in History or a product result. The original single-model lookup at /api/smart-buy remains separate. No new camera mode is registered.

## Server configuration

Use the existing server environment or deployment secrets. Never put provider keys in VITE variables.

- GEMINI_API_KEY needs access to Google Search grounding and streaming generation. GEMINI_MODEL_FAST handles extraction and research. Configure GEMINI_MODEL_REASONING for complex assessments. The two settings can resolve to the same model. Provider quotas and charges apply.
- Optional SERPAPI_API_KEY enables Google Shopping and up to three Google Immersive Product lookups per search, in parallel with grounding. Enabling a key already used by Lens also enables shopping requests and consumes that plan's quota. Without it the app relies on Google citations and may have no direct seller links or images.
- The frontend uses the existing API base, identity headers and account storage. Stream POST /api/smart-buy/research as application/x-ndjson without proxy buffering. The server stops after 54.5 seconds to fit the current deployment duration. Research uses one grounded call (at most one temporary failure fallback) and one batched ranking stream. Existing IP limits and a per-process concurrent request guard apply. Configure hard billing caps with providers.
- No new Supabase tables, storage buckets, scheduled jobs or payment permissions. History is device-local and opt-in. Guest storage lasts for the tab. Browser profiles shared by several people are not secure vaults.

## How the shortlist works

Use the free-text parser or enter filters manually. Confirm the extracted maximum, category and required terms before researching. Required specifications use literal matching with case, punctuation and unit spacing normalization. A larger capacity does not automatically satisfy a smaller exact capacity. Purpose, years and freeform notes influence AI assessment. Put hard requirements in the required fields. Prices are listed prices in the selected currency and exclude unknown checkout costs.

Each product needs an exact model string, seller price and supported specification. A Gemini grounding segment is a cited portion of generated text, not an independently scraped retailer page. The server checks the model, currency, amount, seller and evidence references. Only direct structured seller records get a Buy now action. A specific model query can show separate unranked SerpApi seller previews before Gemini finishes. The server checks explicit terms and budget, but does not independently visit merchant pages. Google citations link back to their cited sources. Sparse or ambiguous sources can yield zero offers. Ratings, opinions and AI interpretations are not product guarantees.

The score is 100 times total earned points divided by possible points, rounded to one decimal place. Filters and budget are checked before scoring. Priority, product category and use horizon change weights. The value factor compares the lowest qualifying price to the current price. Other quality factors require both a supported fact and a positive model assessment. Inspect each card for points and the underlying evidence. Unknown quality factors have zero weight. A structured seller offer earns 15 evidence points and a cited price earns 7.5. A reported in-stock listing contributes 5. A selected quality priority weighs 25, while Value increases the price factor from 12 to 35. Early rankings may move as new candidates arrive. Reordering, tightening the cap and selected refinements reuse the current shortlist without another API call.

An uploaded photo is sent only to the authenticated filter extraction route. Confirm the suggested model before research. Identification does not prove a listing matches the photo. A quota failure still permits local text extraction and explicitly labeled retailer searches. These links are never ranked results. A working Gemini quota is needed for full research including the ranking stream, even with SerpApi configured.

Watchlists preserve explicit saves and up to 30 on-demand observations per item. Price-drop notices appear only after an enabled recheck matches the same product and region. Opt-in history keeps up to ten searches for seven days. Bookmarks, likes, custom collections and explicit research snapshots are retained separately. Reopened snapshots show their original check times. Deleting research history keeps explicit saves. Disable personalization to stop using saved preferences. No model training takes place.

## Checks

Run node --test shopping.test.js server/tests/shopping.test.js and npm run build. With provider quota, try an exact model in your region and inspect the cited variant, price, timestamp, seller link, required facts and budget. Test cancellation, unavailable providers and over-budget results separately.

Provider references include [Google Search grounding](https://ai.google.dev/gemini-api/docs/google-search), [Google Shopping results](https://serpapi.com/google-shopping-api) and [Immersive Product stores](https://serpapi.com/google-immersive-product-api).
