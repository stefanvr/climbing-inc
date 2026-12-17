# App shell

The app shows one screen per sign-in state. The menu (the top bar with its
five groups) shows only when the user is signed in. The app name
`climbing-inc` and the one-line description are PROVISIONAL.

- **A1** Given a visitor whose sign-in state is still unknown (page load, or return from Google). When the page shows, then the top bar has no menu, and the page shows "Signing in…" with a spinner. The page shows no sign-in button until both the first auth state and the redirect result are known.
- **A2** Given a signed-out visitor. When the page loads, then it shows the app name, one line on what the app does, and the button "Sign in with Google". The page shows no menu, no "Sign out" and no "Signed in as".
- **A3** Given a signed-out visitor. When the visitor presses "Sign in with Google", then the button is disabled and reads "Opening Google…".
- **A4** Given a sign-in that fails with no network (`auth/network-request-failed`). Then an alert above the button says "No internet connection. Check it and try again." with the code in small text, and the button "Sign in with Google" is enabled.
- **A5** (checked on the code mapping, because the emulator cannot block storage) Given a sign-in that fails because the browser blocks storage (`auth/web-storage-unsupported`, `auth/operation-not-supported-in-this-environment`, `auth/missing-initial-state`). Then the alert says "This browser blocks the storage that sign-in needs. Allow cookies for this site, or use another browser." with the code in small text, and the button is enabled.
- **A6** Given a sign-in that fails with any other error. Then the alert says "Sign-in did not work. Try again later." with the code in small text, and the button is enabled.
- **A7** Given a visitor who closes Google without signing in (`auth/user-cancelled`, `auth/popup-closed-by-user`, `auth/cancelled-popup-request`, `auth/redirect-cancelled-by-user`). Then the page shows S2 (A2) and no alert.
- **A8** Given a signed-out visitor. When the visitor signs in with Google by redirect, then the page shows the menu with the groups Basecamp, Plan, Track, Analyse and Catalog, opens on Basecamp › Profile, and shows no sign-in button and no popup window opened.
- **A9** Given a signed-in user on Basecamp › Profile. Then the page shows "Signed in as <display name>", the email on its own line, and the button "Sign out". The bar holds no account part.
- **A10** Given a signed-in user. When the hash is `#strategy`, `#plan`, `#analyse`, or a group's first view, then the page opens that view with its heading and "<View> comes in a later version." The group Track opens on Today. An unknown hash opens Profile. The current view link has `aria-current="page"`.
- **A11** Given a signed-in user. When the user reloads the page, then the user stays signed in.
- **A12** Given a signed-in user at 360 px width. Then the page has no horizontal overflow.
- **A13** Given a signed-in user. When the user presses "Sign out", then the page shows S2 with the line "You are signed out.", and no menu.
- **A14** Given a visitor who prefers reduced motion. Then the spinner has no animation.
- **A15** Given a production build. When a browser loads it, then the page links a web app manifest with name "climbing-inc", and a service worker is registered and controls the page after a reload.
- **A16** Given a production build. Then the service worker does not answer `/__/auth/handler` navigations with index.html.

Not covered by a check: "Sign-out did not work. Try again." (no way found to
make `signOut` fail in the emulator setup).
