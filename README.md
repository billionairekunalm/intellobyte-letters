# IntelloByte internship letters

Copy `.env.example` to `.env.local` and fill in your Supabase URL and publishable key. Run `npm install` once, then `npm run dev`, and open http://localhost:3005.

- **Roles and descriptions:** `lib/roles.ts` (or add your own inside the app; those are stored in Supabase)
- **Letter wording, positions and PDF:** `lib/letter.ts`
- **Letterhead artwork:** `public/letter/` (the PDF prints; the PNG is the on-screen preview, so replace both together)
- **Database tables and access rules:** `supabase/schema.sql` (already applied)
- **Check everything:** `npm test`

To put it online, host it anywhere that runs Next.js with the two values in `.env.local`, then set that
address as the Site URL in Supabase under Authentication > URL Configuration.

To add a colleague: they create an account in Supabase under Authentication > Users, then run this in the SQL editor:

```sql
insert into staff select id from auth.users where email = 'colleague@example.com';
```
