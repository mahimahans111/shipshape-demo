const releasesElement = document.querySelector("#releases");
const refreshButton = document.querySelector("#refresh");

function renderRelease(release) {
  return `
    <article class="release-card">
      <div class="release-title">
        <h2>${release.service}</h2>
        <span class="status status-${release.status}">${release.status}</span>
      </div>
      <p class="version">${release.version}</p>
      <dl>
        <div><dt>Environment</dt><dd>${release.environment}</dd></div>
        <div><dt>Owner</dt><dd>${release.owner}</dd></div>
      </dl>
      <button data-promote="${release.id}" ${release.environment === "production" ? "disabled" : ""}>
        Promote
      </button>
    </article>`;
}

async function loadReleases() {
  releasesElement.innerHTML = "<p>Loading releases...</p>";
  const response = await fetch("/api/releases");
  const payload = await response.json();
  releasesElement.innerHTML = payload.releases.map(renderRelease).join("");
}

releasesElement.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-promote]");
  if (!button) return;
  button.disabled = true;
  await fetch(`/api/releases/${button.dataset.promote}/promote`, { method: "POST" });
  await loadReleases();
});

refreshButton.addEventListener("click", loadReleases);
loadReleases();

