# For the lawyer: Load Bear privacy policy and terms

Load Bear is an iPhone app and website for Australian parents. It keeps track of family and household jobs. It is free, has no ads and does no tracking. The two pages below were written to describe what the app actually does. Neither has had legal review yet.

- Privacy policy: https://enough-public-zuue.vercel.app/bear/privacy (source: `app/bear/privacy/page.tsx`)
- Terms of use: https://enough-public-zuue.vercel.app/bear/terms (source: `app/bear/terms/page.tsx`)

The operator name, ABN, state and contact email appear on both pages once they are set in Vercel (`lib/bear/operator.ts`). Until then the pages say "the Load Bear team" and leave the other details out.

## Facts the pages rely on

- **Data held:** name, email, content she gives the app (text, voice transcripts, photos, PDFs, forwarded emails), children's first names, ages, schools and allergies (optional), helpers' names and mobile numbers (Share Bear), bill details (no card or bank details), saved shops and home location, connected calendar events (title and day only), push notification token, and usage events used to adapt timing.
- **Overseas recipients (APP 8):**
  - Anthropic (US): AI reading and web lookups, only after in-app consent.
  - Vercel: hosting.
  - Supabase: database and authentication.
  - Apple: push notifications.
  - Microsoft or Google: only if she connects a calendar.
  - Resend: inbound email.
  - Twilio: an SMS she asks Share Bear to send.
  - OpenStreetMap Nominatim: shop-name searches only.
- **AI consent:** asked in onboarding (and once for existing users), with a switch in Settings. Without it, no AI calls are made for that person.
- **Deletion:** Settings → Delete my account removes all records and files and, when the server key is configured, the sign-in. Backups at providers expire on their own schedule.
- **The app never sends, books or pays anything on her behalf.** It prepares drafts and links.

## Questions to settle

1. **Privacy Act coverage:** does the small business exemption apply? The policy follows the APPs regardless. Children's allergy details may be health information, which is sensitive information. Is the consent captured adequate?
2. **APP 8:** is the overseas disclosure wording enough, and should we name the countries more precisely, or rely on APP 8.2(b) consent through the AI question?
3. **Children's data:** the app is for adults, but parents enter details about their children. Do the proposed Children's Online Privacy Code or the 2024 Privacy Act amendments affect this?
4. **Terms:** the ACL guarantee wording, the limitation of liability, the governing law (currently taken from the operator's state setting, otherwise "Australia"), and the 18+ requirement.
5. **Spam Act:** Share Bear texts a helper the user names, at her request. Is this a commercial electronic message? It shouldn't be, but please confirm.
6. **Retention:** do we need a stated period for backups (Supabase point-in-time recovery) or for usage events?
7. **Data breach response:** the Notifiable Data Breaches wording, if the exemption applies.

## Needed from you before launch

- Legal name, ABN and state of the operator, and a support email address. Then set `NEXT_PUBLIC_BEAR_OPERATOR`, `NEXT_PUBLIC_BEAR_ABN`, `NEXT_PUBLIC_BEAR_PLACE` and `NEXT_PUBLIC_BEAR_SUPPORT_EMAIL` in Vercel.
