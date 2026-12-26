// Run locally with Application Default Credentials; never deploy this script.
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: npm run make-admin -- user@example.com");
  initializeApp({ credential: applicationDefault() });
  const user = await getAuth().getUserByEmail(email);
  await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims || {}), admin: true });
  console.log("Granted admin claim to " + email + ". Sign out and sign in again to refresh the ID token.");
}
main().catch(error => { console.error(error); process.exit(1); });