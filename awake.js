// When the free server stays awake. Render gives all free services in the account 750
// hours a month together, and suspends every one of them when that runs out. Awake all
// day would be 744 of those, so it naps for five quiet hours: 9 to 14 UTC, which is
// 2 to 7 am in California in summer. Someone who opens the app then still wakes it.
// The same hours are in .github/workflows/awake.yml.
export const NAP = { from: 9, to: 14 };
export const napTime = (at = new Date()) => at.getUTCHours() >= NAP.from && at.getUTCHours() < NAP.to;
