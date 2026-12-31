# What only the account owner can do

Never paste a password or key into a chat or into this public repo. Settings named in `CAPITALS` go in Render: open the service, then **Environment**.

Done: Apple Developer Program, the app in App Store Connect, both app IDs, signing, and uploads to TestFlight.

## 1. Put the new version of the server live
The iPhone app can't reach the live server until `main` is deployed. Until then it works offline only. In Render, open the service and choose **Manual Deploy, Deploy latest commit**. This also updates the public website.

`main` was merged with `[skip render]`, so nothing was deployed by itself. The next ordinary push to `main` will deploy.

## 2. Settings to add in Render
- `SUPPORT_EMAIL`: a new Gmail just for the app. It is public on the policy pages and in the app. Apple requires a contact.
- `ADMIN_KEY`: a long random password you make up (16 or more characters). It opens `/admin.html` on the website, where you read reports, remove posts and close accounts. Look at it daily: the terms promise a review within 24 hours.
- `GOOGLE_IOS_CLIENT_ID`: from step 3. The Google button stays hidden in the app until this is set.
- `APPLE_TEAM_ID`, `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_KEY`: from step 4.

## 3. Google sign-in inside the app (free)
1. Open https://console.cloud.google.com and pick the project the website already uses.
2. Go to **Google Auth Platform, Clients, Create client**. Choose **iOS**, with the bundle ID `com.bloomodoro.worlds`.
3. Copy the client ID (it ends in `.apps.googleusercontent.com`) into `GOOGLE_IOS_CLIENT_ID`.
4. Go to **Audience** and check that the publishing status is **In production**. In "Testing", only 100 people you list by hand can sign in. The app only asks for a name and picture, which has no limit on people once it is published.

## 4. A Sign in with Apple key (free)
Signing in works without this. It lets the server tell Apple when someone deletes their account, which Apple asks for.
1. Open https://developer.apple.com/account/resources/authkeys/list and press **+**.
2. Tick **Sign in with Apple**, press **Configure**, pick `com.bloomodoro.worlds`, and save.
3. Download the `.p8` file (only possible once). Put its whole text in `APPLE_SIGNIN_KEY`, its Key ID in `APPLE_SIGNIN_KEY_ID`, and your team ID in `APPLE_TEAM_ID`.

## 5. Keep the server awake
Render's free server sleeps after 15 quiet minutes. The app now shows a garden while it wakes, and people can start offline. For App Review, move to a paid instance for that time, or make a free https://cron-job.org job that opens `https://bloomodoro-worlds.onrender.com/api/worlds` every 10 minutes. That also keeps the free Supabase database from pausing.

## 6. Send a new build to TestFlight
On GitHub: **Actions, iPhone app, Run workflow**. The build number goes up by itself. In App Store Connect, open **TestFlight** and add yourself under **Internal Testing** to install it.

## 7. Before App Review
- Fill in **App Privacy** (not used for tracking, linked to the person): user ID, name, photos (the Google picture), other user content, and product interaction.
- Answer the age rating questions, saying people can chat with each other.
- Privacy policy: `https://bloomodoro-worlds.onrender.com/privacy.html`. Support: `https://bloomodoro-worlds.onrender.com/terms.html`.
- In the review notes, say that no account is needed: type any name and press Continue.
- The app also supports iPad, so Apple will want iPad screenshots too.
