export const environments = ["development", "staging", "production"] as const;

export type Environment = (typeof environments)[number];
export type ReleaseStatus = "queued" | "deploying" | "healthy" | "failed";

export type Release = {
  id: string;
  service: string;
  version: string;
  environment: Environment;
  status: ReleaseStatus;
  owner: string;
  createdAt: string;
  updatedAt: string;
  pendingApprovalId?: string;
};

export type CreateReleaseInput = Pick<Release, "service" | "version" | "owner">;

export function nextEnvironment(current: Environment): Environment | null {
  const index = environments.indexOf(current);
  return environments[index + 1] ?? null;
}

export function validateCreateRelease(input: CreateReleaseInput): string[] {
  const errors: string[] = [];

  if (!input.service.trim()) errors.push("Service is required");
  if (!input.version.trim()) errors.push("Version is required");
  if (!input.owner.trim()) errors.push("Owner is required");

  return errors;
}
