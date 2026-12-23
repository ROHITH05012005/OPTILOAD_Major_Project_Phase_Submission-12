import {
  auth,
  createUserWithEmailAndPassword,
  db,
  doc,
  getDoc,
  sendEmailVerification,
  serverTimestamp,
  setDoc,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from './firebase';
import { FirestoreService } from './firestoreService';

export type RbacRole = 'customer' | 'admin' | 'driver';

export const SINGLE_ADMIN_EMAIL = (
  (import.meta as any).env?.VITE_ADMIN_EMAIL || 'rohib1438@gmail.com'
)
  .trim()
  .toLowerCase();

export interface RbacResult {
  ok: boolean;
  role?: RbacRole;
  redirectTo?: string;
  error?: string;
  verificationSent?: boolean;
}

/**
 * Single-Admin credential login verified directly via Firebase Authentication.
 */
export async function loginSingleAdminCredential(email: string, password: string): Promise<RbacResult> {
  const emailLower = email.trim().toLowerCase();
  if (emailLower !== SINGLE_ADMIN_EMAIL) {
    return {
      ok: false,
      error: 'Access denied: This email is not authorized for Fleet Admin access.',
    };
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, SINGLE_ADMIN_EMAIL, password);
    await setDoc(
      doc(db, 'users', cred.user.uid),
      {
        uid: cred.user.uid,
        email: SINGLE_ADMIN_EMAIL,
        displayName: cred.user.displayName || 'Operations Administrator',
        role: 'admin',
        emailVerified: Boolean(cred.user.emailVerified),
        lastLogin: serverTimestamp(),
      },
      { merge: true }
    );
    await setDoc(
      doc(db, 'config', 'adminLock'),
      {
        adminEmail: SINGLE_ADMIN_EMAIL,
        adminUid: cred.user.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return { ok: true, role: 'admin', redirectTo: '/admin' };
  } catch (err: any) {
    const code = err?.code;
    return {
      ok: false,
      error:
        code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/user-not-found'
          ? 'Invalid Admin password.'
          : err?.message || 'Admin Firebase Auth verification failed.',
    };
  }
}

/**
 * Admin-managed Driver login.
 * Authenticates via Firebase Auth first (resolving username via `driver_directory` if needed),
 * then verifies driver authorization against Firestore `drivers` (protected by `request.auth != null`).
 */
export async function loginAdminManagedDriver(identifier: string, password: string): Promise<RbacResult> {
  const idLower = identifier.trim().toLowerCase();
  if (!idLower) {
    return { ok: false, error: 'Please enter your driver email or username.' };
  }
  if (idLower === SINGLE_ADMIN_EMAIL) {
    return { ok: false, error: 'Admin account cannot sign in under Driver Console.' };
  }

  let emailToUse = idLower;
  if (!idLower.includes('@')) {
    try {
      const dirSnap = await getDoc(doc(db, 'driver_directory', idLower));
      if (!dirSnap.exists() || !dirSnap.data()?.email) {
        return {
          ok: false,
          error: 'Access denied: No driver account found. Ask your Fleet Admin to register you in Fleet & Drivers.',
        };
      }
      emailToUse = String(dirSnap.data().email).trim().toLowerCase();
    } catch {
      return {
        ok: false,
        error: 'Unable to look up driver username right now. Try signing in with your driver email.',
      };
    }
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, emailToUse, password);
    const drivers = await FirestoreService.getDrivers();
    const matched = drivers.find(
      (d) =>
        (d.email || '').trim().toLowerCase() === emailToUse ||
        (d.username || '').trim().toLowerCase() === idLower
    );

    if (!matched) {
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        error: 'Access denied: No driver account found. Ask your Fleet Admin to register you in Fleet & Drivers.',
      };
    }

    await setDoc(
      doc(db, 'users', cred.user.uid),
      {
        uid: cred.user.uid,
        email: emailToUse,
        displayName: matched.name,
        role: 'driver',
        driverId: matched.id,
        lastLogin: serverTimestamp(),
      },
      { merge: true }
    );
    await FirestoreService.updateDriver(matched.id, { authUid: cred.user.uid } as any).catch(() => {});
    return { ok: true, role: 'driver', redirectTo: '/driver' };
  } catch (err: any) {
    await signOut(auth).catch(() => {});
    return {
      ok: false,
      error:
        err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential'
          ? 'Invalid driver email/username or password.'
          : err?.message || 'Driver authentication failed.',
    };
  }
}

export const DEMO_CUSTOMER_EMAIL = 'customer@logiload.in';
export const DEMO_CUSTOMER_PASS = 'customer123';

export async function loginDemoCustomerCredential(email: string, password: string): Promise<RbacResult | null> {
  const emailLower = email.trim().toLowerCase();
  if (emailLower !== DEMO_CUSTOMER_EMAIL) return null;

  if (password !== DEMO_CUSTOMER_PASS) {
    return { ok: false, error: 'Invalid demo customer password.' };
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, DEMO_CUSTOMER_EMAIL, DEMO_CUSTOMER_PASS);
    await setDoc(
      doc(db, 'users', cred.user.uid),
      {
        uid: cred.user.uid,
        email: DEMO_CUSTOMER_EMAIL,
        displayName: 'Demo Customer',
        photoURL: '',
        role: 'customer',
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
      },
      { merge: true }
    );
    return { ok: true, role: 'customer', redirectTo: '/book' };
  } catch {
    try {
      const cred = await createUserWithEmailAndPassword(auth, DEMO_CUSTOMER_EMAIL, DEMO_CUSTOMER_PASS);
      await updateProfile(cred.user, { displayName: 'Demo Customer' }).catch(() => {});
      await setDoc(
        doc(db, 'users', cred.user.uid),
        {
          uid: cred.user.uid,
          email: DEMO_CUSTOMER_EMAIL,
          displayName: 'Demo Customer',
          photoURL: '',
          role: 'customer',
          createdAt: serverTimestamp(),
          lastLogin: serverTimestamp(),
        },
        { merge: true }
      );
      return { ok: true, role: 'customer', redirectTo: '/book' };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Demo customer sign-in failed.',
      };
    }
  }
}

/**
 * Enforces strict 1-email = 1-role RBAC for Customer self-registration & sign-in.
 */
export async function verifyAndCompleteRbacSession(params: {
  user: any;
  selectedRole: RbacRole;
  fallbackName?: string;
  isSignUp?: boolean;
}): Promise<RbacResult> {
  const { user, selectedRole, fallbackName, isSignUp } = params;
  const emailLower = (user.email || '').trim().toLowerCase();
  const displayName = user.displayName || fallbackName || user.email?.split('@')[0] || 'User';
  const isGoogleProvider =
    Array.isArray(user.providerData) &&
    user.providerData.some((p: any) => p?.providerId === 'google.com');

  if (selectedRole !== 'customer') {
    await signOut(auth).catch(() => {});
    return {
      ok: false,
      error:
        selectedRole === 'admin'
          ? 'Admin self-registration is disabled. Use the single Admin credential.'
          : 'Driver self-registration is disabled. Drivers must be created by Fleet Admin.',
    };
  }

  if (emailLower === SINGLE_ADMIN_EMAIL) {
    await signOut(auth).catch(() => {});
    return {
      ok: false,
      error: `Access denied: ${user.email} is reserved for Fleet Admin.`,
    };
  }

  try {
    const drivers = await FirestoreService.getDrivers();
    const matchedDriver = drivers.find((d) => (d.email || '').trim().toLowerCase() === emailLower);
    if (matchedDriver) {
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        error: `Access denied: ${user.email} is an Admin-managed Driver account. Please sign in under Driver Console.`,
      };
    }

    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists() && snap.data()?.role && snap.data()?.role !== 'customer') {
      const registeredRole = String(snap.data().role).toUpperCase();
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        error: `Access denied: ${user.email} is registered as ${registeredRole}. Use a different email for Customer.`,
      };
    }

    await setDoc(
      userRef,
      {
        uid: user.uid,
        email: user.email,
        displayName,
        photoURL: user.photoURL || '',
        role: 'customer',
        emailVerified: Boolean(user.emailVerified || isGoogleProvider),
        ...(snap.exists() ? {} : { createdAt: serverTimestamp() }),
        lastLogin: serverTimestamp(),
      },
      { merge: true }
    );

    if (!isGoogleProvider && emailLower !== DEMO_CUSTOMER_EMAIL && !user.emailVerified) {
      await sendEmailVerification(user).catch(() => {});
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        verificationSent: true,
        error: isSignUp
          ? `Verification link sent to ${user.email}. Please check your inbox (or spam) and verify your email before signing in.`
          : `Email not verified yet. A fresh verification link was sent to ${user.email} — verify your inbox and sign in again.`,
      };
    }

    return { ok: true, role: 'customer', redirectTo: '/book' };
  } catch (err: any) {
    await signOut(auth).catch(() => {});
    return {
      ok: false,
      error: err?.message || 'Role verification failed. Please try again.',
    };
  }
}
