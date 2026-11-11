import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyBiYfpdbZhQ3vQ3zyvEkxx2lv5HOL8enII',
  authDomain: 'bots-1643570646376.firebaseapp.com',
  projectId: 'bots-1643570646376',
  storageBucket: 'bots-1643570646376.firebasestorage.app',
  messagingSenderId: '621149599343',
  appId: '1:621149599343:web:587299b9d2d55d615eff9a',
  measurementId: 'G-XCGE21SY03',
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
