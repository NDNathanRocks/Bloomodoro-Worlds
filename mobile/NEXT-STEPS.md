# What only the account owner can do

Never paste a password or key into a chat or into this public repo. Settings named in `CAPITALS` go in Render: open the service, then **Environment**.

Done: Apple Developer Program, the app in App Store Connect, both app IDs, signing, and uploads to TestFlight.

## 1. The server
The new version is live since 31 December 2026, so the iPhone app works online. Every push to `main` puts a new version live by itself, unless its message contains `[skip render]`.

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
Done: the server keeps itself awake, and a free GitHub job wakes it when needed. It naps from 9:00 to 14:00 UTC, because Render gives all your free services together 750 hours a month and suspends every one of them when that runs out. Awake it uses about 590, which leaves about 160 for your other apps. Check **Billing** in Render now and then.

During App Review a paid instance is safer, because a reviewer could open the app during the nap. Change the plan in Render under **Settings, Instance Type**.

GitHub stops the job after 60 days without a commit. To start it again: **Actions, Keep the server awake, Enable workflow**.

## 6. Send a new build to TestFlight
On GitHub: **Actions, iPhone app, Run workflow**. The build number goes up by itself. In App Store Connect, open **TestFlight** and add yourself under **Internal Testing** to install it.

## 7. Before App Review
Everything to paste is in `mobile/store`: `listing.md`, `answers.md` and `screenshots`. The app is for iPhone only, so no iPad pictures are needed.
1. In **Business**, accept any waiting agreement.
2. Fill in the page from `listing.md`, and App Privacy, Age Rating and the review notes from `answers.md`. Read the answers first: they are your statements to Apple.
3. Add your copyright line, and a contact name, phone and email for the reviewer.
4. Switch Render to a paid plan for the review and launch week, so a reviewer never meets the nap.
5. Pick the newest build and press **Add for Review**, then **Submit**.

## 8. Later
- From April 2027 Apple wants iPhone Duo screenshots from apps built with the iOS 27.1 SDK or newer.
- To really block other apps in strict mode, send the request in `mobile/store/screen-time-request.md`.
