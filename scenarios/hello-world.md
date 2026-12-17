# Hello world

- **H1** Given a signed-out visitor. When the page loads, then it shows the heading "Hello world" and the button "Sign in with Google".
- **H2** Given a signed-out visitor. When the visitor signs in with Google, then the page shows "Signed in as <display name>" and the button "Sign out", and no sign-in button.
- **H3** Given a signed-in user. When the user reloads the page, then the user stays signed in.
- **H4** Given a signed-in user. When the user presses "Sign out", then the page shows the signed-out state of H1.
- **H5** Given a production build. When a browser loads it, then the page links a web app manifest with name "climbing-inc", and a service worker is registered and controls the page after a reload.
