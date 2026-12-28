const TOKEN_KEY = "t800_travel_jwt";
const THEME_KEY = "t800_travel_theme";

let authToken = localStorage.getItem(TOKEN_KEY) || "";
let currentUser = null;
let conversations = [];
let conversationId = null;
let messages = [];
let currentNav = "chat";

let pendingAttachments = [];
let isBusy = false;
let tableCounter = 0;

/* ==================== TOAST & API HELPERS ==================== */
function showToast(text) {
  const box = document.getElementById("toast-container");
  const item = document.createElement("div");
  item.className = "toast-item";
  item.textContent = text;
  box.appendChild(item);
  setTimeout(() => item.remove(), 3400);
}

async function apiFetch(path, { method = null, body = null } = {}) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const httpMethod = method || (body !== null ? "POST" : "GET");
  const headers = { "Content-Type": "application/json" };
  if (authToken) headers["X-Auth-Token"] = authToken;
  const opts = { method: httpMethod, headers };
  if (body !== null) opts.body = JSON.stringify(body);

  const res = await fetch(cleanPath, opts);
  if (!res.ok) {
    let errText = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      errText = errJson.detail || errJson.error || errText;
    } catch (_) {
      errText = (await res.text()) || errText;
    }
    if (res.status === 401 && authToken && !cleanPath.startsWith("/api/auth/login")) {
      handleLogout(false);
    }
    throw new Error(errText);
  }
  return res.json();
}

/* ==================== THEME SYNC ==================== */
function applyTheme(theme, persistBackend = false) {
  const safe = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", safe);
  localStorage.setItem(THEME_KEY, safe);
  localStorage.setItem("t800_theme_mode", safe);
  if (currentUser) currentUser.theme = safe;

  document.getElementById("auth-theme-btn").textContent =
    safe === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
  document.getElementById("sidebar-theme-btn").textContent =
    safe === "dark" ? "☀️ Switch to Light Mode" : "🌙 Switch to Dark Mode";
  document.getElementById("quick-theme-btn").textContent =
    safe === "dark" ? "☀️ Light" : "🌙 Dark";

  if (persistBackend && authToken) {
    apiFetch("/api/theme", { body: { theme: safe } }).catch(() => {});
  }
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark", true);
}

document.getElementById("auth-theme-btn").addEventListener("click", toggleTheme);
document.getElementById("sidebar-theme-btn").addEventListener("click", toggleTheme);
document.getElementById("quick-theme-btn").addEventListener("click", toggleTheme);

applyTheme(localStorage.getItem(THEME_KEY) || "dark", false);

/* ==================== SIDEBAR & VIEW ROUTER ==================== */
window.toggleSidebar = function () {
  document.getElementById("sidebar").classList.toggle("collapsed");
};

function showAuthScreen() {
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("workspace-screen").classList.add("hidden");
}

function updateSidebarHeader() {
  if (!currentUser) return;
  document.getElementById("sb-username").textContent = `👤 ${currentUser.username}`;
  const statusEl = document.getElementById("sb-puter-status");
  if (currentUser.puter_linked) {
    statusEl.textContent = currentUser.puter_username
      ? `🟢 Puter.js: @${currentUser.puter_username}`
      : "🟢 Puter.js: Linked";
  } else {
    statusEl.textContent = "⏳ Awaiting Puter.js Login";
  }
}

function switchNav(target) {
  if (!currentUser) return;
  const safeTarget = target === "account" ? "account" : "chat";
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("workspace-screen").classList.remove("hidden");
  updateSidebarHeader();

  const gateEl = document.getElementById("view-gate");
  const fullMenus = document.getElementById("sidebar-full-menus");

  if (!currentUser.puter_linked) {
    fullMenus.classList.add("hidden");
    ["chat", "account"].forEach((v) =>
      document.getElementById(`view-${v}`).classList.add("hidden")
    );
    gateEl.classList.remove("hidden");
    document.getElementById("gate-username").textContent = currentUser.username;
    checkGateExistingPuter();
    return;
  }

  gateEl.classList.add("hidden");
  fullMenus.classList.remove("hidden");
  currentNav = safeTarget;

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.nav === safeTarget);
  });

  ["chat", "account"].forEach((v) => {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== safeTarget);
  });

  if (safeTarget === "account") renderAccountPage();
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchNav(btn.dataset.nav));
});
document.getElementById("sb-account-btn").addEventListener("click", () => switchNav("account"));

/* ==================== AUTHENTICATION FLOWS ==================== */
const tabLogin = document.getElementById("tab-btn-login");
const tabReg = document.getElementById("tab-btn-register");
const loginForm = document.getElementById("login-form");
const regForm = document.getElementById("register-form");
const authAlert = document.getElementById("auth-alert");

function setAuthAlert(msg) {
  if (!msg) {
    authAlert.classList.add("hidden");
    authAlert.textContent = "";
  } else {
    authAlert.textContent = msg;
    authAlert.classList.remove("hidden");
  }
}

tabLogin.addEventListener("click", () => {
  tabLogin.classList.add("active");
  tabReg.classList.remove("active");
  loginForm.classList.remove("hidden");
  regForm.classList.add("hidden");
  setAuthAlert("");
});

tabReg.addEventListener("click", () => {
  tabReg.classList.add("active");
  tabLogin.classList.remove("active");
  regForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  setAuthAlert("");
});

function hydrateBootstrap(data) {
  if (data.token) {
    authToken = data.token;
    localStorage.setItem(TOKEN_KEY, authToken);
  }
  currentUser = data.user;
  conversations = data.conversations || [];
  const activeConv = data.active_conversation;
  conversationId = activeConv ? activeConv.id : null;
  messages = data.messages || [];

  applyTheme(currentUser.theme || "dark", false);
  if (activeConv) {
    document.getElementById("conv-title").textContent = activeConv.title;
  }
  renderConversationSidebar();
  renderAllMessages();
  switchNav("chat");
  refreshPuterAuth(false).then(() => loadPuterModels());
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setAuthAlert("");
  const btn = document.getElementById("login-submit");
  btn.disabled = true;
  try {
    const data = await apiFetch("/api/auth/login", {
      body: {
        username: document.getElementById("login-user").value,
        password: document.getElementById("login-pass").value,
      },
    });
    document.getElementById("login-pass").value = "";
    hydrateBootstrap(data);
    showToast(`✈️ Welcome back, ${data.user.username}!`);
  } catch (err) {
    setAuthAlert(err.message);
  } finally {
    btn.disabled = false;
  }
});

regForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setAuthAlert("");
  const pw = document.getElementById("reg-pass").value;
  const cf = document.getElementById("reg-confirm").value;
  if (pw !== cf) {
    setAuthAlert("Passwords do not match.");
    return;
  }
  const btn = document.getElementById("reg-submit");
  btn.disabled = true;
  try {
    const curTheme = document.documentElement.getAttribute("data-theme") || "dark";
    const data = await apiFetch("/api/auth/register", {
      body: {
        username: document.getElementById("reg-user").value,
        password: pw,
        theme: curTheme,
      },
    });
    document.getElementById("reg-pass").value = "";
    document.getElementById("reg-confirm").value = "";
    hydrateBootstrap(data);
    showToast("🔔 Account created! Connect Puter.js to continue.");
  } catch (err) {
    setAuthAlert(err.message);
  } finally {
    btn.disabled = false;
  }
});

function handleLogout(notify = true) {
  authToken = "";
  currentUser = null;
  conversations = [];
  messages = [];
  localStorage.removeItem(TOKEN_KEY);
  showAuthScreen();
  if (notify) showToast("👋 You have been logged out.");
}

document.getElementById("sb-logout-btn").addEventListener("click", () => handleLogout(true));
document.getElementById("acc-logout-btn").addEventListener("click", () => handleLogout(true));

/* ==================== PUTER.JS ONBOARDING GATE & AUTH ==================== */
async function markPuterLinked(puterName) {
  const clean = (puterName || "Connected").replace(/^@/, "");
  const res = await apiFetch("/api/puter-linked", { body: { puter_username: clean } });
  if (res.user) currentUser = res.user;
  else if (currentUser) {
    currentUser.puter_linked = true;
    currentUser.puter_username = clean;
  }
  updateSidebarHeader();
}

async function checkGateExistingPuter() {
  const pill = document.getElementById("gate-status-pill");
  const contBtn = document.getElementById("gate-continue-btn");
  if (typeof puter === "undefined") {
    pill.textContent = "Error: Could not load js.puter.com/v2/.";
    return;
  }
  try {
    if (puter.auth && puter.auth.isSignedIn()) {
      const u = await puter.auth.getUser().catch(() => ({}));
      const uname = u?.username || "Connected";
      await markPuterLinked(uname);
      pill.textContent = `✅ Connected as @${uname}`;
      pill.className = "hud-pill ok";
      contBtn.disabled = false;
    }
  } catch (_) {}
}

document.getElementById("gate-signin-btn").addEventListener("click", async () => {
  if (typeof puter === "undefined") return;
  const btn = document.getElementById("gate-signin-btn");
  const pill = document.getElementById("gate-status-pill");
  const contBtn = document.getElementById("gate-continue-btn");
  btn.disabled = true;
  pill.textContent = "Opening Puter.js login popup...";
  try {
    await puter.auth.signIn();
    const u = await puter.auth.getUser().catch(() => ({}));
    const uname = u?.username || "Connected";
    await markPuterLinked(uname);
    pill.textContent = `✅ Verified Puter.js (@${uname})!`;
    pill.className = "hud-pill ok";
    contBtn.disabled = false;
  } catch (_) {
    pill.textContent = "Sign-in cancelled or blocked by popup blocker.";
    pill.className = "hud-pill warn";
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("gate-continue-btn").addEventListener("click", () => {
  if (currentUser && currentUser.puter_linked) {
    switchNav("chat");
    refreshPuterAuth(false).then(() => loadPuterModels());
    showToast("🚀 Puter.js verified! Welcome to T-800 GenAI Travel Chatbot.");
  }
});

const puterAuthPill = document.getElementById("puter-auth-pill");
const modelSelect = document.getElementById("model-select");

async function refreshPuterAuth(promptIfMissing = false) {
  if (typeof puter === "undefined") {
    puterAuthPill.textContent = "Puter.js: Offline";
    puterAuthPill.className = "hud-pill warn";
    return false;
  }
  try {
    let signedIn =
      puter.auth && typeof puter.auth.isSignedIn === "function"
        ? puter.auth.isSignedIn()
        : false;

    if (!signedIn && promptIfMissing) {
      await puter.auth.signIn();
      signedIn = puter.auth.isSignedIn();
    }

    if (signedIn) {
      let uname = "Connected";
      try {
        const u = await puter.auth.getUser();
        if (u && u.username) uname = "@" + u.username;
      } catch (_) {}
      puterAuthPill.textContent = "Puter.js: " + uname;
      puterAuthPill.className = "hud-pill ok clickable";
      if (currentUser && (!currentUser.puter_linked || !currentUser.puter_username)) {
        markPuterLinked(uname).catch(() => {});
      }
      return true;
    } else {
      puterAuthPill.textContent = "Sign in to Puter.js";
      puterAuthPill.className = "hud-pill warn clickable";
      return false;
    }
  } catch (_) {
    puterAuthPill.textContent = "Sign in to Puter.js";
    puterAuthPill.className = "hud-pill warn clickable";
    return false;
  }
}

puterAuthPill.addEventListener("click", async () => {
  await refreshPuterAuth(true);
  await loadPuterModels();
});

async function loadPuterModels() {
  if (typeof puter === "undefined" || !puter.ai || typeof puter.ai.listModels !== "function") {
    return;
  }
  try {
    const rawModels = await puter.ai.listModels();
    if (!Array.isArray(rawModels) || rawModels.length === 0) return;

    const prevVal = modelSelect.value || "gpt-4o-mini";
    const seen = new Set();
    const curatedTop = [
      "gpt-4o-mini",
      "gpt-4o",
      "gpt-5-nano",
      "gpt-5-mini",
      "claude-sonnet-4",
      "claude-3-7-sonnet",
      "gemini-2.5-flash",
      "gemini-2.5-pro",
      "deepseek-chat",
      "o3-mini",
    ];

    const extracted = [];
    for (const m of rawModels) {
      const id = typeof m === "string" ? m : m.id || m.name || m.model;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const provider = typeof m === "object" && m.provider ? m.provider : "";
      const visionHint = /gpt-4o|gpt-5|gpt-6|claude|gemini|vision|vl|pixtral|llama-4/i.test(id);
      extracted.push({ id, provider, vision: visionHint });
    }

    const priority = [];
    const rest = [];
    for (const item of extracted) {
      if (curatedTop.includes(item.id)) priority.push(item);
      else rest.push(item);
    }
    priority.sort((a, b) => curatedTop.indexOf(a.id) - curatedTop.indexOf(b.id));
    rest.sort((a, b) => a.id.localeCompare(b.id));
    const finalList = [...priority, ...rest.slice(0, 80)];

    if (finalList.length > 0) {
      modelSelect.innerHTML = "";
      for (const item of finalList) {
        const opt = document.createElement("option");
        opt.value = item.id;
        const badge = item.vision ? " [Vision]" : "";
        const prov = item.provider ? ` (${item.provider})` : "";
        opt.textContent = `${item.id}${badge}${prov}`;
        modelSelect.appendChild(opt);
      }
      if ([...modelSelect.options].some((o) => o.value === prevVal)) {
        modelSelect.value = prevVal;
      }
    }
  } catch (_) {}
}

/* ==================== CONVERSATIONS SIDEBAR ==================== */
function renderConversationSidebar() {
  const wrap = document.getElementById("conv-list");
  wrap.innerHTML = "";
  conversations.slice(0, 15).forEach((conv) => {
    const cid = conv.id;
    const row = document.createElement("div");
    row.className = "conv-item-row";

    const selBtn = document.createElement("button");
    selBtn.type = "button";
    selBtn.className = "conv-select-btn" + (cid === conversationId ? " active" : "");
    const prefix = cid === conversationId ? "🔴 " : "💬 ";
    const title = String(conv.title || "Travel Chat");
    const shortT = title.length > 25 ? title.slice(0, 24) + "…" : title;
    selBtn.textContent = `${prefix}${shortT} (${conv.message_count || 0})`;
    selBtn.title = `${title} · Updated ${conv.updated_at} UTC`;
    selBtn.onclick = async () => {
      const res = await apiFetch(`/api/conversations/${cid}`);
      conversationId = res.conversation.id;
      messages = res.messages || [];
      document.getElementById("conv-title").textContent = res.conversation.title;
      renderConversationSidebar();
      renderAllMessages();
      switchNav("chat");
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "conv-del-btn";
    delBtn.textContent = "🗑️";
    delBtn.title = "Delete conversation";
    delBtn.onclick = async () => {
      const res = await apiFetch(`/api/conversations/${cid}`, { method: "DELETE" });
      conversations = res.conversations || [];
      conversationId = res.active_conversation.id;
      messages = res.messages || [];
      document.getElementById("conv-title").textContent = res.active_conversation.title;
      renderConversationSidebar();
      renderAllMessages();
    };

    row.appendChild(selBtn);
    row.appendChild(delBtn);
    wrap.appendChild(row);
  });
}

document.getElementById("new-chat-btn").addEventListener("click", async () => {
  const res = await apiFetch("/api/conversations", { body: { title: "New Travel Chat" } });
  conversations = res.conversations || [];
  conversationId = res.conversation.id;
  messages = [];
  document.getElementById("conv-title").textContent = res.conversation.title;
  renderConversationSidebar();
  renderAllMessages();
  switchNav("chat");
});

/* ==================== SAFE GFM MARKDOWN RENDERER ==================== */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderInlineMarkdown(text) {
  let s = escapeHtml(text);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  return s;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const cells = splitTableRow(line);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function renderMarkdown(md) {
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let i = 0;
  let inCode = false;
  let codeBuf = [];

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        inCode = false;
        html += `<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`;
      }
      i++;
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      i++;
      continue;
    }

    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      lines[i + 1].includes("|") &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      tableCounter++;
      const tid = `travel-tbl-${tableCounter}`;
      html += `<div class="table-wrap">
        <div class="table-toolbar">
          <span>TABLE (${rows.length} rows)</span>
          <div class="table-toolbar-actions">
            <button class="tbl-btn" type="button" onclick="copyTableText('${tid}')">Copy</button>
            <button class="tbl-btn" type="button" onclick="exportTableCsv('${tid}')">Export CSV</button>
          </div>
        </div>
        <div class="table-scroll">
          <table class="travel-table" id="${tid}">
            <thead><tr>${headers.map((h) => `<th>${renderInlineMarkdown(h)}</th>`).join("")}</tr></thead>
            <tbody>
              ${rows
                .map(
                  (r) =>
                    `<tr>${headers
                      .map((_, idx) => `<td>${renderInlineMarkdown(r[idx] || "")}</td>`)
                      .join("")}</tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
      continue;
    }

    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      html += `<h${hMatch[1].length}>${renderInlineMarkdown(hMatch[2])}</h${hMatch[1].length}>`;
      i++;
      continue;
    }

    if (line.trim().startsWith(">")) {
      const bq = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        bq.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      html += `<blockquote>${bq.map(renderInlineMarkdown).join("<br>")}</blockquote>`;
      continue;
    }

    if (/^\s*[-*•]\s+/.test(line)) {
      html += "<ul>";
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        html += `<li>${renderInlineMarkdown(lines[i].replace(/^\s*[-*•]\s+/, ""))}</li>`;
        i++;
      }
      html += "</ul>";
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      html += "<ol>";
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        html += `<li>${renderInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`;
        i++;
      }
      html += "</ol>";
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      para.push(renderInlineMarkdown(lines[i]));
      i++;
    }
    html += `<p>${para.join("<br>")}</p>`;
  }

  if (inCode && codeBuf.length) {
    html += `<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`;
  }
  return html;
}

window.copyTableText = function (tableId) {
  const tbl = document.getElementById(tableId);
  if (!tbl) return;
  const lines = [...tbl.querySelectorAll("tr")].map((tr) =>
    [...tr.children].map((td) => td.innerText.replace(/\s+/g, " ").trim()).join("\t")
  );
  navigator.clipboard?.writeText(lines.join("\n")).then(() => showToast("📋 Table copied to clipboard!"));
};

window.exportTableCsv = function (tableId) {
  const tbl = document.getElementById(tableId);
  if (!tbl) return;
  const csvLines = [...tbl.querySelectorAll("tr")].map((tr) =>
    [...tr.children]
      .map((td) => `"${td.innerText.replace(/"/g, '""').replace(/\s+/g, " ").trim()}"`)
      .join(",")
  );
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${tableId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};
