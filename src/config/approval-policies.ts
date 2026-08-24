import type { ApprovalPolicy } from "../domain/approval.ts";
import type { Environment } from "../domain/release.ts";

const policies: Partial<Record<Environment, ApprovalPolicy>> = {
  staging: {
    targetEnvironment: "staging",
    minimumApprovals: 1,
    allowedTeams: ["Platform", "Quality"],
    expiresAfterHours: 24,
    requireReasonForChanges: true,
  },
  production: {
    targetEnvironment: "production",
    minimumApprovals: 2,
    allowedTeams: ["Platform", "Quality", "Reliability"],
    expiresAfterHours: 12,
    requireReasonForChanges: true,
  },
};

export function policyFor(environment: Environment): ApprovalPolicy | undefined {
  const policy = policies[environment];
  return policy ? structuredClone(policy) : undefined;
}

