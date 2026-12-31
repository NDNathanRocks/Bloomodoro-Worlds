# What only the account owner can do

Nothing here is done yet. The only cost is Apple's $99 a year. Never paste a password or key into a chat or into this public repo.

## 1. Try the new look
The redesign is built into the app on this branch: Home with its four tabs, the timer bar that gets out of the way, a light pastel look and an optional dark one (You, then Look). All three lock screen styles are in, and people pick one under You, then "Lock screen flower".

While a round runs, the lock screen picture moves on twelve times. The countdown never needs the app, but the picture only moves while the app is still running. Moving it with the app closed needs Apple's push service, which comes after step 3.

## 2. Make a support Gmail
1. Create a new Gmail just for the app. Don't use a personal one, because this address is public in the App Store.
2. Turn on 2-Step Verification.
3. Send yourself a test message, then share the address so it can go in the app and the privacy page. Apple requires a published contact and quick answers to reports, since the app has public chat.

## 3. Join the Apple Developer Program ($99 a year)
1. Turn on two-factor authentication for your Apple Account.
2. Install the **Apple Developer** app on your iPhone. Open Account, then Enroll Now.
3. Choose **Individual**. Use your exact legal name, a real street address (no P.O. box) and your own card. Have a driver's license or passport ready, and finish on the same iPhone.
4. Your legal name will show as the seller in the App Store. If you don't want that, stop here: showing a company name needs a registered company.
5. Once approved, say so. Next come the app ID `com.bloomodoro.worlds` (it can't change after release), Sign in with Apple and push updates.

## 4. Keep the free server and database awake
Render's free server sleeps after 15 quiet minutes. Supabase's free database can pause after about a week of little use. One free timer covers both, because this address also reads the database.

1. Make a free account at https://cron-job.org.
2. Create a cron job with the address `https://bloomodoro-worlds.onrender.com/api/worlds`.
3. Set it to every 10 minutes, save, and use "Test run". The first test may time out while the server wakes; run it again a minute later.
4. Turn on the email for failures.
5. In Render, check this is the only free service running. The free 750 hours a month cover one always-on service (a month is up to 744 hours).
6. If Supabase ever emails that the project is paused, open it and press Restore.

This is a workaround, not a promise: Render can still restart a free server at any time, and advises against free servers for production. A restart in the middle of a round is now tested to recover.

## 5. Approve putting this branch live
The iPhone app can't talk to the live site until `ios-foundation` is merged and deployed. Until then its test build uses the offline demo.
