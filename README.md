# Delusionally Delicious 🍔

A responsive food-ordering starter built with HTML, CSS, vanilla JavaScript, Firebase Authentication, Cloud Firestore and Firebase Cloud Functions.

## Features

- Responsive food menu using the original brand assets
- Search, category filters and price/name sorting
- Cart with quantity controls and automatic totals
- Firebase email/password customer accounts
- Secure server-side order creation with server-controlled menu prices
- Cash on Delivery orders
- Razorpay online checkout with server-side payment signature and captured-payment verification
- Admin dashboard for viewing orders and updating fulfilment status
- Firestore rules that prevent clients from writing order records directly

## Repository files

- `index.html`, `app.js`, `firebase-config.js`: customer storefront and Firebase client integration
- `admin.html`: admin order dashboard
- `functions/`: Cloud Functions, Razorpay integration and local admin-claim helper
- `firestore.rules`, `firebase.json`: backend security and deployment configuration
- `FIREBASE_SETUP.md`: required setup and deployment instructions

## Setup required before the site can accept orders

1. Create a Firebase project and configure Email/Password Authentication, Firestore and App Check.
2. Copy your Firebase web app settings into `firebase-config.js`, including the reCAPTCHA v3 App Check site key.
3. Add your Razorpay **test** Key ID to `firebase-config.js`.
4. Install Firebase CLI, select your project, and set the `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` Functions secrets.
5. Deploy Firestore rules, Functions and Hosting with `firebase deploy --only firestore:rules,functions,hosting`.
6. Create a customer account, grant your own account the admin custom claim using the local helper described in `FIREBASE_SETUP.md`, then sign in at `/admin.html`.

Do not commit Razorpay secret keys, service-account files or other private credentials. Full step-by-step instructions and launch checks are in [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

## Important

The implementation is committed on the `feature/firebase-ordering` branch and is not yet merged into `main`. Firebase credentials, App Check, Razorpay test credentials and deployment still need to be configured by the project owner. Online payments and real orders are not active until those steps are completed and tested.
