type FlatValue = { key: string; value: string };
const ALIASES: Record<string, string[]> = {
  fullName: ["applicant name", "candidate name", "full name", "name of applicant", "name"],
  fullNameBangla: ["applicant name bangla", "name bangla", "নাম"],
  fatherName: ["father name", "father's name", "পিতার নাম"],
  motherName: ["mother name", "mother's name", "মাতার নাম"],
  dateOfBirth: ["date of birth", "birth date", "dob", "জন্ম তারিখ"],
  gender: ["gender", "sex"],
  nationality: ["nationality"],
  religion: ["religion"],
  maritalStatus: ["marital status"],
  nid: ["nid", "national id", "national identification number"],
  birthRegistration: ["birth registration", "brn"],
  mobile: ["mobile", "mobile number", "phone", "contact number"],
  email: ["email", "e-mail"],
  "presentAddress.village": ["present village", "present address village", "village"],
  "presentAddress.postOffice": ["present post office", "post office"],
  "presentAddress.postCode": ["present post code", "postal code", "zip code"],
  "presentAddress.upazila": ["present upazila", "upazila", "thana"],
  "presentAddress.district": ["present district", "district"],
  "presentAddress.division": ["present division", "division"],
  "permanentAddress.village": ["permanent village"],
  "permanentAddress.postOffice": ["permanent post office"],
  "permanentAddress.postCode": ["permanent post code"],
  "permanentAddress.upazila": ["permanent upazila"],
  "permanentAddress.district": ["permanent district"],
  "permanentAddress.division": ["permanent division"]
};

function flatten(value: Record<string, unknown>, prefix = ""): FlatValue[] {
  const result: FlatValue[] = [];
  for (const [key, item] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === "object" && !Array.isArray(item)) result.push(...flatten(item as Record<string, unknown>, path));
    else if (["string", "number", "boolean"].includes(typeof item) && String(item).trim()) result.push({ key: path, value: String(item) });
  }
  return result;
}
function normalize(value: string): string {
  return value.toLowerCase().replace(/[_\-*]+/g, " ").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
}
function fieldDescription(el: HTMLElement): string {
  const input = el as HTMLInputElement;
  const bits = [input.name, input.id, input.getAttribute("placeholder"), input.getAttribute("aria-label"), input.getAttribute("autocomplete")];
  if (input.id) {
    const label = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
    if (label) bits.push(label.textContent ?? "");
  }
  const parentLabel = el.closest("label");
  if (parentLabel) bits.push(parentLabel.textContent ?? "");
  return normalize(bits.filter(Boolean).join(" "));
}
function scoreField(description: string, aliases: string[]): number {
  let best = 0;
  for (const alias of aliases) {
    const normalized = normalize(alias);
    if (description === normalized) best = Math.max(best, 1);
    else if (description.includes(normalized)) best = Math.max(best, 0.92);
    else {
      const words = normalized.split(" ");
      const overlap = words.filter(w => w.length > 2 && description.includes(w)).length / words.length;
      best = Math.max(best, overlap * 0.72);
    }
  }
  return best;
}
function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}
function eligible(el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return false;
  if (el.disabled) return false;

if (
  (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) &&
  el.readOnly
) {
  return false;
}

if (el instanceof HTMLInputElement && el.type === "hidden") {
  return false;
}
  if (el instanceof HTMLInputElement && ["password", "file", "submit", "button", "reset", "image", "checkbox", "radio"].includes(el.type)) return false;
  const description = fieldDescription(el);
  if (/captcha|one time|otp|verification code|password|credit card|cvv|security code/.test(description)) return false;
  return true;
}
function applyValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): boolean {
  if (el instanceof HTMLSelectElement) {
    const options = [...el.options];
    const target = normalize(value);
    const match = options.find(o => normalize(o.label) === target || normalize(o.value) === target)
      ?? options.find(o => normalize(o.label).includes(target) || target.includes(normalize(o.label)));
    if (!match || !match.value) return false;
    el.value = match.value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  if (el instanceof HTMLInputElement && el.type === "date") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) value = date.toISOString().slice(0, 10);
  }
  setNativeValue(el, value);
  return true;
}
function runAutofill(data: Record<string, unknown>): { filled: number; skipped: number; review: string[] } {
  const values = flatten(data);
  const used = new Set<Element>();
  let filled = 0;
  let skipped = 0;
  const review: string[] = [];
  for (const item of values) {
    const aliases = ALIASES[item.key] ?? [item.key.split(".").pop()!.replace(/([A-Z])/g, " $1")];
    const candidates = [...document.querySelectorAll("input, textarea, select")].filter(eligible).filter(el => !used.has(el));
    const ranked = candidates.map(el => ({ el, score: scoreField(fieldDescription(el), aliases) })).sort((a, b) => b.score - a.score);
    const best = ranked[0];
    if (best && best.score >= 0.88 && (!ranked[1] || best.score - ranked[1].score >= 0.08)) {
      if (applyValue(best.el, item.value)) { used.add(best.el); filled++; }
      else { skipped++; review.push(item.key); }
    } else {
      skipped++;
      if (best && best.score >= 0.55) review.push(item.key);
    }
  }
  return { filled, skipped, review };
}

const guard = window as Window & { __gjaListenerInstalled?: boolean };
if (!guard.__gjaListenerInstalled) {
  guard.__gjaListenerInstalled = true;
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "GJA_AUTOFILL" && message.data && typeof message.data === "object") {
      try { sendResponse({ ok: true, ...runAutofill(message.data as Record<string, unknown>) }); }
      catch { sendResponse({ ok: false, error: "Could not inspect this page." }); }
    }
    return true;
  });
}
