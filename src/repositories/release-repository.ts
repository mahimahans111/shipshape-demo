import type { Environment, Release } from "../domain/release.ts";

export interface ReleaseRepository {
  list(): Promise<Release[]>;
  findById(id: string): Promise<Release | undefined>;
  findActive(service: string, environment: Environment): Promise<Release | undefined>;
  save(release: Release): Promise<void>;
}

export class InMemoryReleaseRepository implements ReleaseRepository {
  readonly #releases = new Map<string, Release>();

  constructor(seed: Release[] = []) {
    for (const release of seed) this.#releases.set(release.id, structuredClone(release));
  }

  async list(): Promise<Release[]> {
    return [...this.#releases.values()]
      .map((release) => structuredClone(release))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async findById(id: string): Promise<Release | undefined> {
    const release = this.#releases.get(id);
    return release ? structuredClone(release) : undefined;
  }

  async findActive(service: string, environment: Environment): Promise<Release | undefined> {
    const release = [...this.#releases.values()].find(
      (candidate) =>
        candidate.service === service &&
        candidate.environment === environment &&
        candidate.status !== "failed",
    );
    return release ? structuredClone(release) : undefined;
  }

  async save(release: Release): Promise<void> {
    this.#releases.set(release.id, structuredClone(release));
  }
}

