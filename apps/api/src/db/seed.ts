import bcrypt from "bcryptjs";
import type { db as Db } from "./index.js";
import { users } from "./schema.js";

export type SeedUser = {
  email: string;
  name: string;
  password: string;
  role: "patient" | "doctor";
};

export const SEED_USERS: SeedUser[] = [
  {
    email: "patient1@medbridge.local",
    name: "Patient One",
    password: "patient1pass",
    role: "patient",
  },
  {
    email: "patient2@medbridge.local",
    name: "Patient Two",
    password: "patient2pass",
    role: "patient",
  },
  {
    email: "patient3@medbridge.local",
    name: "Patient Three",
    password: "patient3pass",
    role: "patient",
  },
  {
    email: "patient4@medbridge.local",
    name: "Patient Four",
    password: "patient4pass",
    role: "patient",
  },
  {
    email: "patient5@medbridge.local",
    name: "Patient Five",
    password: "patient5pass",
    role: "patient",
  },
  {
    email: "doctor1@medbridge.local",
    name: "Doctor One",
    password: "doctor1pass",
    role: "doctor",
  },
  {
    email: "doctor2@medbridge.local",
    name: "Doctor Two",
    password: "doctor2pass",
    role: "doctor",
  },
  {
    email: "doctor3@medbridge.local",
    name: "Doctor Three",
    password: "doctor3pass",
    role: "doctor",
  },
];

const BCRYPT_COST = 10;

export async function seedUsers(db: typeof Db): Promise<void> {
  const rows = await Promise.all(
    SEED_USERS.map(async (user) => ({
      email: user.email,
      name: user.name,
      passwordHash: await bcrypt.hash(user.password, BCRYPT_COST),
      role: user.role,
    })),
  );

  await db
    .insert(users)
    .values(rows)
    .onConflictDoNothing({ target: users.email });
}
