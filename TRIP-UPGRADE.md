# SyncTrip rollout

Apply supabase/migrations/015_trip_planning.sql after migration 014 in staging before deploying the app. New trip creation, guest invitation previews, expense saving and push subscriptions use this migration. Verify the flows with two staging accounts before promoting.

## Optional Web Push

1. Generate a VAPID key pair with npx web-push generate-vapid-keys. Set NEXT_PUBLIC_VAPID_KEY at build time. Store VAPID_PRIVATE_KEY, VAPID_CONTACT (a mailto address), SUPABASE_SERVICE_ROLE_KEY and a random ACTIVITY_SECRET on the server. Keep all private keys out of source control.
2. Enable a Supabase Database Webhook for INSERT on public.trip_activity. Send the standard JSON payload by POST to https://YOUR_DOMAIN/api/activity-alert with Authorization set to Bearer followed by a space and the ACTIVITY_SECRET value.
3. Run a production build over HTTPS. Open the trip board and enable Trip alerts. Add an item from a second account. Verify the notification opens the dashboard. Toggle alerts off on shared devices before signing out. The current endpoint supports Google FCM, Mozilla and Apple Web Push.
4. Without the public key, the opt-in control stays hidden. The development server disables the service worker.

## Behavior to verify

- Create a trip with and without dates. Open an invite while signed out, check only name and destination are displayed, sign in, join and vote.
- Generate a plan and review it before saving. Estimates use saved closed weekdays, walking or driving travel times, meal windows, a limit of four, six or eight stops depending on pace and existing schedule entries. Verify opening hours and reservation times manually.
- Paste a confirmation in Add Place. Check the extracted reference before saving. Email inbox access is not required.
- Record JPY 12,500 at 0.02568 MYR per JPY and verify MYR 321.00. Latest rates come from Frankfurter on request. Saved rates can be manually edited.
- Open Lists and Expenses online before disconnecting. Complete one unchecked task offline. Reopen the trip online and check that the completion syncs. Expenses stay read-only while offline. Profile sign-out clears all cached copies and unsynced changes.
- Replace existing operator and effective date placeholders in the privacy and terms pages before public launch.

Screenshots in screenshots/ use a synthetic Kyoto trip. Home and demo screenshots use public UI. Trip screenshots use browser fixtures for Supabase responses.


## Live planning, dashboard and budgets

Apply migration 016 after 015 before shipping the updated itinerary and budget controls. The migration adds trip_activity to the supabase_realtime publication if the publication is present. Enable Realtime for this table in Supabase if the publication was unavailable during migration. Trip activity inserts trigger refreshes for connected members. Other changes still use focus and 30-second refreshes.

In staging, open one trip in two separate browser profiles. Vote from one, then check the other updates. Preview the same itinerary on both devices and save once. A stale proposal must be rejected. Change a group budget as owner and confirm a member cannot change it. The Today view follows the device calendar. Shorter routes use straight-line distances and preserve the first and last stops and timed entries.

Run npm test for local PostgreSQL and planner tests. Run npm run test:browser with Chrome installed and ports 3198 and 3199 free. The browser test starts its own development server using local sample data. Set CAPTURE=1 to regenerate screenshots/tools.

## Trip tools and currency changes

Apply 017_trip_tools.sql and then 018_currency_guard.sql after 016 in staging. New trip creation now calls create_trip_with_currency. The currency stays fixed while the trip has a budget or expenses. For a purchase abroad use the original currency and a conversion rate on the expense form.

- Date poll responses are visible to fellow trip members. Only an owner can change the actual trip dates. Existing itinerary day numbers are preserved. Check reservations manually after a date change.
- Documents use a personal, row-restricted PostgreSQL table. Uploaded files are limited to 2 MB each and stored as base64. This is account access control, without end-to-end encryption. Leaving the trip or deleting a membership deletes the associated documents. The wallet requires a connection. Confirm backup retention, storage limits and recovery policy before inviting real travelers to store files.
- The receipt reader downloads the English Tesseract engine and model from this app on demand. Scans run in the browser. Only explicitly confirmed totals enter the form. Test real receipts in the intended currencies and devices. Unrecognized receipts can be entered manually.
- The recommender scores saved places by votes, shared words and categories, proximity to planned stops and rain risk. It does not consult an external AI service. Indoor labels are keyword estimates. Nearby searches open Google Maps, where users should verify venue details.
- WhatsApp links contain the displayed text. They do not automatically send messages or include private files or booking references. Check the preview before opening WhatsApp.
- The language selector stores a preference cookie. English, Malay and Simplified Chinese cover the home page, primary account and planning flows, and trip tools. Some secondary screens, error messages and policy text remain in English.
- Before rollout, test two real staging users, a guest, removing a member, the upload and download paths, and Realtime reconnects. Automated checks use local Postgres and browser fixtures. Verify operator details and publish real privacy and terms information before launch.

## Review after implementation

| Priority | Remaining check | How to verify |
| --- | --- | --- |
| Before real bookings | Access to personal tickets | Upload from account A and check the list and download as account B. Confirm a removed member cannot download their old ticket after rejoining. Use sample files until file retention and backups are agreed. |
| Before inviting groups | Realtime and push on staging | Keep one device in the background, vote on another, then reconnect. Confirm the latest answer appears once and alerts stop after opt-out. |
| Before launch | Privacy and account deletion | Complete the operator, contact, age and jurisdiction fields. Test export, leaving a trip, and account deletion against staging records. |
| Before relying on receipt scans | Local receipt formats | Try rotated, low-light, blurry and multilingual receipts. Include discounts, service charges, tips and decimal commas. Check whether the detected amount and currency match the printed grand total. |
| Next iteration | Mobile usability and language coverage | Test on a physical Android phone and an iPhone. Check narrow screens and larger text. Review remaining English labels in settings, forms, notifications and errors with native speakers. |
| Next iteration | Trip dates in different time zones | Compare devices on either side of midnight. Today currently uses device time. Consider a destination time zone for trips spanning multiple countries. |

The offline queue covers checking off unfinished tasks on a previously opened list. It does not queue new expenses, files or itinerary changes. After reconnecting, reopen the trip before signing out. Signing out clears pending local changes.
