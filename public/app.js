import {
  listApprovalRequests,
  listReleases,
  promoteRelease,
  recordDecision,
  releaseAudit,
  requestApproval,
} from "./api.js";
import { approvalCard, approvalDialog, auditDialog, releaseCard } from "./render.js";

const state = {
  releases: [],
  approvalRequests: [],
  filter: "all",
};

const releaseGrid = document.querySelector("#releases");
const approvalGrid = document.querySelector("#approvals");
const approvalCount = document.querySelector("#approval-count");
const dialog = document.querySelector("#detail-dialog");
const toast = document.querySelector("#toast");
const refreshButton = document.querySelector("#refresh");
const filterButtons = document.querySelectorAll("[data-filter]");

function activeApprovalFor(release) {
  return state.approvalRequests.find((request) => request.id === release.pendingApprovalId);
}

function render() {
  const visibleReleases = state.releases.filter(
    (release) => state.filter === "all" || release.environment === state.filter,
  );
  releaseGrid.innerHTML = visibleReleases.length
    ? visibleReleases.map((release) => releaseCard(release, activeApprovalFor(release))).join("")
    : `<div class="empty-state">No releases in this environment.</div>`;

  const openApprovals = state.approvalRequests.filter(
    (request) => request.status === "pending" || request.status === "approved",
  );
  approvalGrid.innerHTML = openApprovals.length
    ? openApprovals.map(approvalCard).join("")
    : `<div class="empty-state">Nothing waiting for review.</div>`;
  approvalCount.textContent = String(openApprovals.length);
}

async function refresh() {
  refreshButton.classList.add("spinning");
  try {
    [state.releases, state.approvalRequests] = await Promise.all([
      listReleases(),
      listApprovalRequests(),
    ]);
    render();
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    refreshButton.classList.remove("spinning");
  }
}

function showToast(message, type = "success") {
  toast.textContent = message;
  toast.dataset.type = type;
  toast.classList.add("visible");
  window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

function openApproval(requestId) {
  const request = state.approvalRequests.find((candidate) => candidate.id === requestId);
  if (!request) return;
  dialog.innerHTML = approvalDialog(request);
  dialog.showModal();
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button");
  if (!target) return;

  if (target.matches("[data-close-dialog]")) {
    dialog.close();
    return;
  }

  if (target.dataset.filter) {
    state.filter = target.dataset.filter;
    filterButtons.forEach((button) => button.classList.toggle("active", button === target));
    render();
    return;
  }

  if (target.dataset.openApproval) {
    openApproval(target.dataset.openApproval);
    return;
  }

  if (target.dataset.requestApproval) {
    try {
      await requestApproval(target.dataset.requestApproval, "Mahima");
      showToast("Approval request created");
      await refresh();
    } catch (error) {
      showToast(error.message, "error");
    }
    return;
  }

  if (target.dataset.promote) {
    try {
      await promoteRelease(target.dataset.promote, "Mahima");
      dialog.close();
      showToast("Release promoted");
      await refresh();
    } catch (error) {
      showToast(error.message, "error");
    }
    return;
  }

  if (target.dataset.openAudit) {
    try {
      dialog.innerHTML = auditDialog(await releaseAudit(target.dataset.openAudit));
      dialog.showModal();
    } catch (error) {
      showToast(error.message, "error");
    }
  }
});

dialog.addEventListener("submit", async (event) => {
  if (!event.target.matches("#decision-form")) return;
  event.preventDefault();
  const form = event.target;
  const submitter = event.submitter;
  const data = new FormData(form);

  try {
    const request = await recordDecision(form.dataset.requestId, {
      reviewer: data.get("reviewer"),
      team: data.get("team"),
      decision: submitter.value,
      reason: data.get("reason"),
    });
    dialog.close();
    showToast(request.status === "approved" ? "Approval complete" : "Decision recorded");
    await refresh();
    openApproval(request.id);
  } catch (error) {
    showToast(error.message, "error");
  }
});

refreshButton.addEventListener("click", refresh);
filterButtons.forEach((button) => button.addEventListener("click", () => {}));
refresh();

