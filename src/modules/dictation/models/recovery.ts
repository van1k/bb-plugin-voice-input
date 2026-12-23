export type RecoveryReason = "failed" | "timeout" | "unrecognized";

export type RecoveryPlace = { composerKey: string | null; scopeKey: string };

export function voiceScopeKey(target: { kind: string; threadId?: string | null; projectId?: string | null } | null): string {
  if (target?.kind === "thread" && target.threadId) return `thread:${target.threadId}`;
  if (target?.kind === "new-thread") return `new-thread:${target.projectId ?? ""}`;
  return "";
}

export function failedItemMatches(item: RecoveryPlace, place: RecoveryPlace): boolean {
  if (item.composerKey !== null) return item.composerKey === place.composerKey;
  return item.scopeKey !== "" && item.scopeKey === place.scopeKey;
}
