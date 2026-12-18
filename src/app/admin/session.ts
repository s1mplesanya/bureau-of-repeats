import "server-only";
import { cookies } from "next/headers";
import { supabase } from "@/lib/data";

export const sessionCookie = "bureau_admin";
export type User = { id: string };
export async function adminUser(token?: string) {
  const owner=process.env.ADMIN_USER_ID;
  const access=token ?? (await cookies()).get(sessionCookie)?.value;
  if (!owner || !access) return null;
  try {
    const user=await supabase<User>("/auth/v1/user",{},"public",access);
    return user.id===owner ? user : null;
  } catch { return null; }
}
