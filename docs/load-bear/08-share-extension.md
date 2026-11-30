# Share to Load Bear (iPhone Share Extension)

Status: built and tested on a real iPhone (iOS 26) from a hand-made Xcode target on 26 October. The target is
now part of the committed project and is built by the automatic TestFlight workflow.

## What it does (Give to Bear, from 30 November)

Load Bear appears in the iPhone share sheet for text, links, photos and PDFs. Choosing it shows, inside the share sheet, what Bear
will do: "Add 3 items to Woolies", "Save school notice", "Call the dentist". She can move a list's items to another of her lists or
a new one, or fix the words Bear read, then Save. Opening Load Bear from the "Saved to Load Bear" notification opens exactly what
was saved.

## How it works

1. `ShareExtension/ShareViewController.swift` runs inside the share sheet and never uses the network. It reads text and links as
   they are, photos with Apple's on-device text recognition (Vision) and PDFs with their own text (PDFKit, first 4 pages).
2. It works out what Bear will do with Load Bear's own rules, run on the phone: `native-loadbear/Shared/bear-core.js` (bundled
   from `lib/bear/native/core.ts` by `scripts/build-native-core.mjs`) in JavaScriptCore, against her lists as the app last synced
   them (`native/sync.json` in the App Group). The same list router as Drop Bear, so the preview is what happens.
   - A photo or PDF that is a list (a grocery screenshot) is saved as the words read from it. One that isn't (a bill, a form, a
     letter) is sent as the file itself through the existing document path, which reads it properly and keeps the bill check
     screen. An opt-out-only school notice is "Save school notice": kept as a record, no task.
   - A question is shown only when two of her lists fit equally (the answer decides where it goes). Bear's limit of three
     questions per responsibility is kept by the app's agent as before.
3. On Save it writes the share into the App Group (`inbox/<capture id>/`, files first, `payload.json` last) BEFORE the sheet
   closes, and posts "Saved to Load Bear". The capture id is made on the phone.
4. When Load Bear opens, `ShareInbox` (SceneDelegate) hands it to the web app, which saves it with
   `POST /api/bear/share/commit` (words) or the document upload plus `PUT /api/bear/share/commit` (files). Load Bear records
   each capture id, so a retry (the app closed half-way, the network dropped) returns what was already saved instead of adding it
   twice. Sharing the same thing again on purpose is a new id. The phone's copy is removed only once Load Bear confirms
   (`captureDone`).
5. The notification opens `/bear/opening?capture=<id>`, which waits for the save and then opens the list
   (`/bear/brain?open=<list>`), the responsibility (`/bear/brain/<task>`), or the kept notice (`/bear/saved/<capture>`).
6. Where it came from is kept on the capture (`source`): the link if there was one, when it was shared, and when the original was
   made if the phone knew (a photo's EXIF date, a PDF's creation date). Neither is ever used as the date of an event in it. iOS
   does not tell a share extension which app it came from, so that is left blank rather than guessed.

Older app builds (before this change) still send `{text, files}` and are handled as before.

## Known limits

* Saving into Load Bear happens when the app next opens (the share sheet has no signed-in session). Until then the share is safe
  on the phone and the confirmation says so.
* If you are signed out when the app opens, the share waits on the phone until you sign in.
* Only the first file of a multi-photo share goes through the document path.
* Messenger and WhatsApp usually offer Share for photos and links, not plain text messages.
* A Share Extension counts as app functionality for App Review; privacy answers must say shared content is sent to Load Bear's
  servers (and the AI provider for documents) only when you share it.

## Xcode set-up

The `ShareExtension` target is in the committed Xcode project. It builds `ShareExtension/ShareViewController.swift` and
`Shared/BearShared.swift`, bundles `Shared/bear-core.js`, targets iOS 15.0 and shares the App Group `group.au.loadbear.app` with the
app. Nothing needs adding by hand in Xcode.

## Test checklist (on a real iPhone)

1. Messages: select "Milk, eggs, bread" and share to Load Bear. Expect "Add 3 items to Woolies" (or your grocery list), Save, then
   tap the notification: the list opens with them in it.
2. Photos: share a screenshot of a grocery list. Expect the items read off it and the same list.
3. Files or Mail: share an opt-out-only school notice PDF. Expect "Save school notice"; the notification opens the kept notice.
4. Share "Milk, eggs, bread" on one line and "Call the dentist" on the next. Expect the list line and a separate task line.
5. Change the list in the share sheet ("Change list") to another list or a new one; it lands there.
6. Share, then force-quit Load Bear before opening it; open it twice. The items appear once.
7. Photos: share a photo of a bill. Expect "Save photo for Bear", then the bill check screen in the app.
8. Share something unsupported (a Word file): expect "Bear can't read that".
