import type { ApprovalRequest, ApprovalRequestStatus } from "../domain/approval.ts";

export type ApprovalRequestFilter = {
  releaseId?: string;
  status?: ApprovalRequestStatus;
};

export interface ApprovalRepository {
  list(filter?: ApprovalRequestFilter): Promise<ApprovalRequest[]>;
  findById(id: string): Promise<ApprovalRequest | undefined>;
  findOpenByRelease(releaseId: string): Promise<ApprovalRequest | undefined>;
  save(request: ApprovalRequest): Promise<void>;
}

export class InMemoryApprovalRepository implements ApprovalRepository {
  readonly #requests = new Map<string, ApprovalRequest>();

  constructor(seed: ApprovalRequest[] = []) {
    for (const request of seed) this.#requests.set(request.id, structuredClone(request));
  }

  async list(filter: ApprovalRequestFilter = {}): Promise<ApprovalRequest[]> {
    return [...this.#requests.values()]
      .filter((request) => !filter.releaseId || request.releaseId === filter.releaseId)
      .filter((request) => !filter.status || request.status === filter.status)
      .map((request) => structuredClone(request))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  async findById(id: string): Promise<ApprovalRequest | undefined> {
    const request = this.#requests.get(id);
    return request ? structuredClone(request) : undefined;
  }

  async findOpenByRelease(releaseId: string): Promise<ApprovalRequest | undefined> {
    const request = [...this.#requests.values()].find(
      (candidate) =>
        candidate.releaseId === releaseId &&
        candidate.status !== "approved" &&
        candidate.status !== "expired",
    );
    return request ? structuredClone(request) : undefined;
  }

  async save(request: ApprovalRequest): Promise<void> {
    this.#requests.set(request.id, structuredClone(request));
  }
}

