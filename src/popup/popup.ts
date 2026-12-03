import { decryptVault, encryptVault } from "../core/crypto";
import { readVault, writeVault } from "../core/storage";
import type { Profile, Vault, VaultData } from "../core/types";

type Education = { exam:string; board:string; institution:string; group:string; passingYear:string; roll:string; registration:string; result:string; gpa:string };
type Employment = { organization:string; position:string; startDate:string; endDate:string; description:string };
type PreviewMatch = { fieldIndex:number; profileKey:string; value:string; fieldLabel:string; confidence:number; status:"ready"|"already-filled"|"ambiguous" };
const $ = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const setup=$("setup"), unlock=$("unlock"), workspace=$("workspace"), status=$("status");
const editor=$("editor"), preview=$("preview");
let vault:Vault|null=null, vaultData:VaultData|null=null, masterPassword="";
let currentMatches:PreviewMatch[]=[];
let currentUnmatched:string[]=[];
let selectedProfileId="";
function message(text:string,error=false){status.textContent=text;status.style.color=error?"#b42318":"#334155";}
function show(section:HTMLElement){[setup,unlock,workspace].forEach(s=>s.classList.add("hidden"));section.classList.remove("hidden");}
show(setup);
message("Loading your local vault...");
function validateData(data:unknown):data is VaultData {
  if(!data||typeof data!=="object")return false;
  const v=data as VaultData;
  return v.schemaVersion===1&&Array.isArray(v.profiles)&&v.profiles.length<=100&&v.profiles.every(p=>
    p&&typeof p.id==="string"&&/^\d{1,12}$/.test(p.id)&&p.data&&typeof p.data==="object"&&!Array.isArray(p.data));
}
async function persist(){if(!vaultData||!masterPassword)throw new Error("Vault is locked.");vault=await encryptVault(vaultData,masterPassword);await writeVault(vault);}
function defaultProfile(id:string):Record<string,unknown>{return {fullName:"",fullNameBangla:"",fatherName:"",motherName:"",dateOfBirth:"",gender:"",nationality:"Bangladeshi",religion:"",maritalStatus:"",nid:"",birthRegistration:"",mobile:"",email:"",presentAddress:{village:"",house:"",road:"",postOffice:"",postCode:"",upazila:"",district:"",division:""},permanentAddress:{village:"",house:"",road:"",postOffice:"",postCode:"",upazila:"",district:"",division:""},education:[],employment:[]};}
function object(value:unknown):Record<string,unknown>{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};}
function string(value:unknown):string{return value==null?"":String(value);}
function setInput(id:string,value:unknown){($(id) as HTMLInputElement).value=string(value);}
function getInput(id:string):string{return ($(id) as HTMLInputElement).value.trim();}
function renderProfiles(selected?:string){
  const select=$("profileId") as HTMLSelectElement;select.replaceChildren();
  for(const p of vaultData!.profiles){const o=document.createElement("option");o.value=p.id;o.textContent="Profile "+p.id;select.append(o);}
  if(selected)select.value=selected;
  selectedProfileId=select.value;loadSelected();
}
function renderRepeatable<T extends object>(containerId:string,items:T[],fields:Array<{key:keyof T;label:string}>){
  const container=$(containerId);container.replaceChildren();
  items.forEach((item,index)=>{
    const card=document.createElement("div");card.className="item";
    const head=document.createElement("div");head.className="item-head";
    const title=document.createElement("strong");title.textContent="Entry "+(index+1);
    const remove=document.createElement("button");remove.className="danger";remove.type="button";remove.textContent="Remove";
    remove.addEventListener("click",()=>{items.splice(index,1);renderRepeatable(containerId,items,fields);});
    head.append(title,remove);card.append(head);
    const grid=document.createElement("div");grid.className="grid";
    for(const field of fields){
      const wrap=document.createElement("div"),label=document.createElement("label"),input=document.createElement("input");
      label.textContent=field.label;input.value=string(item[field.key]);input.addEventListener("input",()=>{item[field.key]=input.value as T[keyof T];});
      wrap.append(label,input);grid.append(wrap);
    }
    card.append(grid);container.append(card);
  });
}
function loadSelected(){
  const id=($("profileId") as HTMLSelectElement).value;const profile=vaultData?.profiles.find(p=>p.id===id);
  if(!profile)return;selectedProfileId=id;
  const data=profile.data,present=object(data.presentAddress),permanent=object(data.permanentAddress);
  for(const key of ["fullName","fullNameBangla","fatherName","motherName","dateOfBirth","gender","nationality","religion","maritalStatus","nid","birthRegistration","mobile","email"])setInput("f_"+key,data[key]);
  setInput("f_id",id);
  for(const key of ["village","house","road","postOffice","postCode","upazila","district","division"]){setInput("p_"+key,present[key]);setInput("a_"+key,permanent[key]);}
  const education=(Array.isArray(data.education)?data.education:[]) as Education[];
  const employment=(Array.isArray(data.employment)?data.employment:[]) as Employment[];
  renderRepeatable("educationList",education,[{key:"exam",label:"Exam / degree"},{key:"board",label:"Board / university"},{key:"institution",label:"Institution"},{key:"group",label:"Group / subject"},{key:"passingYear",label:"Passing year"},{key:"roll",label:"Roll"},{key:"registration",label:"Registration"},{key:"result",label:"Result"},{key:"gpa",label:"GPA / CGPA"}]);
  renderRepeatable("employmentList",employment,[{key:"organization",label:"Organization"},{key:"position",label:"Position"},{key:"startDate",label:"Start date"},{key:"endDate",label:"End date"},{key:"description",label:"Responsibilities"}]);
  ($("sameAddress") as HTMLInputElement).checked=JSON.stringify(present)===JSON.stringify(permanent);
}
function collectProfile():Record<string,unknown>{
  const id=getInput("f_id");if(!/^\d{1,12}$/.test(id))throw new Error("Profile ID must contain 1–12 digits.");
  const profile=vaultData!.profiles.find(p=>p.id===selectedProfileId);if(!profile)throw new Error("Select a profile.");
  if(id!==selectedProfileId&&vaultData!.profiles.some(p=>p.id===id))throw new Error("This profile ID is already in use.");
  const data=object(profile.data);
  for(const key of ["fullName","fullNameBangla","fatherName","motherName","dateOfBirth","gender","nationality","religion","maritalStatus","nid","birthRegistration","mobile","email"])data[key]=getInput("f_"+key);
  const present:Record<string,string>={},permanent:Record<string,string>={};
  for(const key of ["village","house","road","postOffice","postCode","upazila","district","division"]){present[key]=getInput("p_"+key);permanent[key]=getInput("a_"+key);}
  data.presentAddress=present;data.permanentAddress=($("sameAddress") as HTMLInputElement).checked?{...present}:permanent;
  data.education=readRepeatable("educationList",["exam","board","institution","group","passingYear","roll","registration","result","gpa"]);
  data.employment=readRepeatable("employmentList",["organization","position","startDate","endDate","description"]);
  if(id!==selectedProfileId){profile.id=id;selectedProfileId=id;}
  profile.data=data;return data;
}
function readRepeatable(containerId:string,keys:string[]):Array<Record<string,string>>{
  return [...$(containerId).querySelectorAll(".item")].map(card=>{
    const inputs=[...card.querySelectorAll("input")];const result:Record<string,string>={};
    keys.forEach((key,index)=>result[key]=inputs[index]?.value.trim()??"");return result;
  });
}
async function refresh(){vault=await readVault();show(vault?unlock:setup);}
$("createVault").addEventListener("click",async()=>{
  try{const password=($("newPassword") as HTMLInputElement).value,confirm=($("confirmPassword") as HTMLInputElement).value;
    if(password.length<12)throw new Error("Use a master password with at least 12 characters.");
    if(password!==confirm)throw new Error("Passwords do not match.");
    masterPassword=password;vaultData={schemaVersion:1,profiles:[{id:"1001",data:defaultProfile("1001")}]};await persist();show(workspace);renderProfiles("1001");message("Encrypted vault created.");
  }catch(e){message(e instanceof Error?e.message:"Could not create vault.",true);}
});
$("unlockVault").addEventListener("click",async()=>{
  try{if(!vault)throw new Error("No vault found.");masterPassword=($("masterPassword") as HTMLInputElement).value;
    vaultData=await decryptVault(vault,masterPassword);if(!validateData(vaultData))throw new Error("Invalid vault contents.");
    show(workspace);renderProfiles();message("Vault unlocked.");
  }catch{masterPassword="";vaultData=null;message("Incorrect password or damaged vault.",true);}
});
$("profileId").addEventListener("change",()=>{editor.classList.remove("hidden");preview.classList.add("hidden");loadSelected();});
$("addProfile").addEventListener("click",async()=>{
  try{const id=prompt("Enter a unique numeric Profile ID:");if(!id)return;if(!/^\d{1,12}$/.test(id))throw new Error("Use 1–12 digits.");
    if(vaultData!.profiles.some(p=>p.id===id))throw new Error("This profile ID already exists.");
    if(vaultData!.profiles.length>=100)throw new Error("Maximum 100 profiles reached.");
    vaultData!.profiles.push({id,data:defaultProfile(id)});await persist();renderProfiles(id);message("Profile created.");
  }catch(e){message(e instanceof Error?e.message:"Could not add profile.",true);}
});
$("saveProfile").addEventListener("click",async()=>{try{collectProfile();await persist();renderProfiles(selectedProfileId);message("Profile saved and encrypted.");}catch(e){message(e instanceof Error?e.message:"Could not save profile.",true);}});
$("addEducation").addEventListener("click",()=>{const p=vaultData!.profiles.find(x=>x.id===selectedProfileId)!;const items=(Array.isArray(p.data.education)?p.data.education:[]) as Education[];items.push({exam:"",board:"",institution:"",group:"",passingYear:"",roll:"",registration:"",result:"",gpa:""});renderRepeatable("educationList",items,[{key:"exam",label:"Exam / degree"},{key:"board",label:"Board / university"},{key:"institution",label:"Institution"},{key:"group",label:"Group / subject"},{key:"passingYear",label:"Passing year"},{key:"roll",label:"Roll"},{key:"registration",label:"Registration"},{key:"result",label:"Result"},{key:"gpa",label:"GPA / CGPA"}]);});
$("addEmployment").addEventListener("click",()=>{const p=vaultData!.profiles.find(x=>x.id===selectedProfileId)!;const items=(Array.isArray(p.data.employment)?p.data.employment:[]) as Employment[];items.push({organization:"",position:"",startDate:"",endDate:"",description:""});renderRepeatable("employmentList",items,[{key:"organization",label:"Organization"},{key:"position",label:"Position"},{key:"startDate",label:"Start date"},{key:"endDate",label:"End date"},{key:"description",label:"Responsibilities"}]);});
$("sameAddress").addEventListener("change",()=>{if(($("sameAddress") as HTMLInputElement).checked)for(const key of ["village","house","road","postOffice","postCode","upazila","district","division"])setInput("a_"+key,getInput("p_"+key));});
async function ensureContentScript(tabId:number){await chrome.scripting.executeScript({target:{tabId},files:["content.js"]});}
$("scanPage").addEventListener("click",async()=>{
  try{collectProfile();await persist();const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!tab.url||!/^https?:/.test(tab.url))throw new Error("Open an HTTP or HTTPS application page first.");
    await ensureContentScript(tab.id);
    const profile=vaultData!.profiles.find(p=>p.id===selectedProfileId)!;
    const response=await chrome.tabs.sendMessage(tab.id,{type:"GJA_SCAN",data:profile.data});
    if(!response?.ok)throw new Error(response?.error??"Could not scan this page.");
    currentMatches=response.matches as PreviewMatch[];currentUnmatched=response.unmatched as string[];
    renderPreview();editor.classList.add("hidden");preview.classList.remove("hidden");message("Review the detected fields before filling.");
  }catch(e){message(e instanceof Error?e.message:"Preview failed.",true);}
});
function renderPreview(){
  const list=$("previewList");list.replaceChildren();
  const ready=currentMatches.filter(m=>m.status==="ready").length,existing=currentMatches.length-ready;
  $("previewSummary").textContent=ready+" empty field(s) can be filled. "+existing+" already contain values and will be skipped. "+currentUnmatched.length+" profile field(s) were not confidently matched.";
  currentMatches.forEach((match,index)=>{
    const row=document.createElement("label");row.className="preview-item";
    const check=document.createElement("input");check.type="checkbox";check.dataset.index=String(index);check.checked=match.status==="ready";check.disabled=match.status!=="ready";check.style.width="auto";
    const text=document.createElement("span");const strong=document.createElement("strong");strong.textContent=match.profileKey;
    const detail=document.createElement("small");detail.textContent=match.fieldLabel+" · "+match.confidence+"% match · "+(match.status==="ready"?"Empty field": "Already filled — skipped");
    const value=document.createElement("small");value.textContent="Value: "+match.value;
    text.append(strong,detail,value);row.append(check,text);list.append(row);
  });
  if(currentUnmatched.length){const note=document.createElement("p");note.className="small muted";note.textContent="Not matched: "+currentUnmatched.join(", ");list.append(note);}
}
$("selectAll").addEventListener("click",()=>{for(const input of $("previewList").querySelectorAll<HTMLInputElement>('input[type="checkbox"]:not(:disabled)'))input.checked=true;});
$("backToEditor").addEventListener("click",()=>{preview.classList.add("hidden");editor.classList.remove("hidden");});
$("applySelected").addEventListener("click",async()=>{
  try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id)throw new Error("Active page not found.");
    const indexes=[...$("previewList").querySelectorAll<HTMLInputElement>('input[type="checkbox"]:checked')].map(x=>Number(x.dataset.index));
    const items=indexes.map(i=>({fieldIndex:currentMatches[i].fieldIndex,value:currentMatches[i].value}));
    const response=await chrome.tabs.sendMessage(tab.id,{type:"GJA_APPLY",items});
    if(!response?.ok)throw new Error(response?.error??"Could not fill selected fields.");
    message("Filled "+response.filled+" field(s); "+response.skipped+" skipped. Review the application page.");
    editor.classList.remove("hidden");preview.classList.add("hidden");
  }catch(e){message(e instanceof Error?e.message:"Autofill failed.",true);}
});
$("exportVault").addEventListener("click",()=>{
  try{if(!vault)throw new Error("No encrypted vault available.");const blob=new Blob([JSON.stringify({format:"govt-job-autofill-backup",...vault},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="govt-job-autofill-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message("Encrypted backup exported.");
  }catch(e){message(e instanceof Error?e.message:"Export failed.",true);}
});
$("importVault").addEventListener("click",()=>$("backupFile").click());
$("backupFile").addEventListener("change",async event=>{
  try{const file=(event.target as HTMLInputElement).files?.[0];if(!file)return;if(file.size>10*1024*1024)throw new Error("Backup exceeds 10 MB.");
    const parsed=JSON.parse(await file.text()) as Vault&{format?:string};if(parsed.format!=="govt-job-autofill-backup")throw new Error("Unrecognized backup format.");
    const imported=await decryptVault(parsed,masterPassword);if(!validateData(imported))throw new Error("Backup contents are invalid.");
    if(!confirm("Replace the current vault with this backup?"))return;vaultData=imported;vault=parsed;await writeVault(parsed);renderProfiles();message("Backup imported.");
  }catch(e){message(e instanceof Error?e.message:"Import failed.",true);}finally{($("backupFile") as HTMLInputElement).value="";}
});
$("lock").addEventListener("click",()=>{masterPassword="";vaultData=null;currentMatches=[];for(const id of ["masterPassword","newPassword","confirmPassword"])($(id) as HTMLInputElement).value="";show(unlock);message("Vault locked.");});
void refresh().catch((error:unknown)=>{show(setup);message(error instanceof Error?`Local storage error: ${error.message}`:"Could not initialize local storage. Check extension permissions and reload.",true);});
