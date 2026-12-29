/**
 * Separation of duties by person, not by key (see DECISION-POLICY-GOVERNANCE).
 *
 * One human may hold several keys under different callerIds. Comparing callerIds
 * alone lets that human propose and approve the same change. This maps each
 * callerId to the person holding it, from PARMANA_API_KEYS personId, and refuses
 * approval when the proposer and approver are the same person. Fail closed: a
 * caller with no recorded person can neither be proven separate nor approve.
 */
export interface EntryWithPerson {
  readonly callerId: string;
  readonly personId?: string;
}

/** callerId -> personId, or null when the callerId has no person recorded. */
export type CallerPersonIndex = ReadonlyMap<string, string | null>;

export function buildCallerPersonIndex(
  entries: readonly EntryWithPerson[],
): CallerPersonIndex {
  const index = new Map<string, string | null>();

  for (const entry of entries) {
    const next = entry.personId ?? null;
    const prior = index.get(entry.callerId);

    if (prior !== undefined && prior !== next) {
      throw new Error(
        `PARMANA_API_KEYS: callerId "${entry.callerId}" is linked to more than one ` +
          "person, or to a person on some keys and none on others. Give every key " +
          "of a callerId the same personId.",
      );
    }

    index.set(entry.callerId, next);
  }

  return index;
}

export type PersonSeparation =
  "separate" | "same_person" | "person_not_recorded";

export function checkPersonSeparation(
  index: CallerPersonIndex,
  proposerCallerId: string,
  reviewerCallerId: string,
): PersonSeparation {
  const proposer = index.get(proposerCallerId) ?? null;
  const reviewer = index.get(reviewerCallerId) ?? null;

  if (proposer === null || reviewer === null) return "person_not_recorded";

  return proposer === reviewer ? "same_person" : "separate";
}

export function personSeparationRefusal(
  result: Exclude<PersonSeparation, "separate">,
  verb: "approve" | "review",
): { error: string; message: string } {
  if (result === "same_person") {
    return {
      error: "SAME_PERSON_CANNOT_APPROVE",
      message: `The proposer and this caller are the same person. Another person must ${verb} this change.`,
    };
  }

  return {
    error: "PERSON_NOT_RECORDED",
    message: `The proposer or this caller has no personId in PARMANA_API_KEYS, so separation cannot be proven. The change cannot be ${verb === "approve" ? "approved" : "reviewed"} until both are recorded.`,
  };
}
