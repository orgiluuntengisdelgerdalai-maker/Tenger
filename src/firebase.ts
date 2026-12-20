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
  where,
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

export type ProductCategory = 'mask' | 'purifier' | 'filter' | 'other';

export interface RecommendedProduct {
  id: string;
  title: string;
  description: string;
  priceText: string;
  category: ProductCategory;
  imageUrl: string;
  buyUrl: string;
  minAqi: number;
  active: boolean;
  createdBy: string;
}

export interface RecommendedProductInput {
  title: string;
  description: string;
  priceText: string;
  category: ProductCategory;
  imageUrl: string;
  buyUrl: string;
  minAqi: number;
  active: boolean;
}

export const PRODUCT_IMAGE_URL_REGEX =
  /^$|^https?:\/\/[^\s]+$|^\/assets\/[a-zA-Z0-9_-]+(\/[a-zA-Z0-9_-]+)*(\.[a-zA-Z0-9]+)?$/;
export const PRODUCT_BUY_URL_REGEX = /^$|^https?:\/\/.*$/;
export const DEFAULT_KN95_MASK_ASSET = '/assets/aistudio/image_ebd1614a.png';

const PRODUCT_CATEGORIES: ProductCategory[] = ['mask', 'purifier', 'filter', 'other'];

function sanitizeProductInput(input: RecommendedProductInput): RecommendedProductInput {
  const title = input.title.trim().slice(0, 100);
  if (title.length < 2) {
    throw new Error('Барааны нэр дор хаяж 2 тэмдэгт байх ёстой.');
  }
  const description = input.description.trim().slice(0, 320);
  const priceText = input.priceText.trim().slice(0, 60);
  const category: ProductCategory = PRODUCT_CATEGORIES.includes(input.category)
    ? input.category
    : 'other';

  const imageUrl = input.imageUrl.trim().slice(0, 500);
  if (!PRODUCT_IMAGE_URL_REGEX.test(imageUrl)) {
    throw new Error('Зургийн холбоос https:// эсвэл /assets/... форматтай байх ёстой.');
  }

  const buyUrl = input.buyUrl.trim().slice(0, 500);
  if (!PRODUCT_BUY_URL_REGEX.test(buyUrl)) {
    throw new Error('Худалдаж авах холбоос https:// эсвэл http:// эхлэлтэй байх ёстой.');
  }

  const minAqiRaw = Math.round(Number(input.minAqi));
  const minAqi = Number.isFinite(minAqiRaw) ? Math.min(500, Math.max(0, minAqiRaw)) : 0;

  return {
    title,
    description,
    priceText,
    category,
    imageUrl,
    buyUrl,
    minAqi,
    active: Boolean(input.active),
  };
}

function mapProductDoc(id: string, data: Record<string, unknown>): RecommendedProduct {
  const rawCategory = String(data.category || 'other') as ProductCategory;
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    description: typeof data.description === 'string' ? data.description : '',
    priceText: typeof data.priceText === 'string' ? data.priceText : '',
    category: PRODUCT_CATEGORIES.includes(rawCategory) ? rawCategory : 'other',
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    buyUrl: typeof data.buyUrl === 'string' ? data.buyUrl : '',
    minAqi: typeof data.minAqi === 'number' ? data.minAqi : 0,
    active: Boolean(data.active),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
  };
}

export async function listActiveRecommendedProducts(): Promise<RecommendedProduct[]> {
  const path = 'recommendedProducts';
  try {
    const q = query(collection(db, path), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProductDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    console.warn('Could not load recommendedProducts:', error);
    return [];
  }
}

export async function listAllRecommendedProductsForAdmin(): Promise<RecommendedProduct[]> {
  if (!auth.currentUser) return [];
  const path = 'recommendedProducts';
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProductDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createRecommendedProduct(input: RecommendedProductInput): Promise<string> {
  const actor = auth.currentUser;
  if (!actor) {
    throw new Error('Бараа нэмэхийн тулд эхлээд админ эрхээр нэвтэрнэ үү.');
  }
  const clean = sanitizeProductInput(input);
  const id = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `recommendedProducts/${id}`;
  try {
    await setDoc(doc(db, 'recommendedProducts', id), {
      ...clean,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRecommendedProduct(
  id: string,
  input: RecommendedProductInput
): Promise<void> {
  if (!isValidFirestoreId(id)) {
    throw new Error('Барааны ID буруу байна.');
  }
  const clean = sanitizeProductInput(input);
  const path = `recommendedProducts/${id}`;
  try {
    await updateDoc(doc(db, 'recommendedProducts', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecommendedProduct(id: string): Promise<void> {
  if (!isValidFirestoreId(id)) {
    throw new Error('Барааны ID буруу байна.');
  }
  const path = `recommendedProducts/${id}`;
  try {
    await deleteDoc(doc(db, 'recommendedProducts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
