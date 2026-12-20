// When to remind the player to save a backup. Pure, so the timing is testable.

const DAY = 24 * 60 * 60 * 1000
const BACKUP_EVERY_DAYS = 14

export function backupDue(now: number, lastBackupAt?: number, snoozedUntil?: number, hasData = true): boolean {
  if (!hasData) return false
  if (snoozedUntil && now < snoozedUntil) return false
  return !lastBackupAt || now - lastBackupAt > BACKUP_EVERY_DAYS * DAY
}
