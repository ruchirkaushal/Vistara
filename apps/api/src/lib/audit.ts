// Every organiser action is written to admin_audit: who, what, on which record, and the values involved.
import db from "../db/index.ts";
import { newId } from "./ids.ts";

export async function audit(req: any, action: string, targetType: "event" | "order" | "ticket", targetId: string, detail?: unknown, t: any = db) {
  await t.run(
    "INSERT INTO admin_audit (id, actor_id, actor_email, action, target_type, target_id, detail, ip, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    [newId(), req.user?.id ?? null, req.user?.email ?? null, action, targetType, targetId,
      detail === undefined ? null : JSON.stringify(detail), req.ip ?? null, Date.now()]
  );
}
