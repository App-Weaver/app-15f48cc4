import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "@/lib/auth/server";
import { getSql } from "@/lib/db";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string;
};

export async function hasSession(): Promise<boolean> {
  await connection();
  const { data } = await getAuth().getSession();
  return Boolean(data?.user?.id);
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  await connection();
  const { data } = await getAuth().getSession();
  const user = data?.user;
  if (!user?.id) return null;
  const email = user.email ?? null;
  const fallbackName = (user.name && user.name.trim()) || (email ? email.split("@")[0] : "Trainer");
  const sql = await getSql();
  await sql.query(
    `INSERT INTO profiles (user_id, email, display_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, updated_at = now()
       WHERE profiles.email IS DISTINCT FROM EXCLUDED.email`,
    [user.id, email, fallbackName.slice(0, 60)],
  );
  const rows = (await sql.query(`SELECT display_name FROM profiles WHERE user_id = $1`, [
    user.id,
  ])) as { display_name: string }[];
  return { id: user.id, email, name: rows[0]?.display_name ?? fallbackName };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  return user;
}
