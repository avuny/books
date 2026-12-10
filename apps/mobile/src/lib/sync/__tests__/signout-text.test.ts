import { describe, expect, it } from "vitest";
import {
  buildOrgSwitchWarning,
  buildSignOutWarning,
  type GuardTranslate,
  type OutboxWarningInput,
} from "../signout-text";

/** Fake translate: returns the fallback, like i18next with no key. */
const t: GuardTranslate = (_key, fallback) => fallback;

const empty: OutboxWarningInput = {
  pending: 0,
  failed: 0,
  total: 0,
  failedErrors: [],
};

const pendingOnly: OutboxWarningInput = {
  pending: 3,
  failed: 0,
  total: 3,
  failedErrors: [],
};

const withFailed: OutboxWarningInput = {
  pending: 3,
  failed: 2,
  total: 5,
  failedErrors: ["SYNC_VERSION_CONFLICT", "SYNC_ENTITY_NOT_FOUND"],
};

describe("buildSignOutWarning", () => {
  it("returns null when the outbox is empty", () => {
    expect(buildSignOutWarning(empty, t)).toBeNull();
  });

  it("mentions the pending count and the loss on sign-out", () => {
    const text = buildSignOutWarning(pendingOnly, t);
    expect(text).toContain("3 change(s) waiting to sync");
    expect(text).toContain("Signing out now will lose them");
    expect(text).not.toContain("failed");
    expect(text).not.toContain("{");
  });

  it("lists failed entries and their errors", () => {
    const text = buildSignOutWarning(withFailed, t);
    expect(text).toContain("(2 failed)");
    expect(text).toContain(
      "2 failed — check SYNC_VERSION_CONFLICT, SYNC_ENTITY_NOT_FOUND before signing out."
    );
    expect(text).not.toContain("{");
  });
});

describe("buildOrgSwitchWarning", () => {
  it("returns null when the outbox is empty", () => {
    expect(buildOrgSwitchWarning(empty, t)).toBeNull();
  });

  it("warns about the unverified drain across the switch", () => {
    const text = buildOrgSwitchWarning(pendingOnly, t);
    expect(text).toContain("3 change(s) waiting to sync");
    expect(text).toContain("Switching organization now will not delete them");
    expect(text).toContain("stay in this organization");
    expect(text).not.toContain("{");
  });

  it("lists failed entries with the switching wording", () => {
    const text = buildOrgSwitchWarning(withFailed, t);
    expect(text).toContain("(2 failed)");
    expect(text).toContain(
      "2 failed — check SYNC_VERSION_CONFLICT, SYNC_ENTITY_NOT_FOUND before switching."
    );
    expect(text).not.toContain("{");
  });
});
