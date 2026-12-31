# Asking Apple for Screen Time access (for a later version)

Really blocking other apps during a strict round needs Apple's Family Controls permission. You can try it on your own phone during development, but Apple must approve it before the app can be given to others. Version 1 does not use it.

Ask at https://developer.apple.com/contact/request/family-controls-distribution while signed in as the account holder. Ask for both the app and the extensions it would need.

- App: Bloomodoro Worlds, `com.bloomodoro.worlds`
- Extensions, not made yet: `com.bloomodoro.worlds.monitor` and `com.bloomodoro.worlds.shield`

```
Bloomodoro Worlds is a focus timer. People choose a round length, usually 25 minutes, and a small garden grows while they work.

We would like to offer an optional setting for a person's own device. Before a strict round, they pick the apps that distract them in Apple's own picker. Those apps are shielded until the round ends, and the shield is removed when it ends or when they give up the round.

We use individual authorization only. The choice stays on the device: we never see which apps were picked, and nothing about app use is sent to our server or anyone else. It is off by default, can be turned off at any time, and the app is free with no ads.
```
