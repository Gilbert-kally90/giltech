// Learner PINs are stored only as hashes on the roster (classes/{classId}/learners/{pid}.pinHash).
// Use the same function when the teacher sets a PIN.
import { createHash } from 'node:crypto';

export function pinHash(classId: string, pin: string): string {
  return createHash('sha256').update(`${classId}:${pin}`).digest('hex');
}
