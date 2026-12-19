# App shell

The app shows one screen per sign-in state. The menu (the top bar with its
five groups) shows in every state except S1 (starting). Catalog is public:
signed out, its views open directly. The other groups are private: signed
out, they show the sign-in screen. The app name is `climbing-inc`. The one
line on what the app does reads "A climbing training companion that helps you
build, follow and understand your training."

- **A1** Given a visitor whose sign-in state is still unknown (page load, or return from Google). When the page shows, then the top bar has no menu (the bar shows the app name), and the page shows "Signing in…" with a spinner. The page shows no sign-in button until both the first auth state and the redirect result are known. The text "Signing in…" reaches the status region after the region is in the page.
- **A2** Given a signed-out visitor. When the page loads, then it shows the app name, one line on what the app does, and the button "Sign in with Google", without a "Sign in to see" line. The top bar shows the five groups with no group marked and no sub-row; nothing is marked until the visitor picks a group (also after a sign-out). The page shows no "Sign out" and no "Signed in as".
- **A3** Given a signed-out visitor. When the visitor presses "Sign in with Google", then the button is disabled and reads "Opening Google…".
- **A4** Given a sign-in that fails with no network (`auth/network-request-failed`). Then an alert above the button says "No internet connection. Check it and try again." with the code in small text, and the button "Sign in with Google" is enabled. Focus is on the alert.
- **A5** (checked on the code mapping, because the emulator cannot block storage) Given a sign-in that fails because the browser blocks storage (`auth/web-storage-unsupported`, `auth/operation-not-supported-in-this-environment`, `auth/missing-initial-state`). Then the alert says "This browser blocks the storage that sign-in needs. Allow cookies for this site, or use another browser." with the code in small text, and the button is enabled.
- **A6** Given a sign-in that fails with any other error. Then the alert says "Sign-in did not work. Try again later." with the code in small text, and the button is enabled.
- **A7** Given a visitor who closes Google without signing in (`auth/user-cancelled`, `auth/popup-closed-by-user`, `auth/cancelled-popup-request`, `auth/redirect-cancelled-by-user`). Then the page shows S2 (A2) and the alert has no text.
- **A8** Given a signed-out visitor. When the visitor signs in with Google by redirect, then the page shows the menu with the groups Basecamp, Plan, Track, Analyse and Catalog, opens on Basecamp › Profile, and shows no sign-in button and no popup window opened.
- **A9** Given a signed-in user on Basecamp › Profile. Then the page shows "Signed in as <display name>", the email on its own line, and the button "Sign out". The bar holds no account part. The name and the email are separate blocks, the email on the line below the name.
- **A10** Given a signed-in user. When the hash is `#strategy`, `#plan`, `#analyse`, or a group's first view, then the page opens that view with its heading and "<View> comes in a later version." The Catalog views show their catalog instead (`catalog.md`), and the Basecamp views Profile and Setup show Basecamp (`basecamp.md`). The group Track opens on Today. An unknown hash opens Profile. The current view link has `aria-current="page"`.
- **A11** Given a signed-in user. When the user reloads the page, then the user stays signed in.
- **A12** Given a signed-in user at 360 px width. Then the page has no horizontal overflow.
- **A13** Given a signed-in user. When the user presses "Sign out", then the page shows S2 with the line "You are signed out.", and no "Sign in to see" line. The alert has no text. The note shows once: the first view change removes it, and it does not come back. During the sign-out the page never shows "Sign in to see <Group>.".
- **A14** Given a visitor who prefers reduced motion. Then the spinner has no animation.
- **A15** Given a production build. When a browser loads it, then the page links a web app manifest with name "climbing-inc", and a service worker is registered and controls the page after a reload.
- **A16** Given a production build. Then the service worker does not answer `/__/auth/handler` navigations with index.html.

- **A17** Given a signed-in user on Basecamp › Profile, and a sign-out that fails. When the user presses "Sign out", then an alert "Sign-out did not work. Try again." shows above the button, focus is on the alert, and the user stays signed in. When the user opens another view and returns, the alert has no text.
- **A18** Given a page taller than the window. When the user scrolls down, then the top bar stays at the top of the window, 8px below its edge (`style.md`, L2).
- **A19** Given the button reads "Opening Google…". When the browser restores the page from the back-forward cache (`pageshow`, persisted), then the button is enabled and reads "Sign in with Google".
- **A20** (the race itself cannot be built with the emulator; the check proves the outcome) Given a failed redirect result that arrives after the user is signed in. Then the page shows no alert while signed in, and none after a later sign-out.
- **A21** Given a signed-in user. When the user activates a menu link, then focus moves to the h1 of the new view. When the user presses "Sign out", then focus moves to the h1 of the sign-in screen. (A failed sign-in moves focus to the alert: A4, A6.)
- **A22** The alert and the status line are live regions that stay in the page and receive their text (checked in A17 and A13).
- **A24** Given a signed-out visitor. When the hash is `#training` or `#fitness`, then the page opens that Catalog view with its catalog (`catalog.md`), the top bar shows the five groups, and no sign-in button shows.
- **A25** Given a signed-out visitor. When the hash is a view of Basecamp, Plan, Track or Analyse (or an alias), then the top bar shows the five groups with that group marked and the sub-row empty (same height and border as with items), and the page shows the app name, the one line, "Sign in to see <Group>." (the group label, for example "Sign in to see Track.") and the button "Sign in with Google". Catalog keeps its sub items (A24).
- **A26** Given a signed-out visitor on a private view. When the visitor signs in, then the page opens that view.
- **A27** Given a visitor who picked a private view, tapped Sign in, and came back signed out (cancel). When the visitor later signs in with no hash, then the page opens Profile, not the earlier view.
- **A28** Given a production build. Then the manifest lists the icons `icon-192.png` (192 x 192) and `icon-512.png` (512 x 512), each once with purpose `any` and once with purpose `maskable`. Each file is a PNG of the stated size that shows the app icon (`design/app-icon.svg`): a teal sky in the corner and the mark in the centre. The page links a PNG with `rel="icon"` that exists in the build. The page links no `apple-touch-icon`. (`app/tests/icons.check.mjs`)
- **A29** Given a signed-out visitor on the start page. When the viewport is 360, 412 or 600 px wide, then in the main row of the top bar no label is wider than its button, and the spare space (button width minus text width) is equal for the five buttons within 1 px. At 1024 px the five main buttons have equal widths.

A new deployed version reaches an open app. A new version never replaces the open page by itself: the user presses "Reload". The check is `app/tests/app-update.check.mjs`.

- **A30** Given a production build A that controls the page, and a build B deployed after it. When the app returns to the front (`visibilitychange` to visible), then the app checks for a new version, and a bar shows the text "A new version is ready." and the button "Reload". The bar is a status region (`role="status"`). Before a new version waits, no bar shows.
- **A31** Given the bar shows. Then the page keeps showing build A: nothing reloads without the button, a later check or a view change does not reload it, and the bar stays until the user presses "Reload".
- **A32** Given the bar shows. When the user presses "Reload", then the waiting service worker takes over, the page reloads, the page shows build B, and no bar shows.
- **A33** Given the app stays open. Then the hourly timer calls the update check of the service worker registration, so it checks for a new version every hour, and when it returns to the front (A30).
- **A34** Given the Firebase Hosting configuration (`app/firebase.json`). Then `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest` and the `workbox-*.js` file are served with `Cache-Control: no-cache`, and the files under `/assets/` with `Cache-Control: public, max-age=31536000, immutable`. The rewrite of every path to `/index.html` stays.
- **A35** Given the bar shows at 375 px width. Then it is fixed at the bottom of the window, above the safe area (`env(safe-area-inset-bottom)`), in the alert style (`style.md`, L12) with the tokens of the light and the dark theme, and the page has no horizontal overflow. While the bar shows, the page has room under its last element: on a long page scrolled to the end, the last element ends above the bar. The button is a real button.
