import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, createUserWithEmailAndPassword, GoogleAuthProvider, indexedDBLocalPersistence,
  initializeAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut,
} from 'firebase/auth';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDocsFromServer, initializeFirestore, setDoc } from 'firebase/firestore';
import type { Project } from '../model/types';

// Configuração pública do app da Web. Quem protege os dados são as regras em firestore.rules.
const app = initializeApp({
  apiKey: 'AIzaSyBmVkgjhR9mIVsfvyymNNJAL_3qyLrlyWg',
  authDomain: 'homedream-da96c.firebaseapp.com',
  projectId: 'homedream-da96c',
  storageBucket: 'homedream-da96c.firebasestorage.app',
  messagingSenderId: '506668561834',
  appId: '1:506668561834:web:b5ebaff555d19bad5467d3',
});

const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
auth.languageCode = 'pt-BR';
const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
// `VITE_EMULADOR=1 npm run dev` usa o emulador local em vez do projeto real.
if (import.meta.env.VITE_EMULADOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
const projects = (user: string) => collection(db, 'users', user, 'projects');

export interface Account { uid: string; name: string }

export const watchAccount = (cb: (a: Account | null) => void) =>
  onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || u.email || 'Conta' } : null));

export const loginGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const loginEmail = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const signUpEmail = (email: string, password: string) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const logout = () => signOut(auth);

export const pullProjects = async (user: string) => (await getDocsFromServer(projects(user))).docs.map((d) => d.data() as Project);
export const pushProject = (user: string, p: Project) => setDoc(doc(projects(user), p.id), p);
export const deleteCloudProject = (user: string, id: string) => deleteDoc(doc(projects(user), id));
