// Firebase sync (Firestore) — realtime state for multi-device.
// Host publishes; viewers subscribe.
// URL params:
//   ?room=baddie4y
//   Host additionally: &hostKey=YOUR_SECRET
//
// This uses Firestore because it doesn't require databaseURL in firebaseConfig.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getFirestore, doc, onSnapshot, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = {
  "apiKey": "AIzaSyA42-Q13Xiy_VQJrfgwCt3M3JhZpFAYp_c",
  "authDomain": "baddie-drafter.firebaseapp.com",
  "projectId": "baddie-drafter",
  "storageBucket": "baddie-drafter.firebasestorage.app",
  "messagingSenderId": "805865791086",
  "appId": "1:805865791086:web:bbfbc5ea6f92a64550507f",
  "measurementId": "G-LW6F7PC3SD"
};

function getParam(name) {
  return new URLSearchParams(window.location.search).get(name) || "";
}

const roomId = getParam("room") || "default";
const hostKey = getParam("hostKey") || "";

// Expose for app scripts
window.DraftRoom = {
  roomId,
  hostKey,
  isHost: !!hostKey,
  // Build share links
  links() {
    const base = window.location.origin + window.location.pathname.replace(/\/(index|captain)\.html$/,"/");
    const host = `${base}index.html?room=${encodeURIComponent(roomId)}&hostKey=${encodeURIComponent(hostKey || "CHANGE_ME")}`;
    const viewer = `${base}captain.html?room=${encodeURIComponent(roomId)}`;
    return { host, viewer };
  }
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const stateDoc = doc(db, "rooms", roomId);

window.FirebaseDraft = {
  roomId,
  isHost: !!hostKey,
  hostKey,
  listen(onState) {
    return onSnapshot(stateDoc, (snap) => {
      const data = snap.data();
      if (data && data.state) onState(data.state);
    });
  },
  async publishState(state) {
    if (!hostKey) return; // client-side guard
    // We store hostKey only as a flag in the document? No — keep secret out of DB.
    await setDoc(stateDoc, {
      state,
      updatedAt: serverTimestamp(),
      // optional: a version marker
      v: 1
    }, { merge: true });
  }
};

window.FirebaseDraftReady = true;
window.dispatchEvent(new Event("FirebaseDraftReady"));
