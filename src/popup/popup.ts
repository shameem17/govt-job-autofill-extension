import { decryptVault, encryptVault } from "../core/crypto";
import { readVault, writeVault, clearVault } from "../core/storage";
import type { Profile, Vault, VaultData } from "../core/types";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const setup = $("setup"), unlock = $("unlock"), workspace = $("workspace");
const status = $("status");
let vault: Vault | null = null;
let vaultData: VaultData | null = null;
let masterPassword = "";

function message(text: string, error = false) { status.textContent = text; status.style.color = error ? "#b42318" : "#334155"; }
function show(section: HTMLElement) { [setup, unlock, workspace].forEach(s => s.classList.add("hidden")); section.classList.remove("hidden"); }
function validateData(data: unknown): data is VaultData {
  if (!data || typeof data !== "object") return false;
  const v = data as VaultData;
  return v.schemaVersion === 1 && Array.isArray(v.profiles) && v.profiles.every(p =>
    p && typeof p.id === "string" && /^\d{1,12}$/.test(p.id) && p.data && typeof p.data === "object" && !Array.isArray(p.data));
}
async function persist() {
  if (!vaultData || !masterPassword) throw new Error("Vault is locked.");
  vault = await encryptVault(vaultData, masterPassword);
  await writeVault(vault);
}
function renderProfiles(selected?: string) {
  const select = $("profileId") as HTMLSelectElement;
  select.replaceChildren();
  for (const profile of vaultData!.profiles) {
    const option = document.createElement("option");
    option.value = profile.id; option.textContent = `Profile ${profile.id}`;
    select.append(option);
  }
  if (selected) select.value = selected;
  loadSelected();
}
function loadSelected() {
  const id = ($("profileId") as HTMLSelectElement).value;
  const profile = vaultData?.profiles.find(p => p.id === id);
  $("profileJson").textContent = profile ? JSON.stringify(profile.data, null, 2) : "{}";
}
async function refresh() {
  vault = await readVault();
  show(vault ? unlock : setup);
}
$("createVault").addEventListener("click", async () => {
  try {
    const password = ($("newPassword") as HTMLInputElement).value;
    const confirm = ($("confirmPassword") as HTMLInputElement).value;
    if (password.length < 12) throw new Error("Use a master password with at least 12 characters.");
    if (password !== confirm) throw new Error("Passwords do not match.");
    masterPassword = password;
    vaultData = { schemaVersion: 1, profiles: [{ id: "1001", data: { fullName: "", fatherName: "", motherName: "", dateOfBirth: "", mobile: "", email: "" } }] };
    await persist();
    show(workspace); renderProfiles("1001"); message("Encrypted vault created.");
  } catch (e) { message(e instanceof Error ? e.message : "Could not create vault.", true); }
});
$("unlockVault").addEventListener("click", async () => {
  try {
    if (!vault) throw new Error("No vault found.");
    masterPassword = ($("masterPassword") as HTMLInputElement).value;
    vaultData = await decryptVault(vault, masterPassword);
    show(workspace); renderProfiles(); message("Vault unlocked.");
  } catch { masterPassword = ""; vaultData = null; message("Incorrect password or damaged vault.", true); }
});
$("profileId").addEventListener("change", loadSelected);
$("saveProfile").addEventListener("click", async () => {
  try {
    const id = ($("profileId") as HTMLSelectElement).value;
    const data = JSON.parse(($("profileJson") as HTMLTextAreaElement).value);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Profile data must be a JSON object.");
    const profile = vaultData!.profiles.find(p => p.id === id);
    if (!profile) throw new Error("Select a profile first.");
    profile.data = data;
    await persist(); message("Profile saved and encrypted.");
  } catch (e) { message(e instanceof Error ? e.message : "Invalid profile.", true); }
});
$("addProfile").addEventListener("click", async () => {
  try {
    const id = prompt("Enter a unique numeric Profile ID:");
    if (!id) return;
    if (!/^\d{1,12}$/.test(id)) throw new Error("Profile ID must contain 1–12 digits.");
    if (vaultData!.profiles.some(p => p.id === id)) throw new Error("This Profile ID already exists.");
    vaultData!.profiles.push({ id, data: {} });
    await persist(); renderProfiles(id); message(`Profile ${id} created.`);
  } catch (e) { message(e instanceof Error ? e.message : "Could not add profile.", true); }
});
$("autofill").addEventListener("click", async () => {
  try {
    const id = ($("profileId") as HTMLSelectElement).value;
    const profile = vaultData!.profiles.find(p => p.id === id);
    if (!profile) throw new Error("Select a profile first.");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) throw new Error("Open a normal HTTP or HTTPS application page first.");
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const response = await chrome.tabs.sendMessage(tab.id, { type: "GJA_AUTOFILL", data: profile.data });
    if (!response?.ok) throw new Error(response?.error ?? "Autofill failed.");
    const review = Array.isArray(response.review) && response.review.length ? ` Review manually: ${response.review.join(", ")}.` : "";
    message(`Filled ${response.filled} field(s); ${response.skipped} skipped.${review}`);
  } catch (e) { message(e instanceof Error ? e.message : "Autofill failed.", true); }
});
$("exportVault").addEventListener("click", async () => {
  try {
    if (!vault) throw new Error("No encrypted vault available.");
    const blob = new Blob([JSON.stringify({ format: "govt-job-autofill-backup", ...vault }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "govt-job-autofill-backup.json"; a.click();
    URL.revokeObjectURL(url); message("Encrypted backup exported. Store it safely.");
  } catch (e) { message(e instanceof Error ? e.message : "Export failed.", true); }
});
$("importVault").addEventListener("click", () => ($("backupFile") as HTMLInputElement).click());
$("backupFile").addEventListener("change", async (event) => {
  try {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) throw new Error("Backup file is too large (10 MB limit).");
    const parsed = JSON.parse(await file.text());
    const imported = parsed as Vault;
    const importedData = await decryptVault(imported, masterPassword);
    if (!validateData(importedData)) throw new Error("Backup contents are invalid.");
    if (!confirm("Replace the current vault with the imported backup?")) return;
    vaultData = importedData; vault = imported; await writeVault(imported);
    renderProfiles(); message("Backup imported successfully.");
  } catch (e) { message(e instanceof Error ? e.message : "Import failed.", true); }
  finally { ($("backupFile") as HTMLInputElement).value = ""; }
});
$("lock").addEventListener("click", () => {
  masterPassword = ""; vaultData = null;
  ($("masterPassword") as HTMLInputElement).value = "";
  ($("newPassword") as HTMLInputElement).value = "";
  ($("confirmPassword") as HTMLInputElement).value = "";
  show(unlock); message("Vault locked.");
});
void refresh().catch(() => message("Could not initialize local storage.", true));