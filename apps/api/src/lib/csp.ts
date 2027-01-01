// Content-Security-Policy strings.
//
// API_CSP   is sent by the API itself on every /api response. The API only returns JSON, so nothing may load.
// SITE_CSP  is for the website (copy it into the "Content-Security-Policy" header in vercel.json). Each source, and why:
//
//   default-src 'self'                  anything not listed below may only come from our own domain.
//   script-src 'self'                   the React app bundle.
//     'unsafe-inline'                   the three 3D pages (public/venues/*.html) are same-origin iframes with inline
//                                       <script type="module"> and an inline importmap. Remove it only after moving
//                                       that code into .js files.
//     https://cdn.jsdelivr.net          the 3D pages import three.js and its add-ons from there.
//     https://cdnjs.cloudflare.com      jsPDF and qrcode.js (ticket PDF and QR) are loaded from there by the 3D pages.
//     https://apis.google.com           Firebase sign-in with Google loads its helper script (gapi) from there.
//     https://checkout.razorpay.com     Razorpay Checkout script.
//   style-src 'self' 'unsafe-inline' https://fonts.googleapis.com
//                                       Google Fonts stylesheet; 'unsafe-inline' because React and the 3D pages set style attributes.
//   font-src 'self' data: https://fonts.gstatic.com        the font files themselves.
//   img-src 'self' data: blob: https://*.googleusercontent.com https://*.razorpay.com
//                                       data:/blob: for canvas screenshots and QR codes; Google profile photos; Razorpay logos.
//   connect-src 'self' + Firebase       fetch/XHR: our API, plus identitytoolkit.googleapis.com, securetoken.googleapis.com,
//                                       www.googleapis.com and *.firebaseapp.com (Firebase Auth) and Razorpay's api.razorpay.com,
//                                       lumberjack.razorpay.com (its event log). cdn.jsdelivr.net / cdnjs.cloudflare.com are
//                                       here because ES-module imports and source-map requests from the 3D pages use fetch.
//   frame-src 'self' ...                the 3D pages are same-origin iframes ('self'); Razorpay's checkout and Firebase's
//                                       sign-in popup helper (*.firebaseapp.com, accounts.google.com) are iframes too.
//   worker-src 'self' blob:             three.js and the PDF library start workers from blob: URLs.
//   object-src 'none'                   no plugins.
//   base-uri 'self'                     an injected <base> tag cannot redirect relative links.
//   form-action 'self' https://api.razorpay.com   forms may only post to us or to Razorpay (redirect-mode payments).
//   frame-ancestors 'self'              nobody else may put VISTARA in a frame (clickjacking); our own 3D iframe is fine.
//   upgrade-insecure-requests           http:// sub-requests are upgraded to https://.
const join = (map: Record<string, string[]>) =>
  Object.entries(map)
    .map(([k, v]) => [k, ...v].join(" "))
    .join("; ");

export const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const FIREBASE_CONNECT = [
  "https://identitytoolkit.googleapis.com",
  "https://securetoken.googleapis.com",
  "https://www.googleapis.com",
  "https://*.firebaseapp.com",
];
const RAZORPAY = ["https://checkout.razorpay.com", "https://api.razorpay.com", "https://lumberjack.razorpay.com"];

export const SITE_CSP = join({
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://apis.google.com", "https://checkout.razorpay.com"],
  "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
  "img-src": ["'self'", "data:", "blob:", "https://*.googleusercontent.com", "https://*.razorpay.com"],
  "connect-src": ["'self'", ...FIREBASE_CONNECT, "https://api.razorpay.com", "https://lumberjack.razorpay.com", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com"],
  "frame-src": ["'self'", "https://*.firebaseapp.com", "https://accounts.google.com", "https://api.razorpay.com", "https://checkout.razorpay.com"],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'", "https://api.razorpay.com"],
  "frame-ancestors": ["'self'"],
  "upgrade-insecure-requests": [],
});

// the other headers worth sending with the site
export const SITE_HEADERS: Record<string, string> = {
  "Content-Security-Policy": SITE_CSP,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  // Firebase's Google sign-in popup needs window.opener
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
};
