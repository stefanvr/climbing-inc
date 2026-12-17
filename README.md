# climbing-inc

Hello-world progressive web app with Google sign-in through Firebase
Authentication. Stack: Vite and TypeScript, no UI framework.

## Commands

Tools come from the nix devshells.

- Dev server with the Auth emulator:
  `nix develop /etc/nixos#firebase -c npm run dev`
  Open the URL that Vite prints. The emulator listens on `127.0.0.1:9099`.
- Whole check (type check, build, emulator, Chromium through H1-H5):
  `nix develop /etc/nixos#firebase -c npm test`
  The check starts the browser devshell itself. The scenarios are in
  `scenarios/hello-world.md`.

## Switch to a real Firebase project

The real project id is `climbing-inc`. The app uses the demo project
`demo-climbing-inc` and the Auth emulator until then.

1. Create a web app in the Firebase console and enable Google sign-in.
2. Put its web config in `.env.local` (git-ignored):
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
   `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
3. A production build (`npx vite build`) then uses the real project. The
   emulator connects only in the dev server, or when
   `VITE_AUTH_EMULATOR_HOST` is set.
4. Deploy with Firebase Hosting (`firebase.json` serves `dist/` as a
   single-page app). `.firebaserc` does not exist yet.
