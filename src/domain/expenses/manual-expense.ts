import { poisha, positivePoisha, sumPoisha, type Poisha, type PositivePoisha } from "../money/poisha";
import { DomainError } from "../shared/domain-error";
import { compareUserIds, userId, type UserId } from "../shared/identifiers";
import { allocateEqualSplit } from "../splits/equal-split";
import type { SplitAllocation, SplitMethod } from "../splits/split-types";

export interface ManualExpenseSource {
  readonly sharedParticipantIds: readonly UserId[];
  readonly items: readonly Readonly<{
    name: string;
    amount: PositivePoisha;
    assigneeId: UserId | null;
  }>[];
}

export function allocateManualExpense(source: ManualExpenseSource) {
  if (!source || !Array.isArray(source.items) || source.items.length === 0 ||
      !Array.isArray(source.sharedParticipantIds)) {
    throw new DomainError("INVALID_EXPENSE", "Add at least one expense item.");
  }

  const sharedAmounts: Poisha[] = [];
  const personalAmounts = new Map<UserId, Poisha[]>();
  for (const item of source.items) {
    if (!item || typeof item.name !== "string" || !item.name.trim() || item.name !== item.name.trim()) {
      throw new DomainError("INVALID_EXPENSE", "Enter a name for each item.");
    }
    positivePoisha(item.amount);
    if (item.assigneeId === null) {
      sharedAmounts.push(item.amount);
    } else {
      if (typeof item.assigneeId !== "string") {
        throw new DomainError("INVALID_EXPENSE", "Assign every item to Shared or a household member.");
      }
      const assignee = userId(item.assigneeId);
      const amounts = personalAmounts.get(assignee) ?? [];
      amounts.push(item.amount);
      personalAmounts.set(assignee, amounts);
    }
  }

  const shared = sumPoisha(sharedAmounts);
  if (shared > 0 && source.sharedParticipantIds.length === 0) {
    throw new DomainError("NO_PARTICIPANTS", "Select at least one member to split Shared items.");
  }
  if (shared === 0 && source.sharedParticipantIds.length > 0) {
    throw new DomainError("INVALID_EXPENSE", "Shared participants require a Shared item.");
  }
  for (const id of source.sharedParticipantIds) {
    if (typeof id !== "string") {
      throw new DomainError("INVALID_EXPENSE", "Select valid Shared participants.");
    }
    userId(id);
  }
  const equalShares = shared > 0
    ? allocateEqualSplit(positivePoisha(shared), source.sharedParticipantIds)
    : [];
  const sharedByMember = new Map(equalShares.map(({ participantId, share }) => [participantId, share]));
  const participantIds = [...new Set([...sharedByMember.keys(), ...personalAmounts.keys()])].sort(compareUserIds);
  const members = participantIds.map((participantId) => {
    const shared = sharedByMember.get(participantId) ?? poisha(0);
    const personal = sumPoisha(personalAmounts.get(participantId) ?? []);
    return { participantId, shared, personal, total: sumPoisha([shared, personal]) };
  });
  const personal = sumPoisha(members.map((member) => member.personal));
  return {
    amount: positivePoisha(sumPoisha([shared, personal])),
    shared,
    personal,
    members,
    allocations: members.map(({ participantId, total }) => ({ participantId, share: total })),
  };
}

export function assertManualExpenseAllocation(
  source: ManualExpenseSource,
  splitMethod: SplitMethod,
  amount: PositivePoisha,
  allocations: readonly SplitAllocation[],
): void {
  const expected = allocateManualExpense(source);
  if (splitMethod !== "amount" || expected.amount !== amount ||
      expected.allocations.length !== allocations.length ||
      expected.allocations.some(({ participantId, share }, index) =>
        participantId !== allocations[index]?.participantId || share !== allocations[index]?.share)) {
    throw new DomainError("INVALID_EXPENSE", "Expense amount and shares must match the item allocation.");
  }
}

export function manualExpenseSourcesEqual(
  left: ManualExpenseSource | undefined,
  right: ManualExpenseSource | undefined,
): boolean {
  if (!left || !right) return left === right;
  const leftShared = [...left.sharedParticipantIds].sort(compareUserIds);
  const rightShared = [...right.sharedParticipantIds].sort(compareUserIds);
  return leftShared.length === rightShared.length &&
    leftShared.every((id, index) => id === rightShared[index]) &&
    left.items.length === right.items.length &&
    left.items.every((item, index) => {
      const other = right.items[index];
      return item.name === other.name && item.amount === other.amount && item.assigneeId === other.assigneeId;
    });
}
