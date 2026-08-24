import {
  nextEnvironment,
  validateCreateRelease,
  type CreateReleaseInput,
  type Release,
} from "../domain/release.ts";
import type { ReleaseRepository } from "../repositories/release-repository.ts";

export class ReleaseError extends Error {
  constructor(
    message: string,
    readonly code: "INVALID" | "NOT_FOUND" | "CONFLICT",
  ) {
    super(message);
  }
}

type Clock = () => Date;
type IdGenerator = () => string;

export class ReleaseService {
  constructor(
    private readonly releases: ReleaseRepository,
    private readonly now: Clock = () => new Date(),
    private readonly id: IdGenerator = () => crypto.randomUUID(),
  ) {}

  list(): Promise<Release[]> {
    return this.releases.list();
  }

  async create(input: CreateReleaseInput): Promise<Release> {
    const errors = validateCreateRelease(input);
    if (errors.length) throw new ReleaseError(errors.join(", "), "INVALID");

    const active = await this.releases.findActive(input.service, "development");
    if (active) throw new ReleaseError("Service already has an active development release", "CONFLICT");

    const timestamp = this.now().toISOString();
    const release: Release = {
      id: this.id(),
      service: input.service.trim(),
      version: input.version.trim(),
      owner: input.owner.trim(),
      environment: "development",
      status: "queued",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    await this.releases.save(release);
    return release;
  }

  async promote(id: string): Promise<Release> {
    const release = await this.releases.findById(id);
    if (!release) throw new ReleaseError("Release not found", "NOT_FOUND");

    const environment = nextEnvironment(release.environment);
    if (!environment) throw new ReleaseError("Release is already in production", "CONFLICT");

    const active = await this.releases.findActive(release.service, environment);
    if (active) throw new ReleaseError(`Service already has an active ${environment} release`, "CONFLICT");

    const promoted: Release = {
      ...release,
      environment,
      status: "queued",
      updatedAt: this.now().toISOString(),
    };
    await this.releases.save(promoted);
    return promoted;
  }
}

