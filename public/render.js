const environmentLabels = {
  development: "Development",
  staging: "Staging",
  production: "Production",
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function relativeTime(timestamp) {
  const minutes = Math.round((new Date(timestamp).getTime() - Date.now()) / 60_000);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  return formatter.format(Math.round(hours / 24), "day");
}

function statusLabel(value) {
  return value.replaceAll("_", " ");
}

export function releaseCard(release, approvalRequest) {
  const canRequest = release.environment !== "production" && !release.pendingApprovalId;
  const approvalText = approvalRequest
    ? `${approvalRequest.approvals.filter((item) => item.decision === "approved").length}/${approvalRequest.policy.minimumApprovals} approvals`
    : "No active approval";

  return `
    <article class="release-card" data-release-card="${escapeHtml(release.id)}">
      <div class="card-heading">
        <div class="service-mark">${escapeHtml(release.service.slice(0, 2).toUpperCase())}</div>
        <div>
          <h3>${escapeHtml(release.service)}</h3>
          <p class="version">${escapeHtml(release.version)}</p>
        </div>
        <span class="status status-${escapeHtml(release.status)}">${escapeHtml(release.status)}</span>
      </div>

      <div class="environment-path" aria-label="Release environments">
        ${["development", "staging", "production"]
          .map(
            (environment) => `
              <span class="environment-step ${environment === release.environment ? "current" : ""}">
                <i></i>${environmentLabels[environment]}
              </span>`,
          )
          .join("")}
      </div>

      <dl>
        <div><dt>Owner</dt><dd>${escapeHtml(release.owner)}</dd></div>
        <div><dt>Updated</dt><dd>${relativeTime(release.updatedAt)}</dd></div>
        <div><dt>Gate</dt><dd>${escapeHtml(approvalText)}</dd></div>
      </dl>

      <div class="card-actions">
        ${
          canRequest
            ? `<button data-request-approval="${escapeHtml(release.id)}">Request approval</button>`
            : ""
        }
        ${
          approvalRequest
            ? `<button class="secondary" data-open-approval="${escapeHtml(approvalRequest.id)}">Review gate</button>`
            : ""
        }
        <button class="ghost" data-open-audit="${escapeHtml(release.id)}">History</button>
      </div>
    </article>`;
}

export function approvalCard(request) {
  const approvals = request.approvals.filter((item) => item.decision === "approved").length;
  const progress = Math.min(100, Math.round((approvals / request.policy.minimumApprovals) * 100));

  return `
    <article class="approval-card" data-approval-card="${escapeHtml(request.id)}">
      <div class="approval-topline">
        <span class="status status-${escapeHtml(request.status)}">${statusLabel(request.status)}</span>
        <span>Expires ${relativeTime(request.expiresAt)}</span>
      </div>
      <h3>${escapeHtml(request.service)} <small>${escapeHtml(request.version)}</small></h3>
      <p>${environmentLabels[request.sourceEnvironment]} <span class="arrow">→</span> ${environmentLabels[request.targetEnvironment]}</p>
      <div class="progress-copy">
        <span>${approvals} of ${request.policy.minimumApprovals} approved</span>
        <span>${progress}%</span>
      </div>
      <div class="progress"><i style="width: ${progress}%"></i></div>
      <div class="reviewer-list">
        ${request.approvals.length ? request.approvals.map(reviewerPill).join("") : "<span class=\"muted\">Waiting for reviewers</span>"}
      </div>
      <button class="secondary full" data-open-approval="${escapeHtml(request.id)}">Open request</button>
    </article>`;
}

function reviewerPill(approval) {
  const icon = approval.decision === "approved" ? "✓" : "!";
  return `<span class="reviewer-pill ${escapeHtml(approval.decision)}"><b>${icon}</b>${escapeHtml(approval.reviewer)} · ${escapeHtml(approval.team)}</span>`;
}

export function approvalDialog(request) {
  const isPending = request.status === "pending";
  const canPromote = request.status === "approved";
  return `
    <div class="dialog-heading">
      <div>
        <span class="eyebrow">Promotion gate</span>
        <h2>${escapeHtml(request.service)} ${escapeHtml(request.version)}</h2>
        <p>${environmentLabels[request.sourceEnvironment]} to ${environmentLabels[request.targetEnvironment]}</p>
      </div>
      <button class="icon-button" data-close-dialog aria-label="Close">×</button>
    </div>

    <section class="policy-summary">
      <div><strong>${request.policy.minimumApprovals}</strong><span>Approvals required</span></div>
      <div><strong>${request.policy.allowedTeams.length}</strong><span>Eligible teams</span></div>
      <div><strong>${relativeTime(request.expiresAt)}</strong><span>Expires</span></div>
    </section>

    <section>
      <h3>Review activity</h3>
      <div class="activity-list">
        ${
          request.approvals.length
            ? request.approvals
                .map(
                  (approval) => `
                    <div class="activity-row">
                      <span class="activity-icon ${escapeHtml(approval.decision)}">${approval.decision === "approved" ? "✓" : "!"}</span>
                      <div><strong>${escapeHtml(approval.reviewer)}</strong><p>${statusLabel(approval.decision)} · ${escapeHtml(approval.team)}</p></div>
                      <time>${relativeTime(approval.createdAt)}</time>
                    </div>`,
                )
                .join("")
            : `<div class="empty-state">No decisions yet. The release is waiting for a reviewer.</div>`
        }
      </div>
    </section>

    ${
      isPending
        ? `<form id="decision-form" class="decision-form" data-request-id="${escapeHtml(request.id)}">
            <h3>Add your decision</h3>
            <div class="field-row">
              <label>Your name<input name="reviewer" value="Mahima" required /></label>
              <label>Team<select name="team">${request.policy.allowedTeams.map((team) => `<option>${escapeHtml(team)}</option>`).join("")}</select></label>
            </div>
            <label>Context<textarea name="reason" placeholder="Optional for approvals"></textarea></label>
            <div class="dialog-actions">
              <button type="submit" name="decision" value="changes_requested" class="secondary">Request changes</button>
              <button type="submit" name="decision" value="approved">Approve</button>
            </div>
          </form>`
        : ""
    }
    ${canPromote ? `<button class="full" data-promote="${escapeHtml(request.id)}">Promote release</button>` : ""}
  `;
}

export function auditDialog(events) {
  return `
    <div class="dialog-heading">
      <div><span class="eyebrow">Decision history</span><h2>Release timeline</h2></div>
      <button class="icon-button" data-close-dialog aria-label="Close">×</button>
    </div>
    <div class="timeline">
      ${
        events.length
          ? events
              .map(
                (event) => `
                  <div class="timeline-event">
                    <i></i>
                    <div><strong>${statusLabel(event.name.replace(".", " "))}</strong><p>by ${escapeHtml(event.actor.id)}</p></div>
                    <time>${new Date(event.occurredAt).toLocaleString()}</time>
                  </div>`,
              )
              .join("")
          : `<div class="empty-state">No release events have been recorded yet.</div>`
      }
    </div>`;
}

