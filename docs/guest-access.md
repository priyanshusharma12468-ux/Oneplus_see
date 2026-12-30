# Guest access

Apply `supabase/migrations/009_guest_usage.sql` to the same Supabase project as Auth before deploying the client and API together. The migration is additive and safe to rerun. The server requires the service role key. Never expose it in the frontend. Keep the existing email OTP configuration and library migration.

Serve the API on the same site over HTTPS. The server issues a random HttpOnly cookie at GET /api/guest. Only the digest is stored. The tab's separate X-Luminous-Guest secret controls access to temporary content and cannot reset the counters. Requests without a registered quota cookie cannot use metered services. The API allows 12 new guest sessions per network address per hour. Configure proxy trust for the deployment. Cookie deletion or a new device can start a new allowance. This is a browser quota, not proof of a person's identity.

Scans and messages have independent limits of 2 and 6. An image sent to chat uses both. Object identification, camera captures, comparisons, Smart Buy photo matching, simulation, agent reanalysis and SeeThrough share the scan quota. Background product lookup is off for guests. Live voice requires verified sign-in because a direct provider session cannot meter individual turns. OCR translation and local-only processing do not count as object scans.

Use a stable X-Request-Id for retries. The database locks the guest row, reserves capacity for up to five minutes and records completed IDs. Duplicate completed requests are rejected without another charge. Errors release the hold and disconnects before response completion trigger a best-effort refund. A client-side failure after the server has sent a complete response cannot be detected. Do not use a client-supplied success acknowledgment for billing.

Guest history is temporary. Email sign-in migrates available local scans and server-resident records using stable IDs. Records lost to a cold start cannot be migrated. Pending requests are held in memory for up to ten minutes and are discarded on a full page reload. The quota survives reloads and sign-out. Keep guest retention separate from rotating the IP abuse counter.

Run `node --test server/tests/guest.test.js` with server development dependencies installed. This exercises the actual SQL using embedded PostgreSQL, simulated AI and a mocked Supabase Auth verification result. Verify a real OTP and check the counters again after sign-out in staging.
