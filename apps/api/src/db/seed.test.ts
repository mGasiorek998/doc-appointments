import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./index.js";
import { users } from "./schema.js";
import { SEED_USERS, seedUsers } from "./seed.js";

describe("seedUsers", () => {
  beforeEach(async () => {
    await db.execute(sql`TRUNCATE TABLE users RESTART IDENTITY CASCADE`);
  });

  it("seeds at least 5 patients and 3 doctors with bcrypt-hashed passwords", async () => {
    await seedUsers(db);

    const rows = await db.select().from(users);

    const patients = rows.filter((row) => row.role === "patient");
    const doctors = rows.filter((row) => row.role === "doctor");

    expect(patients.length).toBeGreaterThanOrEqual(5);
    expect(doctors.length).toBeGreaterThanOrEqual(3);

    const plaintextPasswords = SEED_USERS.map(
      (user: { password: string }) => user.password,
    );

    for (const row of rows) {
      expect(typeof row.passwordHash).toBe("string");
      expect(row.passwordHash.length).toBeGreaterThan(0);
      expect(row.passwordHash.startsWith("$2")).toBe(true);
      expect(plaintextPasswords).not.toContain(row.passwordHash);
    }
  });

  it("is idempotent on re-run: does not duplicate or modify existing rows", async () => {
    await seedUsers(db);

    const firstRunRows = await db.select().from(users);
    const snapshot = [...firstRunRows]
      .sort((a, b) => a.email.localeCompare(b.email))
      .map((row) => ({
        id: row.id,
        email: row.email,
        passwordHash: row.passwordHash,
        createdAt: row.createdAt,
      }));

    await seedUsers(db);

    const secondRunRows = await db.select().from(users);
    const secondSnapshot = [...secondRunRows]
      .sort((a, b) => a.email.localeCompare(b.email))
      .map((row) => ({
        id: row.id,
        email: row.email,
        passwordHash: row.passwordHash,
        createdAt: row.createdAt,
      }));

    expect(secondRunRows.length).toBe(snapshot.length);
    expect(secondSnapshot).toEqual(snapshot);
  });

  it("inserts only missing users when database is partially seeded", async () => {
    const firstPatient = SEED_USERS.find(
      (user: { role: string }) => user.role === "patient",
    ) as {
      email: string;
      name: string;
      password: string;
      role: string;
    };

    const preExistingPasswordHash =
      "$2b$10$preexisting.bcrypt.hash.placeholder.value.here";
    const preExistingCreatedAt = new Date("2020-01-01T00:00:00Z");
    const preExistingId = 4242;

    await db.insert(users).values({
      id: preExistingId,
      email: firstPatient.email,
      name: firstPatient.name,
      passwordHash: preExistingPasswordHash,
      role: firstPatient.role,
      createdAt: preExistingCreatedAt,
    });

    const [snapshot] = await db
      .select()
      .from(users)
      .where(eq(users.email, firstPatient.email));

    expect(snapshot).toBeDefined();

    await seedUsers(db);

    const allRows = await db.select().from(users);

    // No duplicate emails: total row count equals SEED_USERS roster length.
    expect(allRows.length).toBe(SEED_USERS.length);

    const emailCounts = new Map<string, number>();
    for (const row of allRows) {
      emailCounts.set(row.email, (emailCounts.get(row.email) ?? 0) + 1);
    }
    for (const [, count] of emailCounts) {
      expect(count).toBe(1);
    }

    // All seed emails are present.
    const emails = new Set(allRows.map((row) => row.email));
    for (const seedUser of SEED_USERS as Array<{ email: string }>) {
      expect(emails.has(seedUser.email)).toBe(true);
    }

    // The pre-inserted patient row is byte-identical to the snapshot.
    const [preserved] = await db
      .select()
      .from(users)
      .where(eq(users.email, firstPatient.email));

    expect(preserved).toEqual(snapshot);
    expect(preserved.id).toBe(preExistingId);
    expect(preserved.passwordHash).toBe(preExistingPasswordHash);
    expect(preserved.createdAt).toEqual(preExistingCreatedAt);
  });
});
