import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export { firebaseConfig };

export const ROOT_ADMIN_UID = 'HNiqeGbtO2XvjAR7mHhq7XZMbDi1';
export const ROOT_ADMIN_EMAIL = 'orgiluuntengisdelgerdalai@gmail.com';
export const VALID_FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const MAX_FIRESTORE_ID_LENGTH = 128;

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function isValidFirestoreId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    id.length <= MAX_FIRESTORE_ID_LENGTH &&
    VALID_FIRESTORE_ID_REGEX.test(id)
  );
}

export function isBootstrappedAdminUser(user: User | null): boolean {
  if (!user) return false;
  if (user.uid === ROOT_ADMIN_UID) return true;
  return user.email === ROOT_ADMIN_EMAIL && user.emailVerified === true;
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export interface AdminGrantItem {
  uid: string;
  grantedBy: string;
  note: string;
}

export async function resolveUserAdminAndSyncProfile(user: User): Promise<boolean> {
  if (!isValidFirestoreId(user.uid)) return false;

  let isAdmin = isBootstrappedAdminUser(user);
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  const safeEmail = (user.email || `${user.uid}@users.local`).slice(0, 200);
  const safeDisplayName = (
    user.displayName?.trim() ||
    user.email?.split('@')[0]?.trim() ||
    'Хэрэглэгч'
  ).slice(0, 120);

  let existingData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existingData = snap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!isAdmin && existingData?.role === 'admin') {
    const adminPath = `admins/${user.uid}`;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      isAdmin = adminSnap.exists();
    } catch {
      isAdmin = false;
      void adminPath;
    }
  }

  if (!existingData) {
    if (!user.emailVerified && user.uid !== ROOT_ADMIN_UID) {
      return isAdmin;
    }
    try {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        role: isAdmin ? 'admin' : 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return isAdmin;
  }

  const desiredRole = isAdmin ? 'admin' : String(existingData.role || 'user');
  const needsUpdate =
    existingData.displayName !== safeDisplayName ||
    existingData.email !== safeEmail ||
    (isAdmin && existingData.role !== desiredRole);

  if (needsUpdate && (user.emailVerified || isAdmin)) {
    const updatePayload: Record<string, unknown> = {
      displayName: safeDisplayName,
      email: safeEmail,
      updatedAt: serverTimestamp(),
    };
    if (isAdmin) {
      updatePayload.role = desiredRole;
    }
    try {
      await updateDoc(userRef, updatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  return isAdmin;
}

export async function listAdminGrants(): Promise<AdminGrantItem[]> {
  if (!auth.currentUser) return [];
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data() || {};
      return {
        uid: typeof data.uid === 'string' ? data.uid : docSnap.id,
        grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : '',
        note: typeof data.note === 'string' ? data.note : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminAccess(targetUid: string, note: string): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) {
    throw new Error('Энэ үйлдлийг хийхийн тулд эхлээд нэвтэрнэ үү.');
  }
  const cleanUid = targetUid.trim();
  if (!isValidFirestoreId(cleanUid)) {
    throw new Error('UID буруу форматтай байна (зөвхөн үсэг, тоо, _, - зөвшөөрөгдөнө).');
  }
  const cleanNote = note.trim().slice(0, 200);
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      grantedBy: actor.uid,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminAccess(targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim();
  if (cleanUid === ROOT_ADMIN_UID) {
    throw new Error('Үндсэн админы эрхийг хасах боломжгүй.');
  }
  if (!isValidFirestoreId(cleanUid)) {
    throw new Error('UID буруу байна.');
  }
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAirCacheSnapshot(): Promise<void> {
  const path = 'cache/latest';
  try {
    await deleteDoc(doc(db, 'cache', 'latest'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
