# SyncTrip rollout

Apply supabase/migrations/015_trip_planning.sql after migration 014 in staging before deploying the app. New trip creation, guest invitation previews, expense saving and push subscriptions use this migration. Verify the flows with two staging accounts before promoting.

## Optional Web Push

1. Generate a VAPID key pair with npx web-push generate-vapid-keys. Set NEXT_PUBLIC_VAPID_KEY at build time. Store VAPID_PRIVATE_KEY, VAPID_CONTACT (a mailto address), SUPABASE_SERVICE_ROLE_KEY and a random ACTIVITY_SECRET on the server. Keep all private keys out of source control.
2. Enable a Supabase Database Webhook for INSERT on public.trip_activity. Send the standard JSON payload by POST to https://YOUR_DOMAIN/api/activity-alert with Authorization set to Bearer followed by a space and the ACTIVITY_SECRET value.
3. Run a production build over HTTPS. Open the trip board and enable Trip alerts. Add an item from a second account. Verify the notification opens the dashboard. Toggle alerts off on shared devices before signing out. The current endpoint supports Google FCM, Mozilla and Apple Web Push.
4. Without the public key, the opt-in control stays hidden. The development server disables the service worker.

## Behavior to verify

- Create a trip with and without dates. Open an invite while signed out, check only name and destination are displayed, sign in, join and vote.
- Generate a plan and review it before saving. Estimates use saved closed weekdays, walking or driving travel times, meal windows, a six-stop daily limit and existing schedule entries. Verify opening hours and reservation times manually.
- Paste a confirmation in Add Place. Check the extracted reference before saving. Email inbox access is not required.
- Record JPY 12,500 at 0.02568 MYR per JPY and verify MYR 321.00. Latest rates come from Frankfurter on request. Saved rates can be manually edited.
- Open Lists and Expenses online before disconnecting. Check both read-only views and verify that profile sign-out clears snapshots.
- Replace existing operator and effective date placeholders in the privacy and terms pages before public launch.

Screenshots in screenshots/ use a synthetic Kyoto trip. Home and demo screenshots use public UI. Trip screenshots use browser fixtures for Supabase responses.

