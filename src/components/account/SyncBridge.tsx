import { requireUser } from "@/lib/auth/dal";
import { UserDataSync } from "./UserDataSync";

/** Verifies the session for the app shell and mounts per-user progress sync. */
export async function SyncBridge() {
  const user = await requireUser();
  return <UserDataSync userId={user.id} userName={user.name} />;
}
