const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const Razorpay = require("razorpay");
const crypto = require("node:crypto");

initializeApp();
const db = getFirestore();
const razorpayKeyId = defineSecret("RAZORPAY_KEY_ID");
const razorpayKeySecret = defineSecret("RAZORPAY_KEY_SECRET");

const MENU = {
  1: { name: "Fingerino Burgerino", price: 600 },
  2: { name: "Pizzoranza", price: 400 },
  3: { name: "Bombastic Biryani", price: 100 },
  4: { name: "Unicorn Cupcake", price: 300 },
  5: { name: "Dancing Donut", price: 400 },
  6: { name: "Wrap It Up", price: 150 },
  7: { name: "Choco Storm", price: 250 },
  8: { name: "Taco Tornado", price: 200 }
};
const BRANCHES = ["Maisammaguda","Medchal","Kompally","Kukatpally","Jubilee Hills","Banjara Hills","Secunderabad","LB Nagar","Uppal"];

exports.createFoodOrder = onCall({ region: "asia-south1", enforceAppCheck: true, secrets: [razorpayKeyId, razorpayKeySecret] }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in to place an order.");
  const { items, branch, customer, paymentMethod } = request.data || {};
  if (!Array.isArray(items) || items.length < 1 || items.length > 20) throw new HttpsError("invalid-argument", "Your cart is empty or too large.");
  if (!BRANCHES.includes(branch)) throw new HttpsError("invalid-argument", "Choose a valid branch.");
  if (!customer || typeof customer.name !== "string" || customer.name.trim().length < 2 || customer.name.length > 80 ||
      typeof customer.phone !== "string" || !/^\+?[0-9 ()-]{10,16}$/.test(customer.phone) ||
      typeof customer.address !== "string" || customer.address.trim().length < 10 || customer.address.length > 500) {
    throw new HttpsError("invalid-argument", "Enter a valid name, phone number and delivery address.");
  }
  if (!["cod", "razorpay"].includes(paymentMethod)) throw new HttpsError("invalid-argument", "Choose a payment method.");
  const normalized = [];
  const seen = new Set();
  let amount = 0;
  for (const line of items) {
    const id = Number(line.id), quantity = Number(line.quantity), product = MENU[id];
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || seen.has(id)) {
      throw new HttpsError("invalid-argument", "One or more cart items are invalid.");
    }
    seen.add(id);
    amount += product.price * quantity;
    normalized.push({ id, name: product.name, unitPrice: product.price, quantity });
  }
  if (amount > 50000) throw new HttpsError("failed-precondition", "Order total exceeds the permitted limit.");
  const ref = db.collection("orders").doc();
  const order = {
    userId: request.auth.uid, customer: { name: customer.name.trim(), phone: customer.phone.trim(), address: customer.address.trim() },
    email: request.auth.token.email || "", branch, items: normalized, amount, currency: "INR",
    paymentMethod, paymentStatus: paymentMethod === "cod" ? "pay_on_delivery" : "pending",
    orderStatus: paymentMethod === "cod" ? "received" : "awaiting_payment",
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
  };
  if (paymentMethod === "cod") {
    await ref.set(order);
    return { orderId: ref.id, amount: amount * 100 };
  }
  const razorpay = new Razorpay({ key_id: razorpayKeyId.value(), key_secret: razorpayKeySecret.value() });
  const paymentOrder = await razorpay.orders.create({ amount: amount * 100, currency: "INR", receipt: ref.id, notes: { firebaseOrderId: ref.id } });
  await ref.set({ ...order, razorpayOrderId: paymentOrder.id });
  return { orderId: ref.id, razorpayOrderId: paymentOrder.id, amount: paymentOrder.amount, currency: paymentOrder.currency };
});

exports.verifyRazorpayPayment = onCall({ region: "asia-south1", enforceAppCheck: true, secrets: [razorpayKeyId, razorpayKeySecret] }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in.");
  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = request.data || {};
  if (![orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature].every(v => typeof v === "string" && v.length > 0)) {
    throw new HttpsError("invalid-argument", "Payment verification details are incomplete.");
  }
  const ref = db.collection("orders").doc(orderId);
  const snap = await ref.get();
  if (!snap.exists || snap.data().userId !== request.auth.uid) throw new HttpsError("not-found", "Order not found.");
  const order = snap.data();
  if (order.razorpayOrderId !== razorpay_order_id) throw new HttpsError("failed-precondition", "Payment order does not match.");
  if (order.paymentStatus === "paid") {
    if (order.razorpayPaymentId === razorpay_payment_id) return { verified: true };
    throw new HttpsError("already-exists", "This order has already been paid.");
  }
  const expected = crypto.createHmac("sha256", razorpayKeySecret.value()).update(razorpay_order_id + "|" + razorpay_payment_id).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(razorpay_signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new HttpsError("permission-denied", "Payment signature is invalid.");
  const razorpay = new Razorpay({ key_id: razorpayKeyId.value(), key_secret: razorpayKeySecret.value() });
  let payment = await razorpay.payments.fetch(razorpay_payment_id);
  if (payment.order_id !== razorpay_order_id) throw new HttpsError("failed-precondition", "Payment does not match this order.");
  if (payment.status === "authorized") payment = await razorpay.payments.capture(razorpay_payment_id, order.amount * 100, "INR");
  if (payment.status !== "captured") throw new HttpsError("failed-precondition", "Payment has not been captured successfully.");
  await ref.update({ paymentStatus: "paid", orderStatus: "received", razorpayPaymentId: razorpay_payment_id, updatedAt: FieldValue.serverTimestamp() });
  return { verified: true };
});

exports.updateFoodOrderStatus = onCall({ region: "asia-south1", enforceAppCheck: true }, async request => {
  if (!request.auth || request.auth.token.admin !== true) throw new HttpsError("permission-denied", "Administrator access required.");
  const { orderId, orderStatus } = request.data || {};
  const allowed = ["received", "preparing", "out_for_delivery", "delivered", "cancelled"];
  if (typeof orderId !== "string" || !allowed.includes(orderStatus)) throw new HttpsError("invalid-argument", "Invalid order status.");
  const ref = db.collection("orders").doc(orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Order not found.");
  await ref.update({ orderStatus, updatedAt: FieldValue.serverTimestamp() });
  return { updated: true };
});
