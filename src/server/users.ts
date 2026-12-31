import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import type { AppUser } from '../types/mvp.ts';

function toAppUser(row: typeof users.$inferSelect): AppUser {
  return {
    id: row.id,
    email: row.email,
    phoneE164: row.phoneE164,
    displayName: row.displayName,
    role: row.role,
    organizationId: row.organizationId,
    active: row.active,
  };
}

export async function getOrCreateUserFromToken(params: {
  uid: string;
  email?: string;
  name?: string;
  defaultOrganizationId?: string | null;
}): Promise<AppUser> {
  const safeEmail = (params.email ?? '').trim().toLowerCase();
  const defaultName =
    (params.name ?? '').trim() ||
    (safeEmail ? safeEmail.split('@')[0] : 'Commuter');

  try {
    const [row] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: safeEmail,
        displayName: defaultName,
        role: 'passenger',
        organizationId: params.defaultOrganizationId ?? null,
        active: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
        },
      })
      .returning();

    return toAppUser(row);
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to load user profile right now.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: string,
  patch: { displayName?: string; phoneE164?: string | null }
): Promise<AppUser> {
  try {
    const updates: Partial<typeof users.$inferInsert> = {};
    if (patch.displayName !== undefined) {
      updates.displayName = patch.displayName;
    }
    if (patch.phoneE164 !== undefined) {
      updates.phoneE164 = patch.phoneE164;
    }
    const [row] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();
    if (!row) {
      throw new Error('User not found.');
    }
    return toAppUser(row);
  } catch (error) {
    console.error('Database profile update failed:', error);
    throw new Error('Unable to update profile right now.', { cause: error });
  }
}
