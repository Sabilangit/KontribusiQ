require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const { applicationDefault, cert, getApp, getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

let app;
if (getApps().length) {
  app = getApp();
} else {
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  const credential = serviceAccount
    ? cert(JSON.parse(serviceAccount))
    : applicationDefault();

  app = initializeApp({
    credential,
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT,
  });
}

const firestore = getFirestore(app);

module.exports = { app, firestore };
