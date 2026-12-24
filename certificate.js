/*
  certificate.js
  Локальна форма залишається на сайті.
  Дані надсилаються POST-запитом у Google Apps Script
  через прихований iframe, без CORS.
*/

const GOOGLE_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbyWg6tVVX88iPuDtV8EHGcartbD56Ks5kMonEgwTGf9BQRhpbO129BbP_M57e2OQif5uA/exec";

// Бургер-меню
const burgerBtn = document.getElementById("burgerBtn");
const mobileMenu = document.getElementById("mobileMenu");

if (burgerBtn && mobileMenu) {
  const menuLinks = mobileMenu.querySelectorAll("a");

  burgerBtn.addEventListener("click", () => {
    const isOpen = mobileMenu.classList.toggle("is-open");
    burgerBtn.classList.toggle("is-active", isOpen);
    burgerBtn.setAttribute("aria-expanded", String(isOpen));
  });

  menuLinks.forEach((link) => {
    link.addEventListener("click", () => {
      mobileMenu.classList.remove("is-open");
      burgerBtn.classList.remove("is-active");
      burgerBtn.setAttribute("aria-expanded", "false");
    });
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 767) {
      mobileMenu.classList.remove("is-open");
      burgerBtn.classList.remove("is-active");
      burgerBtn.setAttribute("aria-expanded", "false");
    }
  });
}

// Форма
const certificateForm = document.getElementById("certificateForm");
const result = document.getElementById("certificateResult");
const submitButton = document.getElementById("certificateSubmit");
const submitFrame = document.getElementById("certificateSubmitFrame");

let requestInProgress = false;
let responseTimeout = null;

// Конспект: локальний вибір, попередній перегляд та стиснення.
const notesInput = document.getElementById("notesPhotos");
const notesPreview = document.getElementById("notesPreview");
const notesCount = document.getElementById("notesCount");
const notesError = document.getElementById("notesError");
const notesSection = document.getElementById("certificatePhotos");
let notes = [];
const eventSelect = document.getElementById("eventName");
let eventsReady = false;
const pickerButton = document.getElementById("eventPickerButton");
const pickerText = document.getElementById("eventPickerText");
const pickerList = document.getElementById("eventPickerList");
function closePicker() {
  pickerList.hidden = true;
  pickerButton.setAttribute("aria-expanded", "false");
}
function syncPicker() {
  pickerButton.disabled = !eventsReady || requestInProgress;
  pickerText.textContent =
    eventSelect.selectedOptions[0]?.textContent || "Оберіть вебінар або курс";
  pickerList
    .querySelectorAll("button")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.index === String(eventSelect.selectedIndex)),
      ),
    );
  if (pickerButton.disabled) closePicker();
}
function buildPicker() {
  pickerList.replaceChildren();
  Array.from(eventSelect.options)
    .slice(1)
    .forEach((option, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.index = String(i + 1);
      const label = document.createElement("span");
      label.textContent = option.textContent;
      const check = document.createElement("i");
      check.className = "fa-solid fa-check";
      check.setAttribute("aria-hidden", "true");
      button.append(label, check);
      button.addEventListener("click", () => {
        if (requestInProgress) return;
        eventSelect.selectedIndex = i + 1;
        eventSelect.dispatchEvent(new Event("change", { bubbles: true }));
        pickerButton.classList.remove("is-invalid");
        closePicker();
        pickerButton.focus();
      });
      pickerList.append(button);
    });
  syncPicker();
}
pickerButton.addEventListener("click", () => {
  if (!pickerList.hidden) return closePicker();
  pickerList.hidden = false;
  pickerButton.setAttribute("aria-expanded", "true");
});
document.addEventListener("click", (e) => {
  if (!pickerButton.parentElement.contains(e.target)) closePicker();
});
pickerButton.parentElement.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closePicker();
    pickerButton.focus();
  }
});
function requiresNotes() {
  return (
    eventSelect.selectedOptions[0]?.dataset.type?.trim().toLowerCase() ===
    "автовебінар"
  );
}
function syncNotes() {
  syncPicker();
  const needed = requiresNotes();
  notesSection.hidden = !needed;
  document.getElementById("notesConsent").hidden = !needed;
  document.getElementById("notesPrivacy").hidden = !needed;
  notesInput.disabled = !needed || requestInProgress;
  if (!needed) {
    notes.forEach((item) => URL.revokeObjectURL(item.url));
    notes = [];
    notesInput.value = "";
    notesError.textContent = "";
    notesSection.classList.remove("is-invalid");
    renderNotes();
  }
}
eventSelect.addEventListener("change", syncNotes);
const trustedGoogleOrigin = (origin) =>
  /^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+[.-])?script\.googleusercontent\.com)$/.test(
    origin,
  );
function loadEvents() {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  const timer = setTimeout(() => {
    window.removeEventListener("message", receive);
    frame.remove();
    pickerText.textContent = "Не вдалося завантажити заходи";
    showResult("Не вдалося завантажити заходи. Оновіть сторінку.", "error");
  }, 30000);
  function receive(event) {
    if (
      !trustedGoogleOrigin(event.origin) ||
      event.data?.type !== "certificate-events" ||
      !Array.isArray(event.data.payload)
    )
      return;
    clearTimeout(timer);
    window.removeEventListener("message", receive);
    frame.remove();
    eventSelect.replaceChildren(
      new Option("Оберіть вебінар або курс", "", true, true),
    );
    eventSelect.options[0].disabled = true;
    for (const item of event.data.payload) {
      if (
        !item ||
        typeof item.name !== "string" ||
        typeof item.type !== "string"
      )
        continue;
      const eventLabels = {
        "Основи травмофокусованої терапії":
          "Вебінар: «Основи травмофокусованої терапії»",

        "Травмофокусована терапія": "Курс: «Травмофокусована терапія»",
      };

      const name = item.name.trim();
      const label = eventLabels[name] || name;

      const option = new Option(label, item.name);
      option.dataset.type = item.type;
      eventSelect.add(option);
    }
    eventsReady = eventSelect.options.length > 1;
    eventSelect.disabled = !eventsReady;
    submitButton.disabled = !eventsReady;
    buildPicker();
    syncNotes();
    if (!eventsReady) showResult("Наразі немає доступних заходів.", "info");
  }
  window.addEventListener("message", receive);
  frame.src = GOOGLE_APPS_SCRIPT_URL + "?action=events";
  document.body.appendChild(frame);
}

function renderNotes() {
  notesPreview.replaceChildren();
  notesCount.textContent = `${notes.length} / 10 фото`;
  notes.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "certificate-photo-item";
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = `Сторінка конспекту ${index + 1}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Видалити фото ${index + 1}`);
    remove.disabled = requestInProgress;
    remove.onclick = () => {
      if (requestInProgress) return;
      URL.revokeObjectURL(item.url);
      notes.splice(index, 1);
      renderNotes();
    };
    const caption = document.createElement("small");
    caption.textContent = `Фото ${index + 1}`;
    card.append(img, remove, caption);
    notesPreview.append(card);
  });
}
notesInput.addEventListener("change", () => {
  const errors = [];
  for (const file of notesInput.files) {
    if (notes.length >= 10) {
      errors.push("Максимум 10 фотографій.");
      break;
    }
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 15 * 1024 * 1024 ||
      !file.size
    ) {
      errors.push(`Файл ${file.name} не підтримується або перевищує 15 МБ.`);
      continue;
    }
    if (
      notes.some(
        (x) =>
          x.file.name === file.name &&
          x.file.size === file.size &&
          x.file.lastModified === file.lastModified,
      )
    )
      continue;
    notes.push({ file, url: URL.createObjectURL(file) });
  }
  notesInput.value = "";
  notesError.textContent = errors.join(" ");
  notesSection.classList.remove("is-invalid");
  renderNotes();
});
async function encodeNote(item, index) {
  const img = new Image();
  img.src = item.url;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    2200 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let data = canvas.toDataURL("image/jpeg", 0.86);
  for (const quality of [0.76, 0.66, 0.56]) {
    if (data.length <= 1400000) break;
    data = canvas.toDataURL("image/jpeg", quality);
  }
  if (data.length > 1400000 || !data.startsWith("data:image/jpeg;base64,"))
    throw new Error("Не вдалося стиснути фото. Оберіть менше зображення.");
  return {
    name: `photo_${index + 1}.jpg`,
    mimeType: "image/jpeg",
    base64: data.split(",")[1],
  };
}

function showResult(message, type = "info") {
  if (!result) return;
  result.className = `certificate-result is-visible is-${type}`;
  result.innerHTML = message;
}

function setLoading(isLoading) {
  requestInProgress = isLoading;
  eventSelect.disabled = isLoading || !eventsReady;
  syncPicker();
  notesInput.disabled = isLoading || !requiresNotes();
  renderNotes();

  if (!submitButton) return;

  submitButton.disabled = isLoading || !eventsReady;

  const label = submitButton.querySelector("span");

  if (label) {
    label.textContent = isLoading
      ? "Надсилаємо заявку..."
      : "Згенерувати заявку";
  }
}

function clearValidation() {
  certificateForm
    ?.querySelectorAll(".is-invalid")
    .forEach((element) => element.classList.remove("is-invalid"));
}

function validateCertificateForm() {
  if (!certificateForm || !eventsReady || requestInProgress) return false;

  clearValidation();

  const fullName = certificateForm.elements.fullName;
  const birthDate = certificateForm.elements.birthDate;

  const fullNameEn = certificateForm.elements.fullNameEn;
  const email = certificateForm.elements.email;
  const eventName = certificateForm.elements.eventName;
  const consent = document.getElementById("consent");

  const invalidFields = [];

  if (!fullName.value.trim() || fullName.value.trim().split(/\s+/).length < 2) {
    invalidFields.push(fullName);
  }

  if (!birthDate.value) {
    invalidFields.push(birthDate);
  }

  if (!fullNameEn.value.trim()) {
    invalidFields.push(fullNameEn);
  }

  if (!email.value.trim()) {
    invalidFields.push(email);
  }

  if (!eventName.value.trim()) {
    invalidFields.push(pickerButton);
  }

  invalidFields.forEach((field) => field.classList.add("is-invalid"));

  if (invalidFields.length) {
    invalidFields[0].focus();
    showResult("Будь ласка, заповніть усі обов’язкові поля.", "error");
    return false;
  }

  if (requiresNotes() && !notes.length) {
    notesSection.classList.add("is-invalid");
    notesError.textContent = "Додайте хоча б одну фотографію конспекту.";
    notesInput.focus();
    return false;
  }

  if (!consent?.checked) {
    consent?.focus();
    showResult(
      "Підтвердьте згоду на обробку даних для оформлення сертифікату.",
      "error",
    );
    return false;
  }

  return true;
}

async function sendCertificateRequest() {
  if (!certificateForm || !submitFrame || requestInProgress) return;

  const postForm = document.createElement("form");

  postForm.method = "POST";
  postForm.action = GOOGLE_APPS_SCRIPT_URL;
  postForm.target = "certificateSubmitFrame";
  postForm.style.display = "none";

  const fields = {
    fullName: certificateForm.elements.fullName.value.trim(),
    fullNameEn: certificateForm.elements.fullNameEn.value.trim(),
    birthDate: certificateForm.elements.birthDate.value,
    email: certificateForm.elements.email.value.trim(),
    eventName: certificateForm.elements.eventName.value.trim(),
  };

  const needsPhotos = requiresNotes();
  setLoading(true);
  if (needsPhotos) showResult("Готуємо фотографії конспекту…", "info");
  try {
    const photos = [];
    for (let i = 0; needsPhotos && i < notes.length; i++)
      photos.push(await encodeNote(notes[i], i));
    if (needsPhotos) fields.notesPhotos = JSON.stringify(photos);
    if (fields.notesPhotos && fields.notesPhotos.length > 12000000)
      throw new Error(
        "Загальний розмір фото завеликий. Оберіть менші фотографії.",
      );
  } catch (error) {
    setLoading(false);
    showResult(
      escapeHtml(error.message || "Не вдалося обробити фото."),
      "error",
    );
    return;
  }

  Object.entries(fields).forEach(([name, value]) => {
    const input = document.createElement("input");

    input.type = "hidden";
    input.name = name;
    input.value = value;

    postForm.appendChild(input);
  });

  document.body.appendChild(postForm);

  setLoading(true);
  showResult("Заявка надсилається. Зачекайте кілька секунд…", "info");

  if (responseTimeout) {
    clearTimeout(responseTimeout);
  }

  responseTimeout = setTimeout(() => {
    setLoading(false);
    showResult(
      "Сервіс не підтвердив отримання заявки. Перед повторним надсиланням уточніть її статус у адміністратора.",
      "error",
    );
  }, 120000);

  postForm.submit();
  postForm.remove();
}

certificateForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!validateCertificateForm()) return;

  sendCertificateRequest();
});

// Відповідь з Apps Script
window.addEventListener("message", (event) => {
  if (
    !requestInProgress ||
    !/^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+[.-])?script\.googleusercontent\.com)$/.test(
      event.origin,
    )
  )
    return;
  const data = event.data;

  if (
    !data ||
    typeof data !== "object" ||
    data.type !== "certificate-response"
  ) {
    return;
  }

  if (responseTimeout) {
    clearTimeout(responseTimeout);
    responseTimeout = null;
  }

  setLoading(false);

  const response = data.payload || {};

  if (response.success) {
    const number = response.certificateNumber
      ? `<br><strong>Номер сертифікату: ${escapeHtml(response.certificateNumber)}</strong>`
      : "";

    showResult(`Заявку успішно створено.${number}`, "success");
    certificateForm.reset();
    syncNotes();
    notes.forEach((item) => URL.revokeObjectURL(item.url));
    notes = [];
    notesError.textContent = "";
    renderNotes();
    return;
  }

  showResult(
    escapeHtml(
      response.message || "Не вдалося створити заявку. Спробуйте ще раз.",
    ),
    "error",
  );
});

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = String(value || "");
  return div.innerHTML;
}

certificateForm?.addEventListener("input", (event) => {
  if (event.target.classList.contains("is-invalid")) {
    event.target.classList.remove("is-invalid");
  }
});

loadEvents();
