/* ==================== PURE GENAI CHAT THREAD & T-800 CONSOLE ==================== */
const chatScroll = document.getElementById("chat-scroll");
const promptInput = document.getElementById("prompt-input");
const sendBtn = document.getElementById("send-btn");
const uploadBtn = document.getElementById("upload-btn");
const fileInput = document.getElementById("file-input");
const voiceBtn = document.getElementById("voice-btn");
const voiceLang = document.getElementById("voice-lang");
const voiceAutoSend = document.getElementById("voice-autosend");
const voiceLive = document.getElementById("voice-live");
const attachmentTray = document.getElementById("attachment-tray");
const terminatorDock = document.getElementById("terminator-dock");
const t800Eye = document.getElementById("t800-eye");
const hudStatus = document.getElementById("hud-status-readout");
const convTitleEl = document.getElementById("conv-title");

const GENAI_TRAVEL_SYSTEM_PROMPT =
  "You are T-800 Travel AI, a knowledgeable, warm, and practical Personal Travel Assistant powered 100% by Generative AI. " +
  "Help the traveler naturally in freeform conversation with destination ideas, custom itineraries, budgets, flights, transit, hotels, local food, packing lists, cultural etiquette, and travel health or safety advice. " +
  "Respond clearly in natural Markdown (headings, bullet points, bold highlights, and tables only when genuinely helpful). " +
  "When the traveler attaches photos, screenshots, CSV/text files, or voice transcripts, analyze them directly and answer their request thoroughly.";

function renderAllMessages() {
  chatScroll.innerHTML = "";
  if (!messages.length) {
    chatScroll.innerHTML = `
      <div class="welcome-card">
        <h2>✈️ T-800 GenAI Personal Travel Assistant</h2>
        <p>
          Powered 100% by <strong>Generative AI (Puter.js)</strong> with cloud conversation sync on
          <strong>Vercel + Neon Postgres</strong>.<br>
          Ask any travel question naturally, attach travel photos, documents, or CSV files, or click 🎤 to speak.
        </p>
        <div class="quick-grid">
          <button class="quick-btn" type="button" onclick="useQuickPrompt('What are some underrated neighborhoods and local experiences in Tokyo and Kyoto away from the main tourist crowds?')">
            <strong>🗾 Hidden Gems &amp; Local Culture</strong>
            Underrated neighborhoods in Tokyo &amp; Kyoto
          </button>
          <button class="quick-btn" type="button" onclick="useQuickPrompt('Help me plan a relaxed 5-day trip to Bali for 2 people with a mix of beaches, scenic cafes, and nature.')">
            <strong>🌴 Custom Trip Brainstorming</strong>
            Relaxed 5-day Bali getaway for 2 people
          </button>
          <button class="quick-btn" type="button" onclick="useQuickPrompt('What local dishes and night markets should I try first in Taipei, and roughly how much should I budget per day?')">
            <strong>🍜 Local Food &amp; Daily Budgets</strong>
            Must-try dishes &amp; night markets in Taipei
          </button>
          <button class="quick-btn" type="button" onclick="useQuickPrompt('Give me a practical packing checklist and health/safety tips for a 10-day trip across Southeast Asia.')">
            <strong>🎒 Smart Packing &amp; Travel Tips</strong>
            10-day Southeast Asia checklist &amp; travel prep
          </button>
        </div>
      </div>
    `;
    return;
  }
  for (let idx = 0; idx < messages.length; idx++) {
    appendMessageDom(messages[idx]);
  }
  scrollToBottom();
}

window.useQuickPrompt = function (text) {
  promptInput.value = text;
  autoResizeTextarea();
  sendMessage();
};

function appendMessageDom(msg) {
  const row = document.createElement("div");
  row.className = `msg-row ${msg.role}`;

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  const uname = currentUser ? currentUser.username : "Traveler";
  const who =
    msg.role === "user"
      ? `👤 ${uname}`
      : `🤖 T-800 Travel AI${msg.model ? " · " + msg.model : ""}`;
  const timeStr = msg.created_at ? msg.created_at.slice(11, 16) : "";
  meta.textContent = timeStr ? `${who} · ${timeStr}` : who;
  row.appendChild(meta);

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";

  if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
    const attWrap = document.createElement("div");
    attWrap.className = "msg-attachments";
    for (const a of msg.attachments) {
      if (a.type === "image" && a.previewUrl) {
        const img = document.createElement("img");
        img.src = a.previewUrl;
        img.alt = a.name || "Uploaded image";
        img.className = "msg-attach-img";
        attWrap.appendChild(img);
      } else {
        const chip = document.createElement("span");
        chip.className = "msg-attach-chip";
        const ic =
          a.type === "csv" ? "📊" : a.type === "audio" ? "🔊" : a.type === "image" ? "🖼️" : "📄";
        chip.textContent = `${ic} ${a.name}`;
        attWrap.appendChild(chip);
      }
    }
    bubble.appendChild(attWrap);
  }

  const contentDiv = document.createElement("div");
  if (msg.role === "assistant") {
    contentDiv.innerHTML = renderMarkdown(msg.content);
  } else {
    contentDiv.textContent = msg.content;
  }
  bubble.appendChild(contentDiv);
  row.appendChild(bubble);

  chatScroll.appendChild(row);
}

function scrollToBottom() {
  chatScroll.scrollTop = chatScroll.scrollHeight;
}

/* ==================== FILE, PHOTO, CSV/TEXT & AUDIO UPLOAD ==================== */
uploadBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (e) => {
  handleFiles(e.target.files);
  fileInput.value = "";
});

terminatorDock.addEventListener("dragover", (e) => {
  e.preventDefault();
  terminatorDock.classList.add("drag-over");
});
terminatorDock.addEventListener("dragleave", () => {
  terminatorDock.classList.remove("drag-over");
});
terminatorDock.addEventListener("drop", (e) => {
  e.preventDefault();
  terminatorDock.classList.remove("drag-over");
  if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
});

promptInput.addEventListener("paste", (e) => {
  const items = e.clipboardData?.items || [];
  const files = [];
  for (const it of items) {
    if (it.kind === "file") {
      const f = it.getAsFile();
      if (f) files.push(f);
    }
  }
  if (files.length) handleFiles(files);
});

function resizeImageToDataUrl(file, maxDim = 1400) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        if (scale >= 1) return resolve(reader.result);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
      const dataUrl = await resizeImageToDataUrl(file);
      pendingAttachments.push({ type: "image", name: file.name, dataUrl, previewUrl: dataUrl });
    } else if (lower.endsWith(".csv")) {
      const rawText = await file.text();
      pendingAttachments.push({ type: "csv", name: file.name, text: rawText.slice(0, 12000) });
      hudStatus.textContent = `FILE ATTACHED: ${file.name}`;
    } else if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|webm)$/i.test(lower)) {
      pendingAttachments.push({ type: "audio", name: file.name, fileObj: file });
    } else {
      const text = await file.text();
      pendingAttachments.push({ type: "text", name: file.name, text: text.slice(0, 12000) });
    }
  }
  renderAttachmentTray();
}

function renderAttachmentTray() {
  attachmentTray.innerHTML = "";
  if (!pendingAttachments.length) {
    attachmentTray.classList.remove("has-items");
    return;
  }
  attachmentTray.classList.add("has-items");
  pendingAttachments.forEach((att, idx) => {
    const el = document.createElement("div");
    el.className = "att-item";
    if (att.type === "image") {
      const img = document.createElement("img");
      img.src = att.previewUrl;
      img.className = "att-thumb";
      el.appendChild(img);
    } else {
      const icon = document.createElement("span");
      icon.textContent = att.type === "csv" ? "📊" : att.type === "audio" ? "🔊" : "📄";
      el.appendChild(icon);
    }
    const nameSpan = document.createElement("span");
    nameSpan.textContent = att.name;
    el.appendChild(nameSpan);

    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "att-remove";
    rm.textContent = "×";
    rm.onclick = () => {
      pendingAttachments.splice(idx, 1);
      renderAttachmentTray();
    };
    el.appendChild(rm);
    attachmentTray.appendChild(el);
  });
}

/* ==================== VOICE RECOGNITION (SPEECH-TO-TEXT) ==================== */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;
let mediaRecorder = null;
let recordedChunks = [];

function setVoiceUi(active, note = "") {
  isListening = active;
  voiceBtn.classList.toggle("recording", active);
  t800Eye.classList.toggle("listening", active);
  voiceLive.textContent = note;
  if (active) hudStatus.textContent = "VOICE SCANNER ACTIVE // LISTENING...";
  else if (!isBusy) hudStatus.textContent = "SYSTEM READY // PUTER.JS GENAI ONLINE";
}

voiceBtn.addEventListener("click", async () => {
  if (isListening) {
    if (recognition) {
      try {
        recognition.stop();
      } catch (_) {}
    }
    if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
    setVoiceUi(false, "");
    return;
  }

  if (SpeechRec) {
    try {
      recognition = new SpeechRec();
      recognition.lang = voiceLang.value || "en-US";
      recognition.interimResults = true;
      recognition.continuous = false;

      const baseText = promptInput.value.trim();
      let finalTranscript = "";

      recognition.onstart = () => setVoiceUi(true, "🎙 Listening... speak your travel question");
      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += t + " ";
          else interim += t;
        }
        promptInput.value = [baseText, finalTranscript.trim(), interim.trim()]
          .filter(Boolean)
          .join(" ");
        autoResizeTextarea();
        voiceLive.textContent = interim ? `Hearing: "${interim}"` : "Voice captured!";
      };
      recognition.onerror = (ev) => setVoiceUi(false, `Mic error: ${ev.error}`);
      recognition.onend = () => {
        setVoiceUi(false, finalTranscript.trim() ? "Voice converted to text ✓" : "");
        if (voiceAutoSend.checked && promptInput.value.trim()) sendMessage();
      };
      recognition.start();
      return;
    } catch (_) {}
  }

  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(recordedChunks, { type: "audio/webm" });
        voiceLive.textContent = "Transcribing audio via Puter.js...";
        try {
          const res = await puter.ai.speech2txt(audioBlob, {
            language: (voiceLang.value || "en-US").slice(0, 2),
          });
          const txt = typeof res === "string" ? res : res?.text || "";
          if (txt) {
            promptInput.value = (promptInput.value ? promptInput.value + " " : "") + txt;
            autoResizeTextarea();
            voiceLive.textContent = "Transcribed ✓";
            if (voiceAutoSend.checked) sendMessage();
          } else {
            voiceLive.textContent = "No speech detected.";
          }
        } catch (e) {
          voiceLive.textContent = "Voice transcription failed: " + (e.message || e);
        }
      };
      mediaRecorder.start();
      setVoiceUi(true, "🎙 Recording audio... click 🎤 again to transcribe");
    } catch (_) {
      voiceLive.textContent = "Microphone access denied or unavailable.";
    }
  } else {
    voiceLive.textContent = "Voice input not supported in this browser.";
  }
});

function autoResizeTextarea() {
  promptInput.style.height = "auto";
  promptInput.style.height = Math.min(promptInput.scrollHeight, 92) + "px";
}
promptInput.addEventListener("input", autoResizeTextarea);
promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

function extractPuterText(response) {
  if (typeof response === "string") return response;
  if (!response) return "";
  const content = response?.message?.content ?? response?.text ?? response?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text || ""))
      .filter(Boolean)
      .join("\n");
  }
  return JSON.stringify(response, null, 2);
}

/* ==================== MAIN GENAI CHAT SEND WORKFLOW ==================== */
async function sendMessage() {
  if (isBusy) return;
  const rawText = promptInput.value.trim();
  if (!rawText && pendingAttachments.length === 0) return;

  if (typeof puter === "undefined") {
    alert("Puter.js script did not load. Please check your internet connection.");
    return;
  }

  const authed = await refreshPuterAuth(true);
  if (!authed) {
    voiceLive.textContent = "Please sign in to your Puter.js account first.";
    return;
  }

  const selectedModel = modelSelect.value || "gpt-4o-mini";
  isBusy = true;
  sendBtn.disabled = true;
  t800Eye.classList.add("scanning");
  hudStatus.textContent = `QUERYING ${selectedModel.toUpperCase()} VIA PUTER.JS GENAI...`;

  const currentAttachments = [...pendingAttachments];
  pendingAttachments = [];
  renderAttachmentTray();
  promptInput.value = "";
  autoResizeTextarea();

  const audioTranscripts = [];
  for (const att of currentAttachments) {
    if (att.type === "audio" && att.fileObj && puter.ai?.speech2txt) {
      hudStatus.textContent = `TRANSCRIBING AUDIO: ${att.name}...`;
      try {
        const tr = await puter.ai.speech2txt(att.fileObj);
        const tStr = typeof tr === "string" ? tr : tr?.text || "";
        if (tStr) audioTranscripts.push(`[Audio ${att.name}]: ${tStr}`);
      } catch (_) {
        audioTranscripts.push(`[Audio ${att.name}]: (could not transcribe)`);
      }
    }
  }

  const displayUserText =
    [rawText, ...audioTranscripts].filter(Boolean).join("\n") ||
    "Please analyze the attached travel photos or files and share helpful insights.";

  const uiAtts = currentAttachments.map((a) => ({
    type: a.type,
    name: a.name,
    previewUrl: a.type === "image" ? a.previewUrl : undefined,
  }));

  const userMsgObj = {
    role: "user",
    content: displayUserText,
    attachments: uiAtts,
    created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  };
  if (messages.length === 0) chatScroll.innerHTML = "";
  messages.push(userMsgObj);
  appendMessageDom(userMsgObj);

  const thinkingRow = document.createElement("div");
  thinkingRow.className = "msg-row assistant";
  thinkingRow.innerHTML = `
    <div class="msg-meta">🤖 T-800 Travel AI · ${escapeHtml(selectedModel)}</div>
    <div class="msg-bubble">
      <div class="thinking-dots">
        <span></span><span></span><span></span>
        <em>Generating response with ${escapeHtml(selectedModel)}...</em>
      </div>
    </div>
  `;
  chatScroll.appendChild(thinkingRow);
  scrollToBottom();

  // Persist user message to Neon Postgres (lightweight attachment metadata only)
  apiFetch("/api/messages", {
    body: {
      conversation_id: conversationId,
      role: "user",
      content: displayUserText,
      attachments: uiAtts.map((a) => ({ type: a.type, name: a.name })),
    },
  })
    .then((res) => {
      if (res.message?.conversation_title) convTitleEl.textContent = res.message.conversation_title;
      if (res.conversations) {
        conversations = res.conversations;
        renderConversationSidebar();
      }
    })
    .catch(() => {});

  try {
    const fileContextPieces = currentAttachments
      .filter((a) => a.type === "csv" || a.type === "text")
      .map((a) => `[Attached File: ${a.name}]\n${a.text}`);

    const historyTurns = messages.slice(-11, -1).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

    const images = currentAttachments.filter((a) => a.type === "image" && a.dataUrl);
    const enrichedUserPrompt = fileContextPieces.length
      ? `${displayUserText}\n\n--- Attached File Contents ---\n${fileContextPieces.join("\n\n").slice(0, 12000)}`
      : displayUserText;

    let puterResponse;
    if (images.length > 0) {
      const contentParts = [{ type: "text", text: enrichedUserPrompt }];
      for (const img of images) {
        contentParts.push({ type: "image_url", image_url: { url: img.dataUrl } });
      }
      const chatMessages = [
        { role: "system", content: GENAI_TRAVEL_SYSTEM_PROMPT },
        ...historyTurns,
        { role: "user", content: contentParts },
      ];
      try {
        puterResponse = await puter.ai.chat(chatMessages, { model: selectedModel });
      } catch (_) {
        const fallbackPrompt = `${GENAI_TRAVEL_SYSTEM_PROMPT}\n\nUser Question: ${enrichedUserPrompt}`;
        puterResponse = await puter.ai.chat(fallbackPrompt, images[0].dataUrl, {
          model: selectedModel,
        });
      }
    } else {
      const chatMessages = [
        { role: "system", content: GENAI_TRAVEL_SYSTEM_PROMPT },
        ...historyTurns,
        { role: "user", content: enrichedUserPrompt },
      ];
      puterResponse = await puter.ai.chat(chatMessages, { model: selectedModel });
    }

    const aiText = extractPuterText(puterResponse) || "No response received from model.";
    thinkingRow.remove();

    const aiMsgObj = {
      role: "assistant",
      content: aiText,
      model: selectedModel,
      created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
    };
    messages.push(aiMsgObj);
    appendMessageDom(aiMsgObj);
    scrollToBottom();

    const savedRes = await apiFetch("/api/messages", {
      body: {
        conversation_id: conversationId,
        role: "assistant",
        content: aiText,
        model: selectedModel,
      },
    }).catch(() => null);
    if (savedRes?.conversations) {
      conversations = savedRes.conversations;
      renderConversationSidebar();
    }

    hudStatus.textContent = `COMPLETE // ${selectedModel.toUpperCase()} READY`;
  } catch (err) {
    thinkingRow.remove();
    const errMsg = {
      role: "assistant",
      content: `**Error communicating with Puter.js GenAI:**\n\`${err?.message || JSON.stringify(err)}\`\n\nMake sure you are signed into **Puter.js** (top-right pill) and try again.`,
      model: selectedModel,
    };
    messages.push(errMsg);
    appendMessageDom(errMsg);
    scrollToBottom();
    hudStatus.textContent = "ERROR // CHECK PUTER.JS AUTH OR MODEL";
  } finally {
    isBusy = false;
    sendBtn.disabled = false;
    t800Eye.classList.remove("scanning");
    promptInput.focus();
  }
}

sendBtn.addEventListener("click", sendMessage);
