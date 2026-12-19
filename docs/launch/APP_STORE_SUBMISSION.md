# Load Bear: App Store submission pack

Copy and paste these into App Store Connect (appstoreconnect.apple.com → Apps → Load Bear). Character limits are Apple's.
Nothing here claims more than the app does today.

## What's automated, and what's left

The GitHub workflow "Load Bear App Store listing" (`.github/workflows/loadbear-app-store.yml`) fills in sections 1–3 and 6 from `docs/launch/app-store-listing.json`. It also attaches the newest TestFlight build, sets the price to free and Australia only, and adds the review notes. It runs whenever those files change and after every iPhone build. It never fills in sign-in details or contact details, because this repository is public.

Left for the owner:

1. **A phone number for the App Review contact.** Apple takes the contact (your name and email come from the developer account) and the reviewer sign-in (sealed in `docs/launch/review-sealed.json`) only together with a phone number. Once one is sealed in, the next run sets all of it.
2. **App Privacy (section 4).** Answer it once in App Store Connect. Apple has no API for it.
3. **Submit.** Claude can start it once 1 and 2 are done. You can also run Actions → "Load Bear App Store listing" with mode `submit`.

Optional: Delete account already removes all data and locks the sign-in. To also remove the email address from the sign-in list, paste `supabase/migrations/20261219120000_bear_delete_my_login.sql` once into the Supabase SQL editor.

## 1. App information

| Field | Value |
|---|---|
| Name (30) | Load Bear |
| Subtitle (30) | Carry less of the family load |
| Bundle ID | au.loadbear.app |
| SKU | loadbear-ios-1 |
| Primary category | Productivity |
| Secondary category | Lifestyle |
| Content rights | Does not contain, show or access third-party content (links open in Safari) |
| Price | Free (Australia first; add other countries later) |
| Privacy policy URL | https://enough-public-zuue.vercel.app/bear/privacy (switch to https://app.getloadbear.app/bear/privacy once that address works) |
| Support URL | https://getloadbear.app (it must show a way to contact you, such as an email address) |
| Marketing URL (optional) | https://getloadbear.app |
| Copyright | 2026 [your legal name or business name] |

## 2. Version 1.0 text

**Promotional text (170)**

> Tell Bear everything on your mind. It sorts it, gets things ready and reminds you at the right time, so you're not the one holding it all.

**Description (4000)**

> Load Bear takes the mental load off busy parents.
>
> Drop Bear: type, say or photograph what's on your mind (a school note, a bill, "dentist for Mia", "milk"). Bear splits it into jobs, works out the dates and puts each one in the right place.
>
> Lighten Load: see what's ready for you, what's due now, what you can hand off and what you're still waiting on. When things get busy, skip missed days in one tap.
>
> Bear gets things ready: a drafted email to the school, the sign-up page for swimming, a shopping list, a calendar entry. You check it and do the last step. Bear never sends, books or pays anything for you. If something isn't right, tell Bear and it learns.
>
> Reminders that fit your week: Bear learns your busier days and the times that suit you, and reminds you before things are due, not when it's too late.
>
> Remind me at my shops: pick the shops you use and Bear reminds you of your list when you're nearby.
>
> Share to Bear: share a screenshot, photo, PDF or text from any app straight to Bear.
>
> Share Bear: ask someone to take a job off your plate.
>
> Your information is yours. Only you can see what you give Bear, you choose whether Bear may use AI to read it, and you can delete everything in Settings at any time.

**Keywords (100, comma-separated, no spaces after commas)**

> family,planner,mum,parent,reminders,to do,school,household,organiser,lists,mental load,chores,busy

**What's new** (leave empty for 1.0)

## 3. Age rating questionnaire

Answer **None / No** to every content question (violence, sexual content, profanity, drugs, gambling, horror, medical treatment information, and so on).

| Question | Answer | Why |
|---|---|---|
| Unrestricted web access | No | Links open in Safari. The app shows only Load Bear's own pages. |
| User-generated content shared publicly / messaging between users | No | Share Bear sends one job to one person she chooses. There's no public feed or chat between users. |
| Age assurance / parental controls | No | — |
| Advertising | No | — |

Expected rating: **4+** (the terms still ask that account holders are 18 or older).

## 4. App Privacy ("nutrition label")

**Do you or your third-party partners collect data from this app?** Yes.
**Used for tracking?** No, for every data type.
**Linked to the user's identity?** Yes, for every data type (everything is stored against her account).

| Apple data type | Collected | Purposes | What it is in Load Bear |
|---|---|---|---|
| Contact Info → Name | Yes | App Functionality | Her first name; children's first names she adds |
| Contact Info → Email Address | Yes | App Functionality | Sign-in |
| Contact Info → Phone Number | Yes | App Functionality | A helper's mobile number she enters for Share Bear |
| Health & Fitness → Health | Yes | App Functionality | Allergies she chooses to record for her children |
| Location → Precise Location | Yes | App Functionality | Her home location when she taps "I'm at home", and the shops she saves |
| User Content → Emails or Text Messages | Yes | App Functionality | Emails she forwards to her Bear address; text she shares to Bear |
| User Content → Photos or Videos | Yes | App Functionality | Photos and screenshots she gives Bear |
| User Content → Other User Content | Yes | App Functionality | Jobs, lists, notes, PDFs, calendar events she connects |
| Identifiers → User ID | Yes | App Functionality | Her account ID |
| Usage Data → Product Interaction | Yes | App Functionality, Product Personalisation | What she marks done or puts off, so Bear learns her busy days and timing |

Not collected: Financial Info (bills keep biller, amount and reference only, so declare it here only if you decide that counts), Contacts, Browsing History, Search History, Purchases, Diagnostics, Sensitive Info, Device ID, Advertising Data.

These match `native-loadbear/ios/App/App/PrivacyInfo.xcprivacy`.

## 5. App Review information

**Sign-in required:** Yes. Use the reviewer account (email and password are in the private file I gave you, never in this repository).

**Contact:** your name, phone and email.

**Notes for the reviewer** (paste as is):

> Load Bear helps parents keep track of family and household jobs. The reviewer account is already set up with sample jobs.
>
> To try the main features:
> 1. Drop Bear (bottom left): type "Pay the water bill $90 by Friday, and buy bread" and tap the button. Bear splits it into two jobs with dates.
> 2. Lighten Load (bottom middle): see jobs grouped as Ready for you, Due now, Hand it off and Still waiting.
> 3. Bear Brain (bottom right): open "Follow up with school about excursion" to see a drafted email Bear prepared. Under it, "Something's wrong" and "Dismiss" let the person correct Bear.
> 4. Share to Bear: in Photos or Safari, tap Share → Load Bear to send a screenshot or page to Bear (iOS share extension).
> 5. Remind me at my shops: in Bear Brain, open the shopping list and tap "Remind me at my shops". This uses Apple Maps to pick a shop and region monitoring to remind her when she's nearby.
> 6. Settings (gear icon): "Let Bear use AI" switch, Privacy policy, Terms of use, and "Delete my account", which deletes the account and everything in it.
>
> Permissions:
> - Notifications: reminders before things are due.
> - Location "Always": only for "Remind me at my shops". The iPhone monitors the regions of the shops she chose and shows a reminder when she arrives, even when the app is closed. Where she goes isn't stored or sent anywhere. The app works fully without it.
> - Camera, Photos, Microphone and Speech: to photograph a note, choose a screenshot, or say what's on her mind.
>
> AI: before any AI is used, the app asks for permission and names the provider (Anthropic, United States). Without permission the app still works on its own rules.
>
> Bear never sends, books or pays anything. It prepares drafts and links, and the person does the final step.

## 6. Screenshots

The 6.9-inch iPhone set (1320 × 2868) is in `docs/launch/screenshots/`. Upload them in number order. Apple scales them for smaller iPhones. If you also offer the app on iPad, an iPad set is needed too (the app currently targets iPhone).

## 7. Before you press Submit

- [ ] `SUPABASE_SERVICE_ROLE_KEY` is set in Vercel, so "Delete my account" removes the sign-in too (Apple checks this). Then test it once with a spare account.
- [ ] `NEXT_PUBLIC_BEAR_SUPPORT_EMAIL`, `NEXT_PUBLIC_BEAR_OPERATOR`, `NEXT_PUBLIC_BEAR_ABN` and `NEXT_PUBLIC_BEAR_PLACE` are set in Vercel, so the privacy policy and terms name you and give a contact.
- [ ] Your lawyer has reviewed `/bear/privacy` and `/bear/terms` (see `LEGAL_REVIEW.md`).
- [ ] The latest TestFlight build (with the offline screen and privacy manifest) is chosen under "Build".
- [ ] Export compliance: the app already declares no non-exempt encryption (`ITSAppUsesNonExemptEncryption = false`).
- [ ] Release: choose "Manually release this version" so you decide the launch day.
