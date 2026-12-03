type FlatValue = { key: string; value: string };
type FieldMatch = {
  fieldIndex: number;
  profileKey: string;
  value: string;
  fieldLabel: string;
  confidence: number;
  status: "ready" | "already-filled" | "ambiguous";
};
const ALIASES: Record<string, string[]> = {
  fullName: ["applicant name","candidate name","full name","name of applicant","name","প্রার্থীর নাম","নাম"],
  fullNameBangla: ["applicant name bangla","name bangla","নাম (বাংলা)","বাংলা নাম"],
  fatherName: ["father name","father's name","পিতার নাম"],
  motherName: ["mother name","mother's name","মাতার নাম"],
  dateOfBirth: ["date of birth","birth date","dob","জন্ম তারিখ"],
  gender: ["gender","sex","লিঙ্গ"],
  nationality: ["nationality","জাতীয়তা"],
  religion: ["religion","ধর্ম"],
  maritalStatus: ["marital status","বৈবাহিক অবস্থা"],
  nid: ["nid","national id","national identification number","জাতীয় পরিচয়পত্র","জাতীয় পরিচয়পত্র"],
  birthRegistration: ["birth registration","brn","জন্ম নিবন্ধন"],
  mobile: ["mobile","mobile number","phone","contact number","মোবাইল","মোবাইল নম্বর"],
  email: ["email","e-mail","ইমেইল"],
  "presentAddress.village": ["present village","present address village","বর্তমান গ্রাম"],
  "presentAddress.house": ["present house","house no","বাড়ি","বাড়ি"],
  "presentAddress.road": ["present road","road no","রাস্তা"],
  "presentAddress.postOffice": ["present post office","post office","ডাকঘর"],
  "presentAddress.postCode": ["present post code","postal code","zip code","পোস্ট কোড"],
  "presentAddress.upazila": ["present upazila","upazila","thana","উপজেলা","থানা"],
  "presentAddress.district": ["present district","district","জেলা"],
  "presentAddress.division": ["present division","division","বিভাগ"],
  "permanentAddress.village": ["permanent village","স্থায়ী গ্রাম","স্থায়ী গ্রাম"],
  "permanentAddress.house": ["permanent house","স্থায়ী বাড়ি","স্থায়ী বাড়ি"],
  "permanentAddress.road": ["permanent road","স্থায়ী রাস্তা","স্থায়ী রাস্তা"],
  "permanentAddress.postOffice": ["permanent post office","স্থায়ী ডাকঘর","স্থায়ী ডাকঘর"],
  "permanentAddress.postCode": ["permanent post code","স্থায়ী পোস্ট কোড","স্থায়ী পোস্ট কোড"],
  "permanentAddress.upazila": ["permanent upazila","স্থায়ী উপজেলা","স্থায়ী উপজেলা"],
  "permanentAddress.district": ["permanent district","স্থায়ী জেলা","স্থায়ী জেলা"],
  "permanentAddress.division": ["permanent division","স্থায়ী বিভাগ","স্থায়ী বিভাগ"],
  exam: ["exam","examination","degree","পরীক্ষার নাম"],
  board: ["board","university","শিক্ষা বোর্ড","বিশ্ববিদ্যালয়"],
  institution: ["institution","school","college","institute","প্রতিষ্ঠানের নাম"],
  group: ["group","subject","বিভাগ","বিষয়","বিষয়"],
  passingYear: ["passing year","year of passing","পরীক্ষার সাল"],
  roll: ["roll","roll number","রোল"],
  registration: ["registration","registration number","রেজিস্ট্রেশন"],
  result: ["result","division","class","ফলাফল"],
  gpa: ["gpa","cgpa","grade point","জিপিএ"],
  organization: ["organization","employer","company","প্রতিষ্ঠান"],
  position: ["position","designation","job title","পদবি"],
  startDate: ["start date","joining date","from date","যোগদানের তারিখ"],
  endDate: ["end date","leaving date","to date","শেষ তারিখ"],
  description: ["responsibilities","job description","duties","দায়িত্ব"]
};
function flatten(value: Record<string, unknown>, prefix = ""): FlatValue[] {
  const result: FlatValue[] = [];
  for (const [key,item] of Object.entries(value)) {
    const path = prefix ? prefix + "." + key : key;
    if (Array.isArray(item)) {
      item.forEach((entry,index) => {
        const arrayPath = path + "." + index;
        if (entry && typeof entry === "object" && !Array.isArray(entry)) result.push(...flatten(entry as Record<string,unknown>,arrayPath));
      });
    } else if (item && typeof item === "object") result.push(...flatten(item as Record<string,unknown>,path));
    else if (["string","number","boolean"].includes(typeof item) && String(item).trim()) result.push({key:path,value:String(item)});
  }
  return result;
}
function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[_\-*]+/g," ").replace(/[^\p{L}\p{N} ]/gu," ").replace(/\s+/g," ").trim();
}
function fieldDescription(el: HTMLElement): string {
  const input = el as HTMLInputElement;
  const bits = [input.name,input.id,input.getAttribute("placeholder"),input.getAttribute("aria-label"),input.getAttribute("autocomplete")];
  if (input.id) {
    const label = document.querySelector("label[for=\"" + CSS.escape(input.id) + "\"]");
    if (label) bits.push(label.textContent ?? "");
  }
  const parent = el.closest("label");
  if (parent) bits.push(parent.textContent ?? "");
  const group = el.closest("fieldset");
  if (group) bits.push(group.querySelector("legend")?.textContent ?? "");
  return normalize(bits.filter(Boolean).join(" "));
}
function scoreField(description: string, aliases: string[]): number {
  let best = 0;
  for (const alias of aliases) {
    const normalized = normalize(alias);
    if (description === normalized) best = Math.max(best,1);
    else if (description.includes(normalized)) best = Math.max(best,0.94);
    else {
      const words = normalized.split(" ").filter(w => w.length > 1);
      const overlap = words.filter(w => description.includes(w)).length / Math.max(words.length,1);
      best = Math.max(best,overlap * 0.68);
    }
  }
  return best;
}
function eligible(el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return false;
  if (el.disabled || el instanceof HTMLInputElement && el.type === "hidden") return false;
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.readOnly) return false;
  if (el instanceof HTMLInputElement && ["password","file","submit","button","reset","image","checkbox","radio"].includes(el.type)) return false;
  const description = fieldDescription(el);
  if (/captcha|one time|otp|verification code|password|credit card|cvv|security code|নিরাপত্তা কোড/.test(description)) return false;
  return true;
}
function fields(): Array<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement> {
  return [...document.querySelectorAll("input,textarea,select")].filter(eligible);
}
function optionCanAccept(el: HTMLSelectElement, value: string): boolean {
  const target = normalize(value);
  return [...el.options].some(option => {
    const label = normalize(option.label);
    const optionValue = normalize(option.value);
    return !!option.value && (label === target || optionValue === target || label.includes(target) || target.includes(label));
  });
}
let cachedMatches: Array<{ element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement; value: string }> = [];
function scan(data: Record<string,unknown>): { matches: FieldMatch[]; unmatched: string[] } {
  cachedMatches = [];
  const values = flatten(data);
  const elements = fields();
  const used = new Set<number>();
  const matches: FieldMatch[] = [];
  const unmatched: string[] = [];
  for (const item of values) {
    const aliases = ALIASES[item.key] ?? [item.key.split(".").pop()!.replace(/([A-Z])/g," $1")];
    const ranked = elements.map((el,index) => ({el,index,score:scoreField(fieldDescription(el),aliases)}))
      .filter(item => !used.has(item.index)).sort((a,b) => b.score-a.score);
    const best = ranked[0];
    if (!best || best.score < 0.82 || ranked[1] && best.score-ranked[1].score < 0.08) {
      unmatched.push(item.key);
      continue;
    }
    if (best.el instanceof HTMLSelectElement && !optionCanAccept(best.el,item.value)) {
      unmatched.push(item.key);
      continue;
    }
    used.add(best.index);
    const label = fieldDescription(best.el) || best.el.tagName.toLowerCase();
    const status = ("value" in best.el && String(best.el.value).trim()) ? "already-filled" : "ready";
    const fieldIndex = matches.length;
    cachedMatches.push({element:best.el,value:item.value});
    matches.push({
      fieldIndex, profileKey:item.key, value:item.value, fieldLabel:label,
      confidence:Math.round(best.score*100), status
    });
  }
  return {matches,unmatched};
}
function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,value: string): boolean {
  if (el instanceof HTMLSelectElement) {
    const target = normalize(value);
    const option = [...el.options].find(o => normalize(o.label) === target || normalize(o.value) === target)
      ?? [...el.options].find(o => !!o.value && (normalize(o.label).includes(target) || target.includes(normalize(o.label))));
    if (!option || !option.value) return false;
    el.value = option.value;
  } else {
    let next = value;
    if (el instanceof HTMLInputElement && el.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) next = value;
    const prototype = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype,"value")?.set?.call(el,next);
  }
  el.dispatchEvent(new Event("input",{bubbles:true}));
  el.dispatchEvent(new Event("change",{bubbles:true}));
  return true;
}
function apply(items: Array<{fieldIndex:number}>): {filled:number;skipped:number} {
  let filled = 0;
  let skipped = 0;
  for (const item of items) {
    const cached = cachedMatches[item.fieldIndex];
    const el = cached?.element;
    if (!el || !el.isConnected || ("value" in el && String(el.value).trim())) { skipped++; continue; }
    if (setValue(el,cached.value)) filled++; else skipped++;
  }
  cachedMatches = [];
  return {filled,skipped};
}
const guard = window as Window & {__gjaListenerInstalled?:boolean};
if (!guard.__gjaListenerInstalled) {
  guard.__gjaListenerInstalled = true;
  chrome.runtime.onMessage.addListener((message,_sender,sendResponse) => {
    try {
      if (message?.type === "GJA_SCAN" && message.data && typeof message.data === "object") {
        sendResponse({ok:true,...scan(message.data as Record<string,unknown>)});
      } else if (message?.type === "GJA_APPLY" && Array.isArray(message.items)) {
        sendResponse({ok:true,...apply(message.items)});
      }
    } catch {
      sendResponse({ok:false,error:"Could not inspect or fill this page."});
    }
    return true;
  });
}
