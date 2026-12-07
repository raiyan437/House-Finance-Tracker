import type { UserId } from "@/domain/shared/identifiers";
import type { UserProfile } from "@/domain/records/domain-records";
import type { HouseholdAccessState } from "@/application/services/household-service";

/**
 * Presentation-safe session projection consumed by both composition roots.
 * Lives in the application layer so infrastructure read functions can build
 * it without reaching into presentation.
 */
export interface CurrentSessionView {
  readonly userId: UserId;
  readonly displayName: string;
  readonly displayEmail: string;
  /** Private current-actor OCC token; never appears in member identity projections. */
  readonly profileVersion: number;
  readonly roleLabel: "Leader" | "Member" | "No active household";
  readonly householdName?: string;
  readonly settlementActionCount: number;
}

export function projectCurrentSession(
  profile: UserProfile,
  household: HouseholdAccessState,
  settlementActionCount: number,
  displayEmail = profile.displayEmail,
): CurrentSessionView {
  const isLeader = household.status === "active-leader";
  const isMember = household.status === "active-member";
  return Object.freeze({
    userId: profile.userId,
    displayName: profile.displayName,
    displayEmail,
    profileVersion: profile.version,
    roleLabel: isLeader ? "Leader" : isMember ? "Member" : "No active household",
    settlementActionCount,
    ...(isLeader || isMember ? { householdName: household.household.name } : {}),
  });
}
