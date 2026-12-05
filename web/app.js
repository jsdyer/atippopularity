import {calendar} from "./search.mjs";
const el = id => document.getElementById(id);
const ui = Object.fromEntries(["q","org","from","to","sort","status","results","pagination","previous","next","page","detail","detail-title","detail-body"].map(id => [id, el(id)]));
const nf = new Intl.NumberFormat("en-CA");
const df = new Intl.DateTimeFormat("en-CA", {year:"numeric", month:"short", timeZone:"UTC"});
const prettyMonth = value => df.format(new Date(value + "-01T00:00:00Z"));
let chosen = [], detailId = "", focusAfter = "", unavailable = false;
let meta, worker, seq = 0, page = 1, timer, failed = false;
const labels = new Map();
const ranks = {popular:"Most copy requests", months:"Most months with requests", peak:"Biggest single month", recent:"Latest reported month"};
const quantity = n => nf.format(n)+(n===1 ? " request" : " requests");
const periodText = () => prettyMonth(meta.months[+ui.from.value])+" – "+prettyMonth(meta.months[+ui.to.value]);
const button = (text,fn) => {
  const b = node("button",text);
  b.type = "button";
  b.addEventListener("click",fn);
  return b;
};
function jump(id) {
  const item = el(id);
  item.tabIndex = -1;
  item.focus({preventScroll:true});
  item.scrollIntoView({block:"start"});
}
function short(row) {
  const text = summary(row).replace(/\s+/g," ").trim();
  return labels.get(row[0]) || (text.length > 90 ? text.slice(0,87)+"…" : text);
}

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function link(text, url) {
  const item = node("a", text);
  item.href = url;
  item.target = "_blank";
  item.rel = "noopener noreferrer";
  return item;
}

function links(row) {
  const [id, reference, org] = row;
  const params = new URLSearchParams({q: reference ? `"${reference.replaceAll('"', "")}"` : id});
  if (org) params.set("institution",org);
  return [
    link("Official summary ↗", "https://open.canada.ca/en/search/ati/reference/" + encodeURIComponent(id)),
    link("Find in ATIP Explorer ↗", "https://coolcode.ca/atip/#" + params)
  ];
}

function summary(row) {
  return row[3] || row[4] || "No summary supplied.";
}

function detail(row) {
  const [id, reference, org, english, french, series, total] = row;
  ui["detail-title"].textContent = reference || id;
  detailId = id;
  remember();
  const table = node("div", undefined, "timeline");
  const high = Math.max(...series.filter((_,i) => i%2));
  for (let i = 0; i < series.length; i += 2) {
    const mark = node("div");
    mark.append(node("strong", nf.format(series[i+1])), document.createTextNode(prettyMonth(meta.months[series[i]])));
    const bar = node("span",undefined,"mini");
    bar.style.width = (high ? series[i+1]/high*100 : 0)+"%";
    mark.append(bar);
    table.append(mark);
  }
  const actions = node("p", undefined, "actions");
  actions.append(...links(row));
  const paragraphs = english ? [node("p", english, "record-text")] : [];
  if (french) {
    const frenchText = node("p", french, "record-text");
    frenchText.lang = "fr";
    const alternate = node("details");
    alternate.append(node("summary", "Résumé en français"), frenchText);
    paragraphs.push(alternate);
  }
  ui["detail-body"].replaceChildren(node("p", meta.organizations[org] || "Institution unavailable", "description"),
    ...paragraphs, actions, node("h3", "Recorded requests by month"),
    node("p", nf.format(total) + " in all published reporting months.", "limited"), table);
  const permalink = node("a","Link to these details");
  permalink.href = location.href;
  ui["detail-body"].append(permalink);
  if (!ui.detail.open) ui.detail.showModal();
  ui.detail.scrollTop = 0;
}

function card([row,count,latest]) {
  const [id, reference, org] = row;
  const entry = node("li", undefined, "result");
  const top = node("div",undefined,"row-top");
  const view = node("button", reference || id,"uid");
  view.type = "button";
  view.addEventListener("click", () => detail(row));
  top.append(view, node("span", nf.format(count) + (count === 1 ? " request" : " requests"), "count"));
  const text = summary(row);
  const foot = node("p", undefined,"actions");
  foot.append(...choices(row),...links(row));
  entry.append(top, node("p", text.length > 460 ? text.slice(0, 460).trimEnd() + "…" : text, "summary"),
    node("p", `${meta.organizations[org] || "Institution unavailable"} · Latest in range: ${prettyMonth(meta.months[latest])}`, "description"), foot);
  return entry;
}

function choices(row) {
  return ["A","B"].map((letter,index) => {
    const b = button("Use as "+letter, () => {
      if (chosen[1-index]===row[0]) chosen.reverse();
      else chosen[index]=row[0];
      focusAfter="patterns";
      search(false);
    });
    b.setAttribute("aria-label","Use "+(row[1] || row[0])+" as "+letter);
    b.setAttribute("aria-pressed", String(chosen[index]===row[0]));
    b.disabled = chosen.length<2;
    return b;
  });
}

function calendarCard([row,count,,active,peak,peakMonth],index) {
  const card = node("article",undefined,"calendar-card");
  const heading = node("h3",(index ? "B · " : "A · ")+short(row));
  const org = node("p",meta.organizations[row[2]] || "Institution unavailable","description");
  const ref = button("Open "+(row[1] || row[0]),()=>detail(row));
  const stats = node("p",undefined,"totals");
  stats.append(node("strong",quantity(count)), " · "+active+" month"+(active===1?"":"s")+" with requests");
  const table = node("table",undefined,"calendar");
  table.setAttribute("aria-label",short(row)+" · monthly requests");
  const head = table.createTHead().insertRow();
  for (const month of ["Year","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]) {
    const th=node("th",month);
    th.scope="col"; head.append(th);
  }
  const body = table.createTBody();
  const note = node("div",undefined,"readout");
  note.setAttribute("aria-live","polite");
  function inspect(month,n) {
    note.replaceChildren(node("strong",prettyMonth(month)+" · "+quantity(n)),
      button("Rank this month",()=>{
        history.pushState(null,"",location.href);
        ui.from.value=ui.to.value=String(meta.months.indexOf(month));
        ui.sort.value="popular";
        chosen=[];
        focusAfter="ranking";
        search();
      }));
  }
  for (const [year,cells] of calendar(meta.months,row[5],+ui.from.value,+ui.to.value)) {
    const tr=body.insertRow(), th=node("th",year);
    th.scope="row"; tr.append(th);
    for (const {month,count:n,kind} of cells) {
      const td=tr.insertCell();
      td.className=kind;
      if (n===undefined) {
        td.textContent=kind==="absent" ? "–" : "";
        td.title=kind==="absent" ? "No count supplied" : "Outside selection";
      } else {
        const b=button(nf.format(n),()=>inspect(month,n));
        b.title=prettyMonth(month)+" · "+quantity(n);
        b.setAttribute("aria-label",b.title);
        td.append(b);
      }
    }
  }
  inspect(meta.months[peakMonth],peak);
  card.append(heading,org,stats,table,node("p","First month at the high of "+nf.format(peak)+" · "+prettyMonth(meta.months[peakMonth]),"limited"),note,ref);
  return card;
}

function ranking(data) {
  const {comparison,counts,leaders,total}=data;
  chosen=comparison.map(([r])=>r[0]);
  el("top").hidden=el("patterns").hidden=el("ranking").hidden=!total;
  if (!total) return;
  el("top").textContent="See top "+leaders.length+" ↓";
  el("period").textContent=periodText()+" · "+ranks[ui.sort.value];
  el("rank-period").textContent=periodText();
  el("pattern-heading").textContent=comparison.length===2 ? "A sudden surge or steady interest?" : "When did people request this record?";
  const [,count,,,peak,month]=comparison[0];
  el("insight").textContent=count ? "Record A received "+nf.format(peak)+" of its "+quantity(count)+" in "+prettyMonth(meta.months[month])+"." : "Record A has no positive count in this range.";
  if (comparison.length===2) {
    const [,other,,months]=comparison[1];
    el("insight").textContent+=" Record B had "+quantity(other)+" across "+months+" month"+(months===1?"":"s")+".";
  }
  el("pair").replaceChildren(...comparison.map(calendarCard));
  el("rank-heading").textContent=ranks[ui.sort.value]+" · "+leaders.length+" of "+nf.format(total)+" matching packages";
  const pct = counts.total ? (100*counts.top/counts.total).toLocaleString("en-CA",{maximumFractionDigits:2}) : "";
  el("concentration").textContent=counts.total ?
    "By total requests, the top "+leaders.length+" accounted for "+nf.format(counts.top)+" of "+quantity(counts.total)+" ("+pct+"%) in this selection. "+nf.format(counts.singles)+(counts.singles===1?" package":" packages")+" had exactly one request." :
    "Every matching row has a reported zero.";
  const field={months:3,peak:4}[ui.sort.value] || 1;
  const max=Math.max(...leaders.map(m=>m[field]));
  const unit=field===3 ? (max===1 ? "month" : "months")+" with requests" : (max===1 ? "request" : "requests")+(field===4 ? " in one month" : " in the selected period");
  el("scale").textContent=(max ? "The longest bar represents "+nf.format(max)+" "+unit+". " : "")+"Ties can extend beyond this list. Select a title for the summary or use the A and B buttons to change the calendars.";
  el("leaders").replaceChildren(...leaders.map(m=>{
    const [row,,latest,,,peakMonth]=m;
    const li=node("li"), title=button(short(row),()=>detail(row));
    title.className="lead-button";
    const controls=node("div",undefined,"actions");
    const suffix=field===4 ? " · "+prettyMonth(meta.months[peakMonth]) : ui.sort.value==="recent" ? " · "+prettyMonth(meta.months[latest]) : "";
    controls.append(...choices(row),node("span",(row[1] || row[0])+suffix));
    const bar=node("div",undefined,"bar-track"), fill=node("div",undefined,"bar-fill");
    fill.style.width=(max ? 100*m[field]/max : 0)+"%";
    bar.append(fill);
    const score=node("div",undefined,"score");
    score.append(bar,node("strong",nf.format(m[field])));
    li.append(title,score,controls);
    return li;
  }));
}

function remember() {
  const params=new URLSearchParams();
  if (ui.q.value.trim()) params.set("q",ui.q.value.trim());
  if (ui.org.value) params.set("institution",ui.org.value);
  params.set("from",meta.months[+ui.from.value]);
  params.set("to",meta.months[+ui.to.value]);
  if (ui.sort.value!=="popular") params.set("sort",ui.sort.value);
  if (chosen[0]) params.set("a",chosen[0]);
  if (chosen[1]) params.set("b",chosen[1]);
  if (detailId) params.set("record",detailId);
  const href=location.pathname+location.search+"#"+params;
  history.replaceState(null,"",href);
  el("share").href=href;
  el("share").hidden=false;
}

function search(reset = true) {
  clearTimeout(timer);
  if (!worker || failed || !meta) return;
  if (reset) page = 1;
  const filters = {query:ui.q.value.trim(), organization:ui.org.value, from:+ui.from.value, to:+ui.to.value, sort:ui.sort.value};
  el("top").hidden=el("patterns").hidden=el("ranking").hidden=ui.pagination.hidden=true;
  ui.results.replaceChildren();
  ui.status.textContent=el("message").textContent="Matching records…";
  el("share").hidden=true;
  worker.postMessage({id:++seq, filters, page, a:chosen[0], b:chosen[1], detailId});
}

function restore() {
  if (!meta) return;
  const hash=new URLSearchParams(location.hash.slice(1));
  unavailable=["from","to"].some(key=>hash.has(key) && !meta.months.includes(hash.get(key))) ||
    Boolean(hash.get("institution") && !Object.hasOwn(meta.organizations,hash.get("institution")));
  ui.q.value=hash.get("q") || "";
  ui.org.value=Object.hasOwn(meta.organizations,hash.get("institution")) ? hash.get("institution") : "";
  ui.from.value=String(Math.max(0,meta.months.indexOf(hash.get("from"))));
  ui.to.value=String(meta.months.includes(hash.get("to")) ? meta.months.indexOf(hash.get("to")) : meta.months.length-1);
  ui.sort.value=Object.hasOwn(ranks,hash.get("sort")) ? hash.get("sort") : "popular";
  chosen=[hash.get("a"),hash.get("b")];
  detailId=hash.get("record") || "";
  el("filters").open=Boolean(ui.q.value || ui.org.value);
  search();
}

function configured(manifest) {
  meta = manifest;
  el("metric-requests").textContent = nf.format(meta.count);
  el("metric-packages").textContent = nf.format(meta.rows);
  el("metric-period").textContent = nf.format(meta.months.length);
  for (const [code,name] of Object.entries(meta.organizations).sort((a,b) => a[1].localeCompare(b[1]))) {
    if (code) ui.org.add(new Option(name, code));
  }
  meta.months.forEach((month,index) => {
    ui.from.add(new Option(prettyMonth(month), index));
    ui.to.add(new Option(prettyMonth(month), index));
  });
  const coverage = prettyMonth(meta.months[0]) + "–" + prettyMonth(meta.months.at(-1));
  const stamp = meta.built?.slice(0,10);
  el("source-dates").textContent = `Reporting coverage: ${coverage}. Snapshot built ${stamp || "date unavailable"}.` +
    (meta.sourceUpdated ? ` Source file last modified ${meta.sourceUpdated}.` : "");
  restore();
}

function errorState() {
  failed = true;
  el("top").hidden=el("patterns").hidden=el("ranking").hidden=ui.pagination.hidden=true;
  el("message").textContent="Interactive data unavailable. The illustrated comparison above still works.";
  ui.status.textContent = "The published snapshot could not load. Reload the page or use the official source.";
  const retry = node("button","Reload");
  retry.addEventListener("click", () => location.reload());
  ui.results.replaceChildren(node("li"));
  ui.results.firstElementChild.append(retry);
}

function fresh() {
  unavailable=false;
  chosen=[];
  detailId="";
  search();
}
ui.q.addEventListener("input", () => {
  clearTimeout(timer);
  seq++;
  el("top").hidden=el("patterns").hidden=el("ranking").hidden=ui.pagination.hidden=true;
  ui.results.replaceChildren();
  timer = setTimeout(fresh,120);
});
for (const key of ["org","from","to","sort"]) ui[key].addEventListener("change",fresh);
function reset() {
  ui.q.value = ui.org.value = "";
  ui.from.value = "0";
  ui.to.value = String(meta.months.length-1);
  ui.sort.value = "popular";
}
for (const chip of document.querySelectorAll("[data-query]")) chip.addEventListener("click", () => {
  if (!meta) return;
  reset();
  ui.q.value=chip.dataset.query;
  fresh();
});
for (const chip of document.querySelectorAll("[data-rank]")) chip.addEventListener("click",()=>{
  if (!meta) return;
  reset();
  if (chip.dataset.rank==="latest") ui.from.value=ui.to.value;
  else ui.sort.value=chip.dataset.rank;
  focusAfter="patterns";
  fresh();
});
el("reset").onclick=()=>{if(meta){reset();fresh();}};
el("top").onclick=el("jump-ranking").onclick=()=>jump("ranking");
el("jump-results").onclick=()=>jump("results-title");
el("jump-search").onclick=()=>{el("filters").open=true;ui.q.focus();};
ui.previous.onclick=()=>{page--;focusAfter="results-title";search(false);};
ui.next.onclick=()=>{page++;focusAfter="results-title";search(false);};
ui.detail.addEventListener("close",()=>{detailId="";remember();});
window.addEventListener("hashchange",restore);
fetch("./examples.json").then(r=>r.json()).then(d=>d.examples.forEach(x=>labels.set(x.id,x.label))).catch(()=>{});
try {
  worker = new Worker(new URL("./worker.mjs", import.meta.url), {type:"module"});
  worker.addEventListener("error",errorState);
  worker.onmessage = ({data}) => {
    if (data.type === "metadata") configured(data.manifest);
    else if (data.type === "progress") ui.status.textContent = `Preparing search · ${nf.format(data.loaded)} packages loaded…`;
    else if (data.type === "error") errorState();
    else if (data.type === "results" && data.id === seq) {
      page = data.page;
      el("selection").textContent=[periodText(),ui.org.selectedOptions[0].textContent,ui.q.value.trim(),ranks[ui.sort.value]].filter(Boolean).join(" · ");
      ranking(data);
      if (!data.detail) detailId="";
      remember();
      if (data.detail) detail(data.detail);
      ui.results.replaceChildren(...data.rows.map(card));
      ui.status.textContent = Number(ui.from.value) > Number(ui.to.value) ? "Start month must come before end month." :
        data.total ? `${nf.format(data.total)} ${data.total === 1 ? "package" : "packages"} found` :
          "No packages match. Try a wider date range, shorter search, or fewer filters.";
      el("message").textContent=!data.total ? ui.status.textContent : (data.missing || unavailable) ? "A requested filter or record is unavailable. Check the displayed selection." : "";
      if (focusAfter && data.total) jump(focusAfter);
      focusAfter="";
      ui.pagination.hidden = data.pages <= 1;
      ui.page.textContent = `Page ${nf.format(page)} of ${nf.format(data.pages)}`;
      ui.previous.disabled = page <= 1;
      ui.next.disabled = page >= data.pages;
    }
  };
} catch { errorState(); }
