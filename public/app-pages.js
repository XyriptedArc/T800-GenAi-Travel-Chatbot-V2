/* ==================== ACCOUNT & SECURITY PAGE ==================== */
function renderAccountPage() {
  if (!currentUser) return;
  const puterInfo = currentUser.puter_linked
    ? `@${escapeHtml(currentUser.puter_username || "Linked")}`
    : "Not Linked";
  document.getElementById("acc-profile-list").innerHTML = `
    <li><strong>Username:</strong> <code>${escapeHtml(currentUser.username)}</code></li>
    <li><strong>Registered:</strong> <code>${escapeHtml(currentUser.created_at)} UTC</code></li>
    <li><strong>Saved Conversations:</strong> <code>${conversations.length}</code></li>
    <li><strong>Theme Preference:</strong> <code>${escapeHtml((currentUser.theme || "dark").toUpperCase())}</code></li>
    <li><strong>Puter.js GenAI Account:</strong> <code>${puterInfo}</code></li>
  `;
}

document.getElementById("acc-puter-btn").addEventListener("click", async () => {
  const st = document.getElementById("acc-puter-status");
  if (typeof puter === "undefined") {
    st.textContent = "Puter.js script unavailable.";
    return;
  }
  st.textContent = "Opening Puter.js sign-in popup...";
  try {
    await puter.auth.signIn();
    const u = await puter.auth.getUser().catch(() => ({}));
    const uname = u?.username || "Connected";
    await markPuterLinked(uname);
    await refreshPuterAuth(false);
    renderAccountPage();
    st.textContent = `✅ Connected to Puter.js as @${uname}`;
  } catch (_) {
    st.textContent = "Sign-in cancelled or blocked by popup blocker.";
  }
});

document.getElementById("delete-account-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!document.getElementById("del-acc-chk").checked) {
    showToast("Please tick the confirmation checkbox first.");
    return;
  }
  const pw = document.getElementById("del-acc-pass").value;
  try {
    const res = await apiFetch("/api/auth/delete-account", { body: { password: pw } });
    document.getElementById("del-acc-pass").value = "";
    document.getElementById("del-acc-chk").checked = false;
    handleLogout(false);
    showToast("🗑️ " + res.message);
  } catch (err) {
    showToast("❌ " + err.message);
  }
});

/* ==================== INITIAL BOOTSTRAP ==================== */
(async function boot() {
  if (!authToken) {
    showAuthScreen();
    return;
  }
  try {
    const data = await apiFetch("/api/auth/me");
    hydrateBootstrap(data);
  } catch (_) {
    handleLogout(false);
  }
})();
