import { onAuthStateChanged, type Unsubscribe, type User } from 'firebase/auth';
import type { StudentProfile } from '../../classroom/classroomTypes';
import { auth } from '../../firebase';

export { ENABLE_AUTH } from './config';
export { AuthErrorModal } from '../../components/AuthErrorModal';
export { ClassroomAuthPortal } from '../../components/classroom/ClassroomAuthPortal';

export const MOCK_GUEST_USER = {
  uid: 'local-guest',
  displayName: 'Local Guest',
  email: 'guest@tinkerblocks.local',
  isAnonymous: true,
} as unknown as User;

export const MOCK_GUEST_STUDENT_PROFILE: StudentProfile = {
  uid: 'local-guest',
  displayName: 'Local Guest',
  className: 'Sandbox',
  section: 'Local',
  rollNumber: '00',
  studentLoginId: 'GUEST-LOCAL',
  createdAt: Date.now(),
  projectCount: 0,
  circuitCount: 0,
  completedChallengeIds: [],
};

/**
 * Subscribes to auth state when ENABLE_AUTH is true.
 * When ENABLE_AUTH is false, immediately invokes the callback with MOCK_GUEST_USER
 * and returns a no-op unsubscribe function.
 */
export function subscribeToAuthState(
  ENABLE_AUTH: boolean,
  callback: (user: User | null) => void,
): Unsubscribe {
  if (!ENABLE_AUTH) {
    callback(MOCK_GUEST_USER);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
