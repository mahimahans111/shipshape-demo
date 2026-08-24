async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...options.headers,
    },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "Request failed");
  return payload;
}

export async function listReleases() {
  return (await request("/api/releases")).releases;
}

export async function listApprovalRequests() {
  return (await request("/api/approval-requests")).approvalRequests;
}

export async function requestApproval(releaseId, requestedBy) {
  return (
    await request(`/api/releases/${releaseId}/approval-requests`, {
      method: "POST",
      body: JSON.stringify({ requestedBy }),
    })
  ).approvalRequest;
}

export async function recordDecision(requestId, input) {
  return (
    await request(`/api/approval-requests/${requestId}/decisions`, {
      method: "POST",
      body: JSON.stringify(input),
    })
  ).approvalRequest;
}

export async function promoteRelease(requestId, actor) {
  return (
    await request(`/api/approval-requests/${requestId}/promote`, {
      method: "POST",
      body: JSON.stringify({ actor }),
    })
  ).release;
}

export async function releaseAudit(releaseId) {
  return (await request(`/api/releases/${releaseId}/audit`)).events;
}

