import { itemKey, type ParsedItems } from "../parsing/items.mts";
import { differences, type FirstPass, itemValues, kinds, outcomes } from "./labels.mts";

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const names = {
  title: "title",
  kind: "type",
  presenter: "presenter",
  amounts: "dollar amount",
  dates: "date",
  attachments: "attachment list",
};
// Keeps county text from closing the script element.
const embed = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * One offline page. The agenda appears as page images, because checking the parser
 * against its own extracted text would hide extraction mistakes.
 */
export function worksheet(
  agenda: ParsedItems,
  minutes: ParsedItems,
  pages: string[],
  firstPass?: FirstPass,
) {
  if (agenda.meeting !== minutes.meeting || agenda.documentKind !== "agenda")
    throw Error("Expected the agenda and minutes of one meeting");
  if (agenda.items.some((i) => !i.key)) throw Error("Resolve items without a key first");
  const recorded = new Map(minutes.items.map((i) => [i.key, i]));
  const readings = new Map(
    firstPass?.map((r) => [itemKey(agenda.meeting, r.section, r.number), r]),
  );
  if (firstPass && readings.size !== firstPass.length) throw Error("First pass repeats an item");
  const all = agenda.items.map((item) => {
    const match = recorded.get(item.key);
    const values = itemValues(item);
    const reading = readings.get(item.key!);
    const minutesText = match?.uninterpreted.map((q) => q.text) ?? [];
    const flags: string[] = [];
    if (firstPass && !reading) flags.push("The agent did not find this item on the pages.");
    if (reading) {
      for (const field of differences(values, reading)) {
        const other = [reading[field] ?? []].flat();
        const shown = field === "kind" ? kinds[reading.kind] : other.join("; ") || "nothing";
        flags.push(`The agent read a different ${names[field]}: ${shown}`);
      }
      const quoted = reading.evidence.replace(/\s+/gu, " ").trim();
      if (!minutesText.some((t) => t.includes(quoted)))
        flags.push("The agent’s quote is not in the minutes shown for this item.");
      if (reading.attention) flags.push(reading.attention);
    }
    return {
      reading,
      flags,
      key: item.key!,
      name: `${item.section!.label} · Item ${item.itemNumber}`,
      page: item.printedNumber.refs[0]!.pageNumber ?? 1,
      values,
      minutesTitle: match?.title.text ?? null,
      minutesText,
    };
  });
  // The page script pairs cards with items by position, so keep one order for both.
  const items = [...all.filter((i) => i.flags.length), ...all.filter((i) => !i.flags.length)];
  const parsedKeys = new Set(all.map((i) => i.key));
  const unlisted = [...readings].filter(([key]) => !parsedKeys.has(key)).map(([, r]) => r);
  const data = {
    meeting: agenda.meeting,
    agendaSha256: agenda.sha256,
    minutesSha256: minutes.sha256,
    method: firstPass ? "assisted" : "prefilled",
    items: items.map(({ key, values }) => ({ key, values })),
  };
  const options = (list: Record<string, string>, chosen?: string) =>
    Object.entries(list)
      .map(
        ([value, label]) =>
          `<option value="${value}"${value === chosen ? " selected" : ""}>${escape(label)}</option>`,
      )
      .join("");
  const card = (item: (typeof items)[number]) => {
    const { values: v, reading } = item;
    const line = (label: string, value: string | string[] | null) =>
      `<dt>${label}</dt><dd>${
        value && value.length
          ? [value].flat().map(escape).join("<br>")
          : '<span class="none">None found</span>'
      }</dd>`;
    const area = (field: string, label: string, value: string, hint = "") =>
      `<label>${label}${hint ? ` <small>${hint}</small>` : ""}<textarea data-field="${field}" rows="${Math.max(Math.ceil(value.length / 70), value.split("\n").length, 1)}">${escape(value)}</textarea></label>`;
    return `<article data-key="${escape(item.key)}"><h3>${escape(item.name)}</h3>
${item.flags.length ? `<ul class="flags">${item.flags.map((f) => `<li>${escape(f)}</li>`).join("")}</ul>` : ""}<dl>${line("Title", v.title)}${line("Type", kinds[v.kind])}${line("Presenter", v.presenter)}${line("Dollar amounts in title", v.amounts)}${line("Dates in title", v.dates)}${line("Attachments", v.attachments)}</dl>
<fieldset><legend>1. Does all of this match the page image?</legend>
<label class="pick"><input type="radio" name="v:${escape(item.key)}" value="confirmed"> Yes</label>
<label class="pick"><input type="radio" name="v:${escape(item.key)}" value="corrected"> No, I’ll fix it</label>
<label class="pick"><input type="radio" name="v:${escape(item.key)}" value="extra"> This isn’t an agenda item</label></fieldset>
<div class="fix" hidden>${area("title", "Title", v.title)}
<label>Type<select data-field="kind">${options(kinds)}</select></label>
${area("presenter", "Presenter", v.presenter ?? "", "Leave empty if none")}${area("amounts", "Dollar amounts in title", v.amounts.join("\n"), "One per line")}${area("dates", "Dates in title", v.dates.join("\n"), "One per line")}${area("attachments", "Attachments", v.attachments.join("\n"), "One per line")}</div>
<div class="after">${reading ? `<p><b>The agent suggests: ${escape(outcomes[reading.outcome])}</b></p><blockquote>${escape(reading.evidence)}</blockquote>` : ""}<details${reading && !item.flags.length ? "" : " open"}><summary>Full minutes for this item</summary><div class="minutes"><p><b>${escape(item.minutesTitle ?? "No matching entry found")}</b></p>${item.minutesText.map((t) => `<p>${escape(t)}</p>`).join("")}</div></details>
<fieldset><legend>2. Are these minutes about the same item?</legend>
<label class="pick"><input type="radio" name="m:${escape(item.key)}" value="yes"> Yes</label>
<label class="pick"><input type="radio" name="m:${escape(item.key)}" value="no"> No</label></fieldset>
<label>3. What do the minutes say happened?<select data-field="outcome"><option value="">Choose one</option>${options(outcomes, reading?.outcome)}</select></label>
<label>Note <small>Optional</small><textarea data-field="note" rows="1"></textarea></label></div></article>`;
  };
  const flagged = items.filter((i) => i.flags.length);
  const cards = pages
    .map(
      (image, index) => `
<section><h2>Agenda page ${index + 1}</h2>
<details open><summary>Page image</summary><img alt="Agenda page ${index + 1}" src="${image}"></details>
${items
  .filter((i) => i.page === index + 1 && !i.flags.length)
  .map(card)
  .join("")}</section>`,
    )
    .join("");
  const intro = firstPass
    ? `<p>An agent read the pages without seeing the parser’s answers. <b>Its suggestions can be wrong.</b> Cards where it disagreed or saw something tricky come first.</p>${
        unlisted.length
          ? `<ul class="flags">${unlisted.map((r) => `<li>The agent also found ${escape(`${r.section} item ${r.number}: ${r.title}`)}</li>`).join("")}</ul>`
          : ""
      }<section><h2>Look closely (${flagged.length})</h2>${pages
        .map((image, index) => {
          const own = flagged.filter((i) => i.page === index + 1);
          return own.length
            ? `<h3>Agenda page ${index + 1}</h3><img alt="Agenda page ${index + 1}" src="${image}">${own.map(card).join("")}`
            : "";
        })
        .join("")}</section>`
    : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Legation label worksheet</title><style>
:root{color-scheme:light}*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;color:#1d2521;background:#f3f4f1;margin:0;padding:16px 16px 110px}
main,header{max-width:820px;margin:auto}h1{font-size:26px;margin:8px 0}h2{margin:40px 0 8px;font-size:20px}h3{margin:0 0 12px;font-size:17px}h4{margin:0 0 6px;font-size:15px}
img{width:100%;border:1px solid #c5cbc5;background:#fff}article{background:#fff;border:1px solid #c5cbc5;border-left:5px solid #b98a22;border-radius:6px;padding:16px;margin:16px 0}
article.done{border-left-color:#2f7550}dl{display:grid;grid-template-columns:150px 1fr;gap:6px 14px;margin:0 0 14px}dt{color:#59645d}dd{margin:0;overflow-wrap:anywhere}.flags{background:#fff3d6;border-radius:4px;padding:10px 12px 10px 30px;margin:0 0 14px}blockquote{margin:6px 0 14px;padding-left:12px;border-left:3px solid #c5cbc5}summary{min-height:44px;padding:10px 0;cursor:pointer}.none,small{color:#59645d}
fieldset{border:0;padding:0;margin:14px 0}legend{font-weight:600;padding:0}.pick{display:inline-flex;gap:8px;align-items:center;min-height:44px;margin-right:18px}input{width:20px;height:20px}
label{display:block;margin:12px 0;font-weight:600}.pick,small{font-weight:400}textarea,select,input[type=text]{display:block;width:100%;font:inherit;padding:9px;margin-top:4px;border:1px solid #87928a;border-radius:4px;background:#fff;color:inherit}
.minutes{background:#eef2ee;padding:12px;border-radius:4px}.minutes p{margin:6px 0}[hidden]{display:none!important}
footer{position:fixed;inset:auto 0 0;background:#1f3d2e;color:#fff;padding:12px 16px;display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap}
button{font:inherit;font-weight:600;min-height:44px;padding:8px 16px;border:0;border-radius:4px;background:#fff;color:#1f3d2e;cursor:pointer}:focus-visible{outline:3px solid #b98a22;outline-offset:2px}
@media(max-width:560px){dl{grid-template-columns:1fr;gap:0}dd{margin-bottom:8px}}</style></head><body>
<noscript><p class="flags">This preview cannot save your answers. Download the file and open it in Chrome or Safari.</p></noscript>
<header><h1>Check the ${escape(agenda.meeting.split("=").at(-1)!)} meeting</h1>
<p>Compare each card with the <b>page image</b>, not with memory. A card turns green once it is complete. If you can’t tell, choose “unclear” instead of guessing. An item can continue on the next page. For executive sessions, record any public vote that the minutes list under the item.</p></header>
<main>${intro}${cards}
<section><h2>Last check</h2><label>Is any numbered item on the pages missing from the cards? <small>One per line. Leave empty if none.</small><textarea id="missing" rows="2"></textarea></label>
<label class="pick"><input type="checkbox" id="looked"> I looked through every page for missing items</label>
<label>Your name<input type="text" id="reviewer"></label>
<label id="outbox" hidden>Results <small>Paste this into the chat if the file does not download</small><textarea id="out" rows="6" readonly></textarea></label></section></main>
<footer><span id="progress" role="status"></span><button id="finish">Finish and download</button></footer>
<script type="application/json" id="data">${embed(data)}</script><script>
const data=JSON.parse(document.getElementById("data").textContent),store=["legation",data.method,data.meeting,data.agendaSha256,data.minutesSha256].join(":");
const $=id=>document.getElementById(id),cards=[...document.querySelectorAll("article")];
const field=(card,name)=>card.querySelector('[data-field="'+name+'"]');
const picked=(card,prefix)=>[...card.querySelectorAll("input")].find(i=>i.name.startsWith(prefix)&&i.checked)?.value;
const list=text=>text.split("\\n").map(s=>s.trim()).filter(Boolean);
cards.forEach((card,i)=>{field(card,"kind").value=data.items[i].values.kind});
const inputs=[...document.querySelectorAll("main input,main select,main textarea:not(#out)")];
try{const saved=JSON.parse(localStorage.getItem(store)||"null");if(saved&&saved.length===inputs.length)inputs.forEach((el,i)=>{if(/radio|checkbox/.test(el.type))el.checked=saved[i];else el.value=saved[i]})}catch{}
const complete=card=>{const v=picked(card,"v:");return v==="extra"||Boolean(v&&picked(card,"m:")&&field(card,"outcome").value&&(v!=="corrected"||field(card,"title").value.trim()))};
function update(){cards.forEach(card=>{const v=picked(card,"v:");card.querySelector(".fix").hidden=v!=="corrected";card.querySelector(".after").hidden=v==="extra";card.classList.toggle("done",complete(card))});
$("progress").textContent=cards.filter(complete).length+" of "+cards.length+" items checked";
try{localStorage.setItem(store,JSON.stringify(inputs.map(el=>/radio|checkbox/.test(el.type)?el.checked:el.value)))}catch{}}
document.addEventListener("input",update);update();
$("finish").onclick=()=>{const open=cards.find(c=>!complete(c));
if(open){open.scrollIntoView({behavior:"smooth"});$("progress").textContent="This item still needs an answer";return}
if(!$("looked").checked||!$("reviewer").value.trim()){$("looked").scrollIntoView();$("progress").textContent="Finish the last check first";return}
const items=[],extraItems=[];cards.forEach((card,i)=>{const item=data.items[i],v=picked(card,"v:");if(v==="extra"){extraItems.push(item.key);return}
const fixed=v==="corrected"?{title:field(card,"title").value.trim(),kind:field(card,"kind").value,presenter:field(card,"presenter").value.trim()||null,amounts:list(field(card,"amounts").value),dates:list(field(card,"dates").value),attachments:list(field(card,"attachments").value)}:item.values;
items.push({key:item.key,verdict:v,...fixed,minutesTextMatches:picked(card,"m:")==="yes",outcome:field(card,"outcome").value,note:field(card,"note").value.trim()||null})});
const out=JSON.stringify({schema:"legation-labels-v1",meeting:data.meeting,reviewer:$("reviewer").value.trim(),method:data.method,agendaSha256:data.agendaSha256,minutesSha256:data.minutesSha256,completedAt:new Date().toISOString(),items,missingItems:list($("missing").value),extraItems},null,1);
$("out").value=out;$("outbox").hidden=false;$("progress").textContent="Done. Send the file back in the chat.";
const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([out],{type:"application/json"}));a.download="labels-"+data.meeting.split("=").pop()+".json";a.click()};
</script></body></html>`;
}
