import { dvAdmin } from "./supabase";
import { joinDentvideoPatch } from "./membership";
import { firstTouchPatch, type FirstTouch } from "./first-touch";

/**
 * Add DentVideo to an existing Liman account (lib/dentvid/membership
 * joinDentvideoPatch). Call only after the person proved the account is
 * theirs. True when the account is (now) a DentVideo account.
 *
 * Joining at sign-up is that account's DentVideo sign-up: the visit's first
 * touch (lib/dentvid/first-touch) rides on the same write, only when the
 * account joins now and has none yet. An account that is already
 * DentVideo's is never written to.
 */
export async function joinDentvideo(userId: string, firstTouch?: FirstTouch | null): Promise<boolean> {
  try {
    const admin = dvAdmin();
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data?.user) return false;
    const patch = joinDentvideoPatch(data.user.app_metadata);
    if (!patch) return true;
    const touch = firstTouchPatch(data.user.app_metadata, firstTouch ?? null);
    const { error: ue } = await admin.auth.admin.updateUserById(userId, { app_metadata: { ...patch, ...(touch ?? {}) } });
    if (ue) {
      console.error("[dentvideo join] could not add DentVideo to the account", ue.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[dentvideo join] failed", (e as Error).message);
    return false;
  }
}
