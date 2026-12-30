// Google, Apple and SMS login. Switched on by the VITE_FIREBASE_* values in .env.
const env = import.meta.env;
export const firebaseOn = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);

async function load() {
  const [{ initializeApp, getApps }, sdk] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
  const app = getApps()[0] || initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID,
  });
  const auth = sdk.getAuth(app);
  await sdk.setPersistence(auth, sdk.inMemoryPersistence); // our own cookie keeps people logged in
  return { sdk, auth };
}

// load early, so the sign-in window opens straight from the click and is not blocked
const ready = firebaseOn ? load() : null;

export async function popupToken(which: "google" | "apple") {
  const { sdk, auth } = await ready!;
  const provider = which === "google" ? new sdk.GoogleAuthProvider() : new sdk.OAuthProvider("apple.com");
  return (await sdk.signInWithPopup(auth, provider)).user.getIdToken();
}

// sends the SMS; the returned function checks the code the person types
export async function smsCode(phone: string, holder: HTMLElement) {
  const { sdk, auth } = await ready!;
  const box = holder.appendChild(document.createElement("div"));
  const robotCheck = new sdk.RecaptchaVerifier(auth, box, { size: "invisible" });
  try {
    const sent = await sdk.signInWithPhoneNumber(auth, "+91" + phone, robotCheck);
    return async (code: string) => (await sent.confirm(code)).user.getIdToken();
  } finally {
    robotCheck.clear();
    box.remove();
  }
}
