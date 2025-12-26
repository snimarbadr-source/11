/* ========= بيانات ========= */
const LOCS = ["لوس", "ساندي", "بوليتو", "خارج الخدمة"];

let rows = []; // {id, code, name, loc}
let editingId = null;

const $ = (id) => document.getElementById(id);

/* ========= عناصر ========= */
const rowsTbody = $("rowsTbody");
const finalText = $("finalText");

const receiverName = $("receiverName");
const receiverCode = $("receiverCode");
const deputyName = $("deputyName");
const deputyCode = $("deputyCode");
const notesEl = $("notes");

const imageInput = $("imageInput");
const dropzone = $("dropzone");
const runOcrBtn = $("runOcrBtn");
const ocrRaw = $("ocrRaw");
const parseOcrBtn = $("parseOcrBtn");
const demoFillBtn = $("demoFillBtn");

const addRowBtn = $("addRowBtn");
const copyBtn = $("copyBtn");
const clearAllBtn = $("clearAllBtn");

/* ========= مودال ========= */
const modalOverlay = $("modalOverlay");
const modalTitle = $("modalTitle");
const modalClose = $("modalClose");
const modalSave = $("modalSave");
const modalDelete = $("modalDelete");
const mCode = $("mCode");
const mName = $("mName");
const mLoc = $("mLoc");

/* ========= أدوات ========= */
const uid = () => Math.random().toString(36).slice(2, 10);

function sanitizeArabicName(s) {
  // يسمح فقط بحروف عربية + مسافات
  return (s || "")
    .replace(/[^\u0600-\u06FF\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeCode(s) {
  // يسمح A-Z 0-9 ويزيل الشرطات والفراغات داخل الكود
  return (s || "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-/g, "")
    .trim();
}

function removeJunkSymbols(s) {
  // يشيل رموز غريبة مثل #!@@$%%...
  return (s || "").replace(/[#!@\$%\^&\*\(\)\[\]\{\}_=+\\|;:'",.<>\/\?~`]+/g, " ");
}

function extractCodeAndName(line) {
  // يدعم:
  // "DA2 وليد حرب" | "وليد حرب DA2" | "N-4 عبدالله زمان" | "عبدالله زمان N-4"
  let clean = removeJunkSymbols(line)
    .replace(/\u200f|\u200e/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return null;

  // كود: 1-4 حروف انجليزية + رقم(1-3) مع احتمال شرطة
  const codeMatch = clean.match(/([A-Za-z]{1,4}\s*-\s*\d{1,3}|[A-Za-z]{1,4}\s*\d{1,3})/);
  if (!codeMatch) return null;

  const rawCode = codeMatch[0];
  const code = sanitizeCode(rawCode);

  // الاسم = باقي السطر بعد حذف الكود
  let namePart = clean.replace(rawCode, " ").trim();
  const name = sanitizeArabicName(namePart);

  if (!code || !name) return null;
  return { code, name };
}

function autoSplitToModalFields(text) {
  // إذا لصق المستخدم سطر كامل في أي حقل بالمودال
  const item = extractCodeAndName(text);
  if (!item) return false;

  // لو الاسم فاضي أو مختلف بوضوح، عبّه
  mCode.value = item.code;
  mName.value = item.name;
  return true;
}

/* ========= رندر سريع للجدول ========= */
function renderRows() {
  const html = rows.map(r => {
    const locPill = `<span class="pill">${escapeHtml(r.loc)}</span>`;
    return `
      <tr data-id="${r.id}">
        <td>${escapeHtml(r.code)}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${locPill}</td>
        <td>
          <div class="t-actions">
            <button class="btn small btn-secondary" data-action="edit">تعديل</button>
            <button class="btn small btn-ghost" data-action="dup">نسخ</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  rowsTbody.innerHTML = html;
  rebuildFinalText();
}

function escapeHtml(s){
  return String(s || "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

/* ========= بناء النص النهائي ========= */
function rebuildFinalText() {
  const rName = sanitizeArabicName(receiverName.value);
  const rCode = sanitizeCode(receiverCode.value);
  const dName = sanitizeArabicName(deputyName.value);
  const dCode = sanitizeCode(deputyCode.value);
  const notes = (notesEl.value || "").trim();

  const groups = {
    "لوس": [],
    "ساندي": [],
    "بوليتو": [],
    "خارج الخدمة": [],
  };

  for (const r of rows) {
    if (!groups[r.loc]) groups[r.loc] = [];
    groups[r.loc].push(r);
  }

  // عدد الميدان = كل اللي مواقعهم مو "خارج الخدمة" + النائب (إذا موجود)
  // المستلم لا يُحسب
  let inFieldCount = 0;
  if (dName && dCode) inFieldCount += 1;

  for (const loc of ["لوس", "ساندي", "بوليتو"]) {
    inFieldCount += (groups[loc]?.length || 0);
  }

  const offCount = (groups["خارج الخدمة"]?.length || 0);

  const lines = [];
  lines.push("📌 استلام العمليات 📌");
  lines.push("");

  lines.push(`المستلم : ${rName || "—"}${rCode ? " | " + rCode : ""}`);
  lines.push("");
  lines.push(`النائب : ${dName || "—"}${dCode ? " | " + dCode : ""}`);
  lines.push("");
  lines.push(`عدد و اسماء الوحدات الاسعافيه في الميدان :{${inFieldCount}}`);
  lines.push("");

  lines.push("🏥 مستشفى لوس");
  lines.push(formatGroup(groups["لوس"]));
  lines.push("");
  lines.push("🏥 مستشفى ساندي");
  lines.push(formatGroup(groups["ساندي"]));
  lines.push("");
  lines.push("🏥 مستشفى بوليتو");
  lines.push(formatGroup(groups["بوليتو"]));
  lines.push("");
  lines.push(`خارج الخدمة : (${offCount})`);
  if (offCount > 0) lines.push(formatGroup(groups["خارج الخدمة"]));
  lines.push("");
  lines.push("🎙️ تم استلام العمليات و جاهزون للتعامل مع البلاغات");
  lines.push("");
  lines.push(`الملاحظات : ${notes || "—"}`);

  finalText.value = lines.join("\n");
}

function formatGroup(arr){
  if (!arr || arr.length === 0) return "—";
  return arr.map(x => `${x.name} | ${x.code}`).join("\n");
}

/* ========= مودال ========= */
function openModal(mode, row) {
  modalOverlay.classList.remove("hidden");
  if (mode === "add") {
    editingId = null;
    modalTitle.textContent = "إضافة سطر";
    modalDelete.classList.add("hidden");
    mCode.value = "";
    mName.value = "";
    mLoc.value = "لوس";
    mCode.focus();
  } else {
    editingId = row.id;
    modalTitle.textContent = "تعديل السطر";
    modalDelete.classList.remove("hidden");
    mCode.value = row.code;
    mName.value = row.name;
    mLoc.value = row.loc;
    mName.focus();
  }
}

function closeModal() {
  modalOverlay.classList.add("hidden");
  editingId = null;
}

function saveModal() {
  // يسمح أن المستخدم لصق سطر كامل في أي حقل
  autoSplitToModalFields(mCode.value);
  autoSplitToModalFields(mName.value);

  const code = sanitizeCode(mCode.value);
  const name = sanitizeArabicName(mName.value);
  const loc = LOCS.includes(mLoc.value) ? mLoc.value : "لوس";

  if (!code || !name) {
    alert("لازم الكود + الاسم.");
    return;
  }

  if (editingId) {
    const idx = rows.findIndex(r => r.id === editingId);
    if (idx !== -1) rows[idx] = { ...rows[idx], code, name, loc };
  } else {
    rows.unshift({ id: uid(), code, name, loc }); // إضافة بالأعلى
  }

  closeModal();
  renderRows();
}

function deleteModal() {
  if (!editingId) return;
  rows = rows.filter(r => r.id !== editingId);
  closeModal();
  renderRows();
}

/* لصق/كتابة في المودال => توزيع تلقائي */
["paste","input"].forEach(evt=>{
  mCode.addEventListener(evt, (e)=>{
    // خلّه على microtask عشان يلحق النص يلصق
    queueMicrotask(()=> autoSplitToModalFields(mCode.value));
  });
  mName.addEventListener(evt, (e)=>{
    queueMicrotask(()=> autoSplitToModalFields(mName.value));
  });
});

/* ========= OCR ========= */
let selectedImageFile = null;

imageInput.addEventListener("change", (e) => {
  selectedImageFile = e.target.files?.[0] || null;
});

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  const f = e.dataTransfer.files?.[0];
  if (f) selectedImageFile = f;
});

runOcrBtn.addEventListener("click", async () => {
  if (!selectedImageFile) {
    alert("ارفع صورة أولاً.");
    return;
  }

  runOcrBtn.disabled = true;
  runOcrBtn.textContent = "جارٍ OCR...";

  try {
    const result = await Tesseract.recognize(selectedImageFile, "ara+eng");
    const text = (result?.data?.text || "").trim();
    ocrRaw.value = text;
  } catch (err) {
    console.error(err);
    alert("صار خطأ في OCR. جرّب صورة أوضح/أقرب للقائمة.");
  } finally {
    runOcrBtn.disabled = false;
    runOcrBtn.textContent = "تشغيل OCR";
  }
});

parseOcrBtn.addEventListener("click", () => {
  const text = ocrRaw.value || "";
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  const extracted = [];
  for (const line of lines) {
    const item = extractCodeAndName(line);
    if (item) extracted.push(item);
  }

  if (extracted.length === 0) {
    alert("ما قدرت أطلع أسماء/أكواد من النص. جرّب قص الصورة أو وضوح أعلى.");
    return;
  }

  const newRows = extracted.map(x => ({ id: uid(), code: x.code, name: x.name, loc: "لوس" }));

  // دمج + بدون تكرار نفس (code+name)
  const seen = new Set(rows.map(r => `${r.code}::${r.name}`));
  for (const r of newRows) {
    const k = `${r.code}::${r.name}`;
    if (!seen.has(k)) {
      rows.push(r);
      seen.add(k);
    }
  }

  renderRows();
});

demoFillBtn.addEventListener("click", () => {
  receiverName.value = "محمد تبر";
  receiverCode.value = "D1";
  deputyName.value = "شيرو هاروتو";
  deputyCode.value = "D2";
  notesEl.value = "تحديث";

  rows = [
    {id:uid(), code:"D2", name:"شيرو هاروتو", loc:"لوس"},
    {id:uid(), code:"N2", name:"فراس عسيري", loc:"لوس"},
    {id:uid(), code:"C16", name:"لهبش الكاسر", loc:"لوس"},
    {id:uid(), code:"DS2", name:"سنمار بدر", loc:"ساندي"},
    {id:uid(), code:"DA1", name:"سياف الاعور", loc:"ساندي"},
    {id:uid(), code:"N4", name:"عبدالله زمان", loc:"ساندي"},
    {id:uid(), code:"D3", name:"مناحي نواف", loc:"بوليتو"},
    {id:uid(), code:"C19", name:"احمد الحريجي", loc:"بوليتو"},
  ];
  renderRows();
});

/* ========= أحداث عامة ========= */
addRowBtn.addEventListener("click", () => openModal("add"));

modalClose.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});
modalSave.addEventListener("click", saveModal);
modalDelete.addEventListener("click", deleteModal);

rowsTbody.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const tr = e.target.closest("tr");
  if (!tr) return;

  const id = tr.getAttribute("data-id");
  const row = rows.find(r => r.id === id);
  if (!row) return;

  const action = btn.getAttribute("data-action");
  if (action === "edit") {
    openModal("edit", row);
  } else if (action === "dup") {
    rows.unshift({ ...row, id: uid() });
    renderRows();
  }
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(finalText.value || "");
    copyBtn.textContent = "تم النسخ ✅";
    setTimeout(() => (copyBtn.textContent = "نسخ للحافظة"), 900);
  } catch {
    alert("ما قدرت أنسخ. جرّب من المتصفح صلاحيات النسخ.");
  }
});

clearAllBtn.addEventListener("click", () => {
  if (!confirm("متأكد تبغى مسح كل البيانات؟")) return;
  rows = [];
  receiverName.value = "";
  receiverCode.value = "";
  deputyName.value = "";
  deputyCode.value = "";
  notesEl.value = "";
  ocrRaw.value = "";
  renderRows();
});

[receiverName, receiverCode, deputyName, deputyCode, notesEl].forEach(el => {
  el.addEventListener("input", () => rebuildFinalText());
});

/* ========= تشغيل أولي ========= */
renderRows();
