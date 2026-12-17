import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { auth } from "./firebase";
import { registerSW } from "virtual:pwa-register";

registerSW({ immediate: true });

const root = document.getElementById("app")!;

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function render(user: User | null): void {
  const h1 = document.createElement("h1");
  // PROVISIONAL: hello-world wording, not settled by the user
  h1.textContent = "Hello world";
  const items: HTMLElement[] = [h1];
  if (user) {
    const p = document.createElement("p");
    // PROVISIONAL: hello-world wording, not settled by the user
    p.textContent = `Signed in as ${user.displayName || user.email}`;
    // PROVISIONAL: hello-world wording, not settled by the user
    items.push(p, button("Sign out", () => void signOut(auth)));
  } else {
    // PROVISIONAL: hello-world wording, not settled by the user
    items.push(button("Sign in with Google", () => void signInWithPopup(auth, new GoogleAuthProvider())));
  }
  root.replaceChildren(...items);
}

// While the auth state is unknown, the page shows neither button.
onAuthStateChanged(auth, render);
