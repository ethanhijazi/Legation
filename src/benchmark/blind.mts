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
    return images
      .map((image, index) => {
        if (!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(image)) throw Error("Invalid image");
        return `<h3>${name} p. ${index + 1}</h3><img alt="${name} page ${index + 1}" src="${image}">`;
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
body{margin:0;display:grid;grid-template-columns:3fr 2fr;font:16px/1.5 system-ui;color:#163334}
main,form{padding:1rem;overflow:auto;height:100vh;box-sizing:border-box}
main{background:#e8f0ee}img{width:100%}label{display:block;margin:.7rem 0}
input,select,textarea,button{font:inherit;box-sizing:border-box;width:100%;padding:.35rem}
button{background:#164c48;color:white;margin:.5rem 0;cursor:pointer}
@media(max-width:760px){body{display:block}main,form{height:50vh}}
</style>
<main><h1>${meeting}</h1><a href="#minutes">Minutes</a>
${pages(agenda, "Agenda")}<h2 id="minutes">Minutes</h2>${reflowedMinutes ? "<p>HTML print view. Page numbers refer to this worksheet. Links and images are inactive. Note any missing evidence.</p>" : ""}${pages(minutes, "Minutes")}</main>
<form autocomplete="off">
<h2>Blind review</h2><noscript>Enable JavaScript offline to enter labels.</noscript>
Copy each item in order. Leave unknown optional facts blank. Use one line per amount,
date or attachment. Record decisions only from minutes. Progress stays in this browser on this device. Reopen the same file to resume.
Use a private device. After checking your download, clear the local draft.
<p id="progress" role="status">No saved progress yet.</p>
<button type="button" id="clear">Clear local draft</button>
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
<button>Download reviewed labels</button><output role="alert"></output></form>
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
      outcome:row.outcome, note:"Agenda p. " + row.agenda + ", minutes " +
        (row.minutes ? "p. " + row.minutes : "missing") + ". " + row.note.trim()};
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
let dirty = false;
let blocked = false;
function save() {
  dirty = true;
  if (blocked) return;
  try {
    const draft = JSON.stringify({identity, reviewer: reviewer.value, rows: rows()});
    localStorage.setItem(identity, draft);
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
    if (confirm("Discard this item?")) { field.remove(); save(); }
  };
  list.append(field);
  return field;
}
function restore() {
  try {
    const raw = localStorage.getItem(identity);
    if (raw === null) { add(); return; }
    const draft = JSON.parse(raw);
    if (draft?.identity !== identity || typeof draft.reviewer !== "string" ||
        !Array.isArray(draft.rows) || draft.rows.length > 1000 ||
        !draft.rows.every(row => row && fields.every(el =>
          typeof row[el.name] === "string" &&
          (el.tagName !== "SELECT" || Array.from(el.options).some(opt => opt.value === row[el.name])))))
      throw Error();
    reviewer.value = draft.reviewer;
    draft.rows.forEach(add);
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
    localStorage.removeItem(identity);
    blocked = false;
    dirty = false;
    reviewer.value = "";
    list.replaceChildren();
    add();
    statusLine.textContent = "Draft cleared.";
  } catch { statusLine.textContent = "Could not clear storage. Keep this page open."; }
};
document.querySelector("#add").onclick = () => { add().querySelector("input").focus(); save(); };
form.addEventListener("input", save);
form.addEventListener("change", save);
window.addEventListener("beforeunload", event => {
  if (dirty) { event.preventDefault(); event.returnValue = true; }
});
restore();
form.onsubmit = event => {
  event.preventDefault();
  const message = form.querySelector("output");
  try {
    const result = collect(reviewer.value, rows());
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(result)], {type:"application/json"}));
    link.download = "labels-" + meeting.split("=").pop() + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    message.textContent = "Check your download before closing.";
  } catch (e) { message.textContent = e.message; }
};
</script></html>`;
}
