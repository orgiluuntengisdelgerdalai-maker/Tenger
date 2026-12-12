import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  projectId: 'modified-unity-55gvv',
  appId: '1:980870132733:web:25966ad12e347957739f94',
  apiKey: 'AIzaSyBH-MGTKVc6K8LoVJOP3mwpnYX5M5vCnHk',
  authDomain: 'modified-unity-55gvv.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-c489dc8c-f60b-4640-94c5-96b1c7feb668',
  storageBucket: 'modified-unity-55gvv.firebasestorage.app',
  messagingSenderId: '980870132733',
  measurementId: '',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
