# IntelloByte Office: expenses and internship letters

Copy `.env.example` to `.env.local` and fill in your Supabase URL and publishable key. Run `npm install` once, then `npm run dev`, and open http://localhost:3005.

- **Roles and descriptions:** `lib/roles.ts` (or add your own inside the app; those are stored in Supabase)
- **Letter wording, positions and PDF:** `lib/letter.ts`
- **Letterhead artwork:** `public/letter/` (the PDF prints; the PNG is the on-screen preview, so replace both together)
- **Database tables and access rules:** `supabase/schema.sql` (letters), then `supabase/expenses.sql` (expenses). Run each once in the Supabase SQL Editor.
- **Expenses:** `app/expenses.tsx`, `app/expense-form.tsx`, `lib/expenses.ts`. Categories are in `lib/expenses.ts`.
- **Reading screenshots:** `app/api/scan/route.ts` sends the picture to Google Gemini. It needs `GEMINI_API_KEY` in `.env.local` and in the host's environment variables (Vercel > Settings > Environment Variables).
- **Sharing from GPay or PhonePe:** `app/manifest.ts` and `public/sw.js`. Works on Android after the live https site is installed from Chrome. iPhones do not support it; add the screenshot with the file button there.
- **Check everything:** `npm test`

To put it online, host it anywhere that runs Next.js with the two values in `.env.local`, then set that
address as the Site URL in Supabase under Authentication > URL Configuration.

To add a colleague: they create an account in Supabase under Authentication > Users, then run this in the SQL editor:

```sql
insert into staff select id from auth.users where email = 'colleague@example.com';
```
