import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InMemoryReleaseRepository } from "../src/repositories/release-repository.ts";
import { ReleaseError, ReleaseService } from "../src/services/release-service.ts";

const now = () => new Date("2026-08-20T10:00:00.000Z");

describe("ReleaseService", () => {
  it("creates a queued development release", async () => {
    const repository = new InMemoryReleaseRepository();
    const service = new ReleaseService(repository, now, () => "rel_1");

    const release = await service.create({ service: "billing-api", version: "1.4.0", owner: "Money" });

    assert.equal(release.id, "rel_1");
    assert.equal(release.environment, "development");
    assert.equal(release.status, "queued");
    assert.deepEqual(await repository.findById("rel_1"), release);
  });

  it("promotes a release to the next environment", async () => {
    const repository = new InMemoryReleaseRepository([
      {
        id: "rel_1",
        service: "billing-api",
        version: "1.4.0",
        owner: "Money",
        environment: "development",
        status: "healthy",
        createdAt: now().toISOString(),
        updatedAt: now().toISOString(),
      },
    ]);
    const service = new ReleaseService(repository, now);

    const release = await service.promote("rel_1");

    assert.equal(release.environment, "staging");
    assert.equal(release.status, "queued");
  });

  it("rejects a promotion when the next environment is occupied", async () => {
    const shared = {
      service: "billing-api",
      version: "1.4.0",
      owner: "Money",
      status: "healthy" as const,
      createdAt: now().toISOString(),
      updatedAt: now().toISOString(),
    };
    const repository = new InMemoryReleaseRepository([
      { ...shared, id: "rel_1", environment: "development" },
      { ...shared, id: "rel_2", environment: "staging" },
    ]);
    const service = new ReleaseService(repository, now);

    await assert.rejects(() => service.promote("rel_1"), (error: unknown) => {
      assert.ok(error instanceof ReleaseError);
      assert.equal(error.code, "CONFLICT");
      return true;
    });
  });
});
