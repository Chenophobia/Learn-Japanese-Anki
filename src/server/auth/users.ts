import { eq } from "drizzle-orm";
import type { Db } from "../db/connect.ts";
import { users } from "../db/schema.ts";

export function getUserByUsername(
  db: Db,
  username: string,
): { id: number; username: string; passwordHash: string } | null {
  const [user] = db.select().from(users).where(eq(users.username, username)).limit(1).all();
  return user ?? null;
}

export function usernameTaken(db: Db, username: string): boolean {
  const [taken] = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1)
    .all();
  return !!taken;
}

export function setPasswordHash(db: Db, username: string, passwordHash: string): boolean {
  const updated = db
    .update(users)
    .set({ passwordHash })
    .where(eq(users.username, username))
    .returning({ id: users.id })
    .all();
  return updated.length > 0;
}

export function insertUser(
  db: Db,
  username: string,
  passwordHash: string,
  createdAt: string,
): { id: number; username: string } | null {
  const inserted = db
    .insert(users)
    .values({ username, passwordHash, createdAt })
    .onConflictDoNothing({ target: users.username })
    .returning()
    .all();
  return inserted[0] ?? null;
}
