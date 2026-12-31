import { kinds, outcomes } from "./labels.mts";

/** Only page images and source identity cross this boundary. No parser suggestions. */
export function blindWorksheet(
  meeting: string,
  agendaSha256: string,
  minutesSha256: string,
  agenda: string[],
  minutes: string[],
  reflowedMinutes = false,
) {
  const pages = (images: string[], name: string) => {
    if (!images.length) throw Error("No pages");
    if (images.length > 150) throw Error("Too many pages");
    return images
      .map((image, index) => {
        if (!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(image)) throw Error("Invalid image");
        return `<img hidden alt="${name} p. ${index + 1}" data-image="${image}">`;
      })
      .join("");
  };
  const options = (values: Record<string, string>) =>
    Object.entries(values)
      .map(([key, label]) => `<option value="${key}">${label}</option>`)
      .join("");
  if (!/^granicus:view=1:clip=[1-9]\d*$/.test(meeting)) throw Error("Invalid meeting");
  if (![agendaSha256, minutesSha256].every((hash) => /^[a-f0-9]{64}$/.test(hash)))
    throw Error("Invalid source hash");
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blind review · ${meeting}</title>
<style>
*{box-sizing:border-box;min-width:0}
body{margin:0;display:grid;grid-template-columns:56% 44%;font:16px/1.5 system-ui;color:#143731;height:100vh;height:100dvh}
main{background:#e3edea;display:flex;flex-direction:column;min-height:0}
main header{padding:.65rem;background:#153c37;color:white}
h1,h2,p{margin:.4rem 0}h1{font-size:1rem}h2{font: bold 1.65rem Georgia,serif}
header div,.tools{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
#scans,form{overflow:auto;overscroll-behavior:contain;padding:1rem}
#scans{flex:1}img:not([hidden]){width:100%;display:block}
form{padding:0 clamp(.8rem,3vw,2rem) 2rem}
form header{background:white;border-bottom:1px solid #bacdc7;padding:.6rem 0}
fieldset,details{margin:1rem 0;padding:.8rem;border:1px solid #91aaa1;border-radius:.55rem}
legend,summary{font-weight:700}summary{cursor:pointer}
label{display:block;margin:.8rem 0}
input,select,textarea,button{background:white;color:#143731;border:1px solid #688880;border-radius:.4rem;font:inherit;width:100%;padding:.5rem;min-height:44px}
textarea{min-height:5rem;resize:vertical}
button{background:#15554c;color:white;margin:.25rem 0;cursor:pointer;font-weight:600}
button:disabled{opacity:.55;cursor:default}
header :is(button,select),.tools button{width:auto}
main button,.secondary,fieldset button{background:#f4f8f6;color:#153c37}
main button{margin:0}#page{width:6rem}
:focus-visible{outline:3px solid #db791d;outline-offset:2px}
[aria-invalid=true]{border:2px solid #a12821;background:#fff6ef}
[role=alert]{color:#8c211a;font-weight:600;display:block}
label:has([required])::before{content:"* ";color:#8c211a}
#progress{font-size:.9rem}#tally{font-weight:700}
#scans:focus{outline-offset:-4px}a{color:inherit}
@media(min-width:900px) and (min-height:760px){form header{position:sticky;top:0;z-index:1}form :is(input,select,textarea,button){scroll-margin-top:13rem}}
@media(max-width:760px){body{grid-template-columns:100%;grid-template-rows:44% 56%}main header{max-height:60%;overflow:auto}#scans{padding:.45rem}main h1{font-size:.85rem}}
@media(max-height:500px){body{grid-template-columns:48% 52%;grid-template-rows:100%}main header{max-height:50%;overflow:auto}}
</style>
<main aria-label="Document viewer">
<header><h1>Clip ${meeting.split("=").pop()} · Source pages</h1>
<div><select id="document" aria-label="Document"><option>Agenda</option><option>Minutes</option></select>
<button id="previous" aria-label="Previous page">←</button>
<select id="page" aria-label="Page number"></select>
<button id="next" aria-label="Next page">→</button>
<select id="zoom" aria-label="Zoom"><option value="100">Fit</option><option>125%</option><option>150%</option><option>200%</option><option>300%</option></select></div>
<span id="location" role="status"></span> · <a href="#review">Go to review</a></header>
<div id="scans" tabindex="0" role="region" aria-label="Page image. Use Page Up or Page Down to change pages">
<section>${pages(agenda, "Agenda")}</section>
<section>${pages(minutes, "Minutes")}</section></div></main>
<form autocomplete="off" novalidate>
<header><h2 id="review" tabindex="-1">Blind review</h2>
<div><span id="tally"></span><button type="button" id="missing">Find missing fields</button></div>
<p id="progress" role="status">No saved progress yet.</p>
<output role="alert" id="feedback"></output></header>
<noscript>Enable JavaScript offline to enter labels.</noscript>
<p>Copy each item in order. Use only minutes for decisions. * Required.</p>
<details><summary>Instructions & private backup</summary>
<p>Use Page Up and Page Down in the viewer to move between pages. Use Alt + A for the agenda and Alt + M for minutes. Tab moves between controls.</p>
${reflowedMinutes ? "<p>HTML print view. Use this worksheet’s minutes page numbers. Links and embedded images are omitted. Note any missing evidence.</p>" : ""}
<p>Use one line per amount, date or attachment. Leave unknown optional facts blank. If minutes evidence is absent, choose No or missing and the unclear outcome.</p>
<p>Reopen this file in the same private browser profile to resume. Draft backups contain your entries and reviewer name. Keep them private. They cannot be submitted as labels.</p>
<div class="tools"><button type="button" id="backup">Save backup</button>
<button type="button" class="secondary" id="clear">Clear local draft</button></div>
<label>Restore private backup<input type="file" accept=".json" id="restore"></label>
<p>After checking the final download, clear the draft and securely remove any backups.</p></details>
<label>Reviewer<input name="reviewer" required></label>
<template><fieldset>
<legend></legend>
<label>Section without time, trailing Agenda or Continued<input name="section" required></label>
<label>Printed item number without final period<input name="number" required></label>
<label>Exact title<textarea name="title" required></textarea></label>
<label>Kind<select name="kind" required><option value="">Choose</option>${options(kinds)}</select></label>
<label>Presenter<input name="presenter"></label>
<label>Amounts<textarea name="amounts"></textarea></label>
<label>Dates<textarea name="dates"></textarea></label>
<label>Attachments<textarea name="attachments"></textarea></label>
<label>Does the minutes wording match?<select required name="match"><option value="">Choose</option>
<option value="yes">Yes</option><option value="no">No or missing</option></select></label>
<label>Outcome<select required name="outcome"><option value="">Choose</option>${options(outcomes)}</select></label>
<label>Agenda page<input type="number" name="agenda" required min="1" max="${agenda.length}"></label>
<label>Minutes page (blank if missing)<input type="number" name="minutes" min="1" max="${minutes.length}"></label>
<label>Evidence excerpt, amendments and recorded votes or explicit gaps<textarea name="note" required></textarea></label>
<button type="button">Remove item</button></fieldset></template>
<div id="items"></div><button type="button" id="add">Add item</button>
<button>Download reviewed labels</button></form>
<script>
const meeting = "${meeting}";
function collect(reviewer, rows) {
  if (!reviewer.trim() || !rows.length) throw Error("Enter reviewer and items");
  const seen = new Set();
  const lines = s => s.split(/\\n/).map(v => v.trim()).filter(Boolean);
  const items = rows.map(row => {
    const section = row.section.trim().toLowerCase().replace(/\\s+/g, "-");
    const key = meeting + "/" + section + "/" + row.number.trim();
    if (section.includes("/") || row.number.includes("/")) throw Error("Invalid item key");
    if (!section || !row.number.trim() || !row.title.trim() || !row.note.trim() ||
        seen.has(key)) throw Error("Check blank or duplicate item " + key);
    if (!row.minutes && (row.match !== "no" || row.outcome !== "unclear"))
      throw Error("Missing minutes evidence requires a mismatch and unclear outcome");
    seen.add(key);
    return {key, verdict:"confirmed", title:row.title.trim(), kind:row.kind,
      presenter:row.presenter.trim() || null, amounts:lines(row.amounts), dates:lines(row.dates),
      attachments:lines(row.attachments), minutesTextMatches:row.match === "yes",
      outcome:row.outcome, note:"Agenda p. " + Number(row.agenda) + ", minutes " +
        (row.minutes ? "p. " + Number(row.minutes) : "missing") + ". " + row.note.trim()};
  });
  return {schema:"legation-labels-v1",method:"blind",meeting,reviewer:reviewer.trim(),
    agendaSha256:"${agendaSha256}",minutesSha256:"${minutesSha256}",
    completedAt:new Date().toISOString(),items,missingItems:[],extraItems:[]};
}
const form = document.querySelector("form");
const list = document.querySelector("#items");
const reviewer = form.elements.namedItem("reviewer");
const statusLine = document.querySelector("#progress");
const identity = ["legation-blind-v1", "${reflowedMinutes ? "html-print-v1" : "pdf"}", meeting, "${agendaSha256}", "${minutesSha256}"].join(":");
const fields = Array.from(document.querySelector("template").content.querySelectorAll("[name]"));
const rows = () => Array.from(list.children, field =>
  Object.fromEntries(Array.from(field.querySelectorAll("[name]"), el => [el.name, el.value])));
const byId = id => document.getElementById(id);
const feedback = byId("feedback");
const viewer = byId("scans");
const doc = byId("document");
const number = byId("page");
const zoom = byId("zoom");
const positions = [0,0];
let active;
function showPage(index) {
  const group = viewer.children[doc.selectedIndex];
  const total = group.children.length;
  const current = Math.max(0,Math.min(index,total-1));
  positions[doc.selectedIndex] = current;
  if (active) { active.hidden = true; active.removeAttribute("src"); }
  if(number.options.length !== total){
    number.replaceChildren();
    for(let i=0;i<total;i++) number.add(new Option("p. "+(i+1), String(i)));
  }
  number.selectedIndex = current;
  active = group.children[current];
  active.hidden = false;
  active.src = active.dataset.image;
  active.style.width = parseInt(zoom.value,10)+"%";
  viewer.scrollTo(0,0);
  byId("previous").disabled = current === 0;
  byId("next").disabled = current === total-1;
  byId("location").textContent = doc.value+" · "+(current+1)+" of "+total;
}
doc.onchange = () => showPage(positions[doc.selectedIndex]);
number.onchange = () => showPage(number.selectedIndex);
zoom.onchange = () => {active.style.width=parseInt(zoom.value,10)+"%"};
byId("previous").onclick=()=>showPage(number.selectedIndex-1);
byId("next").onclick=()=>showPage(number.selectedIndex+1);
viewer.onkeydown=event=>{
  if(event.key==="PageDown" || event.key==="PageUp"){
    event.preventDefault();
    showPage(number.selectedIndex+(event.key==="PageDown"?1:-1));
  }
};
document.addEventListener("keydown",event=>{
  if(event.altKey&&!event.ctrlKey&&!event.metaKey&&["KeyA","KeyM"].includes(event.code)){
    event.preventDefault();
    doc.selectedIndex=Number(event.code==="KeyM");
    showPage(positions[doc.selectedIndex]);
    viewer.focus();
  }
});
showPage(0);
function check(mark=false) {
  let first=null, complete=0;
  const used=new Set();
  function flag(el,message){
    if(mark || el.hasAttribute("aria-invalid")){
      if(message)el.setAttribute("aria-invalid","true");
      else el.removeAttribute("aria-invalid");
    }
    if(message&&!first)first={el,message};
  }
  flag(reviewer,reviewer.value.trim()?"":"Enter the reviewer name.");
  for(const [i,field] of Array.from(list.children).entries()){
    const controls=field.elements;
    const key=controls.section.value.trim().toLowerCase().replace(/\\s+/g,"-")+"/"+controls.number.value.trim();
    let problem="";
    for(const el of field.querySelectorAll("[name]")){
      let error="";
      if(el.required&&!el.value.trim()) error="Complete "+el.parentElement.firstChild.textContent+".";
      else if(!el.validity.valid) error="Enter a page number from 1 to "+el.max+".";
      else if((el.name==="section"||el.name==="number")&&el.value.includes("/"))error="Remove the slash in the section or number.";
      else if(el.name==="number"&&used.has(key))error="Repeated section and item number.";
      else if(el.name==="minutes"&&!el.value&&
        (controls.match.value==="yes"||(controls.outcome.value&&controls.outcome.value!=="unclear")))
        error="Add the minutes page or mark the wording missing and the outcome unclear.";
      if(error&&!problem)problem=error;
      flag(el,error?"Item "+(i+1)+". "+error:"");
    }
    used.add(key);
    field.querySelector("legend").textContent="Item "+(i+1)+(problem?" · Incomplete":" · Ready");
    if(!problem)complete++;
  }
  byId("tally").textContent=complete+" of "+list.children.length+" rows ready";
  if(mark){
    if(first){
      feedback.textContent=first.message;
      first.el.focus();
      first.el.scrollIntoView({block:"center"});
    }else if(!list.children.length){
      feedback.textContent="Add an item to continue."; byId("add").focus();
    }else feedback.textContent="All required fields are filled. Check your evidence before downloading.";
  }
  return !first && list.children.length>0;
}
byId("missing").onclick=()=>check(true);
const maxBytes=4*1024*1024;
function snapshot(){
  const data=JSON.stringify({identity,reviewer:reviewer.value,rows:rows()});
  if(new Blob([data]).size>maxBytes)throw Error();
  return data;
}
function validate(data){
  if(typeof data!=="string"||data.length>maxBytes)throw Error();
  const draft=JSON.parse(data);
  if(draft?.identity!==identity||Object.keys(draft).length!==3||typeof draft.reviewer!=="string"||
    !Array.isArray(draft.rows)||draft.rows.length>500||
    !draft.rows.every(row=>row&&Object.keys(row).length===fields.length&&fields.every(el=>
      typeof row[el.name]==="string"&&
      (el.tagName!=="SELECT"||Array.from(el.options).some(opt=>opt.value===row[el.name])))))
    throw Error();
  return draft;
}
function applyDraft(draft){
  list.replaceChildren();
  reviewer.value=draft.reviewer;
  draft.rows.forEach(add);
  check();
}
function download(data,name){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([data],{type:"application/json"}));
  link.download=name+"-"+meeting.split("=").pop()+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
byId("backup").onclick=()=>{
  try{download(snapshot(),"private-draft");feedback.textContent="Check your private backup download."}
  catch{feedback.textContent="Draft exceeds the backup limit. Keep the page open."}
};
byId("restore").onchange=async event=>{
  const picker=event.target;
  const file=picker.files[0];
  picker.value="";
  if(!file)return;
  try{
    if(file.size>maxBytes)throw Error();
    const draft=validate(await file.text());
    if(!confirm("Replace this worksheet’s current entries with this private backup?"))return;
    if(stale())return;
    applyDraft(draft);
    blocked=false;
    save();
  }catch{feedback.textContent="Cannot restore this file. Use a matching private draft backup. Your entries are unchanged."}
};

let baseline = null;
function stale(){
  if(localStorage.getItem(identity)===baseline)return false;
  statusLine.textContent="Another tab changed this draft. Saving paused. Back up your entries, then reload.";
  return true;
}
window.addEventListener("storage",event=>{
  if(event.key===identity||event.key===null)stale();
});
let dirty = false;
let blocked = false;
function save() {
  feedback.textContent="";
  check();
  dirty = true;
  if (blocked) return;
  try {
    if(stale())return;
    const draft = snapshot();
    localStorage.setItem(identity, draft);
    baseline=draft;
    if (localStorage.getItem(identity) !== draft) throw Error();
    statusLine.textContent = "Saved on this device · " + list.children.length + " item rows";
    dirty = false;
  } catch {
    statusLine.textContent = "Progress is not saved. Keep this page open until you download your labels.";
  }
}
function add(values) {
  const field = document.querySelector("template").content.firstElementChild.cloneNode(true);
  field.querySelector("legend").textContent = "Agenda item";
  if (values) for (const el of field.querySelectorAll("[name]")) el.value = values[el.name];
  field.querySelector("button").onclick = () => {
    if (confirm("Discard this item?")) { field.remove(); save(); byId("add").focus(); }
  };
  list.append(field);
  return field;
}
function restore() {
  try {
    const raw = localStorage.getItem(identity);
    baseline=raw;
    if (raw === null) { add(); return; }
    const draft = validate(raw);
    applyDraft(draft);
    statusLine.textContent = "Restored on this device · " + draft.rows.length + " item rows";
  } catch {
    blocked = true;
    add();
    statusLine.textContent = "Cannot restore progress. Saving is paused to protect prior work. Clear this draft only if you want to start over.";
  }
}
document.querySelector("#clear").onclick = () => {
  if (!confirm("Erase saved progress and all entries for this worksheet only?")) return;
  try {
    if(stale())return;
    localStorage.removeItem(identity);
    baseline=null;
    blocked = false;
    dirty = false;
    reviewer.value = "";
    list.replaceChildren();
    add();
    feedback.textContent="";
    check();
    statusLine.textContent = "Draft cleared.";
  } catch { statusLine.textContent = "Could not clear storage. Keep this page open."; }
};
document.querySelector("#add").onclick = () => { if(list.children.length>=500){feedback.textContent="Row limit reached.";return;} add().querySelector("input").focus(); save(); };
form.addEventListener("input", save);
form.addEventListener("change", save);
window.addEventListener("beforeunload", event => {
  if (dirty) { event.preventDefault(); event.returnValue = true; }
});
restore();
check();
form.onsubmit = event => {
  event.preventDefault();
  if(!check(true))return;
  const message = feedback;
  try {
    const result = collect(reviewer.value, rows());
    const json=JSON.stringify(result);
    if(new Blob([json]).size>maxBytes)throw Error("Export exceeds 4 MiB. Keep this page open.");
    download(json,"labels");
    message.textContent = "Check your download before closing.";
  } catch (e) { message.textContent = e.message; }
};
</script></html>`;
}
