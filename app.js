import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js";
import { firebaseConfig, razorpayKeyId, appCheckSiteKey } from "./firebase-config.js";

const configured = !firebaseConfig.apiKey.startsWith("YOUR_") && !firebaseConfig.projectId.startsWith("YOUR_");
const checkout = document.getElementById("checkoutDialog");
const status = document.getElementById("checkoutStatus");
const accountForm = document.getElementById("accountForm");
const orderForm = document.getElementById("orderForm");
let currentUser = null;
let auth, createOrder, verifyPayment;

function message(text, error=false) {
  status.textContent = text;
  status.style.color = error ? "#b42318" : "#527b55";
}
function openCheckout() {
  if (!configured) {
    alert("Firebase is not configured yet. Follow FIREBASE_SETUP.md to add your Firebase web app settings.");
    return;
  }
  checkout.showModal();
}
document.getElementById("checkout").addEventListener("click", () => {
  if (!cartHasItems()) { alert("Your cart is empty. Add something delicious first!"); return; }
  openCheckout();
});
function cartHasItems() { return document.getElementById("cartCount").textContent !== "0"; }

if (configured) {
  const app = initializeApp(firebaseConfig);
  if (!appCheckSiteKey.startsWith("YOUR_")) initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  auth = getAuth(app);
  const functions = getFunctions(app, "asia-south1");
  createOrder = httpsCallable(functions, "createFoodOrder");
  verifyPayment = httpsCallable(functions, "verifyRazorpayPayment");
  onAuthStateChanged(auth, user => {
    currentUser = user;
    document.getElementById("accountState").textContent = user ? "Signed in as " + user.email : "Sign in or create an account to place an order.";
    document.getElementById("signOut").hidden = !user;
  });
}
accountForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!auth) return message("Add your Firebase configuration first.", true);
  const data = new FormData(accountForm, event.submitter), email = data.get("email"), password = data.get("password");
  try {
    if (data.get("action") === "signup") await createUserWithEmailAndPassword(auth, email, password);
    else await signInWithEmailAndPassword(auth, email, password);
    message("You're signed in. Complete your delivery details below.");
  } catch (error) { message(error.message, true); }
});
document.getElementById("signOut").addEventListener("click", () => signOut(auth));
orderForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return message("Please sign in before placing your order.", true);
  if (!cartHasItems()) return message("Your cart is empty.", true);
  const data = new FormData(orderForm);
  const items = [...cart.entries()].map(([id, quantity]) => ({ id, quantity }));
  const payload = {
    items, branch: document.getElementById("branch").value,
    customer: { name: data.get("name"), phone: data.get("phone"), address: data.get("address") },
    paymentMethod: data.get("paymentMethod")
  };
  const submit = orderForm.querySelector('button[type="submit"]');
  submit.disabled = true; message("Placing your order securely…");
  try {
    const result = (await createOrder(payload)).data;
    if (payload.paymentMethod === "razorpay") {
      if (!razorpayKeyId || razorpayKeyId.startsWith("YOUR_")) throw new Error("Add your Razorpay Key ID to firebase-config.js before enabling online payments.");
      await loadRazorpay();
      const options = {
        key: razorpayKeyId, amount: result.amount, currency: "INR", name: "Delusionally Delicious",
        description: "Food order " + result.orderId, order_id: result.razorpayOrderId,
        prefill: { name: payload.customer.name, email: currentUser.email, contact: payload.customer.phone },
        theme: { color: "#f36f61" },
        handler: async response => {
          try {
            await verifyPayment({ orderId: result.orderId, ...response });
            finishOrder("Payment successful! Your order has been confirmed.");
          } catch (error) { message("Payment verification failed: " + error.message, true); }
        },
        modal: { ondismiss: () => message("Payment window closed. Your order is not confirmed.", true) }
      };
      new window.Razorpay(options).open();
    } else {
      finishOrder("Order placed! Your order ID is " + result.orderId + ". Pay cash on delivery.");
    }
  } catch (error) { message(error.message || "Unable to place order. Please try again.", true); }
  finally { submit.disabled = false; }
});
function finishOrder(text) {
  window.ddCart.clear(); window.ddRenderCart(); message(text); orderForm.reset();
  setTimeout(() => checkout.close(), 3500);
}
function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = resolve; script.onerror = () => reject(new Error("Could not load Razorpay checkout."));
    document.head.appendChild(script);
  });
}
