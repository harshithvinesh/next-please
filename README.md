# Next Please

**Live:** https://next-please-delta.vercel.app ([try both screens](https://next-please-delta.vercel.app/?demo))

A token queue for clinics, salons and service counters. Patients scan a QR code, take a token and watch their turn on their own phone. Reception taps "Call next".

- `/` start page · `/?demo` both screens side by side
- `/?desk=ID#KEY` reception (keep this link private) · `/?q=ID` patient · `/?tv=ID` waiting-room screen

- **Voice:** tap "Turn on the voice" on the waiting-room screen and it calls each token in Telugu, Hindi and English, using the voices that device has. If one is missing, the screen says so. Browsers need that tap again after a reload.
- **Alerts:** a patient can turn on a notification that arrives even with the page closed. On an iPhone the page must be added to the home screen first.
- **Pay by UPI:** reception enters the clinic's UPI ID and fee; patients get a button that opens GPay, PhonePe or another UPI app. The app never sees the money: reception checks it arrived and marks the token paid.

**Built with** Vite, plain JavaScript, and Supabase (Postgres functions, Realtime and one Edge Function that sends alerts).

**Languages:** patients choose English, Telugu or Hindi; the phone remembers it. The words are in `src/i18n.js`: copy a block to add another language.

**How it stays safe:** the tables are closed to the API. Everything goes through eight Postgres functions in `supabase/migrations/`. The reception key is stored only as a hash, and it sits after the `#` so it never reaches the server logs. Only token numbers are kept, plus the clinic's UPI ID and, for patients who turn alerts on, their browser's alert address until the visit ends; queues nobody has used for 30 days are deleted.

**Limits:** without alerts, the phone rings only while the page is open. The wait is an estimate from recent visits.

```
npm install
npm run dev     # http://localhost:4360
npm test        # runs a throwaway queue against the live database
```

To work on a full local copy instead (needs Docker and the Supabase CLI), run `supabase start`, then start the app or the tests with `VITE_DB_URL=http://127.0.0.1:55321` and `VITE_DB_KEY=<local publishable key>`.

With Docker:

```
docker compose up --build            # the built site on http://localhost:8090
docker compose --profile dev up dev  # live reload on http://localhost:4361
```

Both use the hosted Supabase database, so they need internet.

Pushing to `main` deploys the live site through Vercel. Database changes in `supabase/migrations/` and the `push` function in `supabase/functions/` are deployed separately, before the site. The function makes its own signing keys the first time it runs.
