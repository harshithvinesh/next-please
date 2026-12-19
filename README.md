# Next Please

**Live:** https://next-please-delta.vercel.app ([try both screens](https://next-please-delta.vercel.app/?demo))

A token queue for clinics, salons and service counters. Patients scan a QR code, take a token and watch their turn on their own phone. Reception taps "Call next".

- `/` start page · `/?demo` both screens side by side
- `/?desk=ID#KEY` reception (keep this link private) · `/?q=ID` patient · `/?tv=ID` waiting-room screen

**Built with** Vite, plain JavaScript, and Supabase (Postgres functions + Realtime).

**Languages:** patients choose English, Telugu or Hindi; the phone remembers it. The words are in `src/i18n.js`: copy a block to add another language.

**How it stays safe:** the tables are closed to the API. Everything goes through six Postgres functions in `supabase/migrations/`. The reception key is stored only as a hash, and it sits after the `#` so it never reaches the server logs. Only token numbers are kept; queues nobody has used for 30 days are deleted.

**Limits:** the phone rings only while the page is open. The wait is an estimate from recent visits.

```
npm install
npm run dev     # http://localhost:4360
npm test        # runs a throwaway queue against the live database
```

With Docker:

```
docker compose up --build            # the built site on http://localhost:8090
docker compose --profile dev up dev  # live reload on http://localhost:4361
```

Both use the hosted Supabase database, so they need internet.

Pushing to `main` deploys the live site through Vercel. Database changes in `supabase/migrations/` are applied separately.
