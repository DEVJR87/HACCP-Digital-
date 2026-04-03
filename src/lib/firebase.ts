import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyCTXhrgtE3H3WNbZ20tvNu-eMHIgzvi6aA",
  authDomain: "haccp-digital-9910e.firebaseapp.com",
  projectId: "haccp-digital-9910e",
  storageBucket: "haccp-digital-9910e.firebasestorage.app",
  messagingSenderId: "891032905214",
  appId: "1:891032905214:web:5506a3bf683e4624190caf",
  measurementId: "G-ZXE4QNHLVL"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
