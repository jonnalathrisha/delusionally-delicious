# Firebase + Razorpay setup

The repository contains the Firebase client integration, Firestore rules, Cloud Functions, and a simple admin order dashboard. **It will not accept real orders until you complete the setup below.** Do not commit private keys or service-account files.

## 1. Create Firebase project

1. Create a project at https://console.firebase.google.com/.
2. Add a Web App and copy its Firebase config.
3. Enable **Authentication → Sign-in method → Email/Password**.
4. Create a **Cloud Firestore** database.
5. In Google Cloud Console, create a score-based **Web** reCAPTCHA Enterprise key for your website domain. Leave checkbox challenge disabled. Copy the key ID/site key into `appCheckSiteKey` in `firebase-config.js`.
6. In Firebase Console → **App Check**, register the web app with the **reCAPTCHA Enterprise** provider and enter the same key. The client code uses `ReCaptchaEnterpriseProvider` and initializes App Check before Firebase Auth and Functions.
7. Keep App Check enforcement off while testing. Never add `localhost` to a production reCAPTCHA key; use a separate development key/domain configuration if needed.
8. The public Firebase web config and reCAPTCHA site key belong in the client file. Never put a reCAPTCHA secret key, service-account JSON, or payment secret in browser code.

## 2. Configure Razorpay (test mode first)

1. Create a Razorpay account and use its **test mode** keys.
2. From the repository root, install Firebase CLI and sign in: `npm install -g firebase-tools`, then `firebase login`.
3. Set the Firebase project: `firebase use --add`.
4. Set secrets (never paste these into source files):
   `firebase functions:secrets:set RAZORPAY_KEY_ID`
   `firebase functions:secrets:set RAZORPAY_KEY_SECRET`
5. Deploy: `firebase deploy --only firestore:rules,functions,hosting`.

The online checkout uses Razorpay Checkout. The backend calculates prices from its own menu map and verifies the payment signature before confirming an order. Switch to live keys only after testing and completing your payment-provider onboarding.

## 3. Create the first admin account

1. Register an account from customer checkout on the website.
2. In Firebase Console → Authentication, copy that user's UID.
3. From the `functions` directory, authenticate locally with Google Application Default Credentials (for example, `gcloud auth application-default login`), then run `npm install` and `npm run make-admin -- your-account-email@example.com`. Never expose a service-account key in the repository or browser.
4. Sign in at `/admin.html`.

Only accounts with the admin custom claim can read all orders or change order statuses. Firestore rules block direct client creation and editing of orders; Cloud Functions perform order creation and payment verification.

## 4. Important launch checklist

- Configure App Check for the deployed domain before allowing real traffic.
- Set up Firebase billing/Blaze if required by Cloud Functions and external payment calls.
- Test COD and Razorpay in test mode, including failed and dismissed payments.
- Add delivery charges, tax/GST rules, cancellation/refund workflows, privacy policy and terms before launch.
- Confirm branch coverage, food prices, phone number and delivery areas.
- Use HTTPS and monitor Firebase logs and billing.

## Current implementation boundaries

The starter has a fixed server-side menu matching the eight dishes in the current website. Update the menu map in `functions/index.js` whenever prices or products change. The customer account is required to place an order. COD orders are stored with status `received`; online orders are confirmed only after server-side signature verification. Refund handling, SMS/WhatsApp notifications, live GPS tracking and delivery partner allocation are not included. Authorized Razorpay payments are captured by the payment-verification function.

## Admin account provisioning

1. Register your own customer account from checkout first.
2. Authenticate on your own computer with Google Application Default Credentials (for example, run `gcloud auth application-default login`).
3. From the `functions` directory, install dependencies with `npm install`, then run `npm run make-admin -- your-account-email@example.com`.
4. Sign out and sign in again at `/admin.html` so Firebase refreshes your admin claim.

The `functions/set-admin.js` script is for local trusted use only. Do not deploy it or commit service-account credentials.
