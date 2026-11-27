import { FALLBACK_LANGUAGES } from "./languages.mjs";
import { styles } from "./workflow.mjs";

const tableMarkup = `
  <header class="wa-top"><div><strong>Write<span>Alt</span></strong><span class="wa-platform"></span><h1>Image library</h1></div><button data-action="refresh" title="Refresh images" aria-label="Refresh images">&#8635;</button></header>
  <div class="wa-grid">
    <div class="wa-list">
      <form class="wa-search"><input type="search" aria-label="Search images" placeholder="Search images" maxlength="100"><button type="submit">Search</button></form>
      <div class="wa-filters" role="group" aria-label="Filter this page"><button data-filter="all">All images</button><button data-filter="missing">Missing alt</button><button data-filter="has">Has alt</button></div>
      <div class="wa-error" role="alert" hidden></div>
      <table><thead><tr><th><input data-action="check" type="checkbox" aria-label="Select visible eligible images"></th><th scope="col">Image</th><th scope="col">Alt text</th><th scope="col" class="wa-size">Size</th></tr></thead><tbody></tbody></table>
      <p class="wa-empty" hidden>No images match this view.</p>
      <footer class="wa-paging"><span></span><div><button data-action="previous">Previous</button><button data-action="next">Next</button></div></footer>
    </div>
    <aside>
      <details open><summary>Settings</summary>
        <div class="wa-fields wa-alt">
          <label>Language<select name="language"></select></label>
          <label>Writing style<select name="style"></select></label>
          <label>SEO keywords<input type="text" name="keywords" placeholder="Optional" maxlength="180"></label>
        </div>
      </details>
      <p class="wa-unavailable" hidden role="status"></p>
      <div class="wa-actions">
        <p class="wa-selected">0 selected</p>
        <button class="wa-primary" data-action="selected">Generate for selected</button>
        <button data-action="page">Fill missing on page</button>
        <button data-action="stop" hidden>Stop after current image</button>
        <progress hidden max="1" value="0"></progress>
        <p class="wa-status" role="status" aria-live="polite"></p>
      </div>
    </aside>
  </div>`;

const rowMarkup = `<tr><td><input type="checkbox"></td><td><div class="wa-image"><img width="56" height="46" alt="" loading="lazy"><div><strong></strong><small></small><span class="wa-badge"></span></div></div></td><td><p class="wa-description"></p><small class="wa-result"></small><button class="wa-row" type="button"></button></td><td class="wa-size"></td></tr>`;
const modeMarkup = `<nav class="wa-modes" aria-label="WriteAlt tools"><button data-mode="alt" aria-pressed="true">Alt text</button><button data-mode="optimize" aria-pressed="false">Image optimization</button></nav>`;
const optimizationMarkup = `<div class="wa-fields wa-opt" hidden>
  <label>Output format<select name="format"></select></label>
  <div><div class="wa-quality"><span>Compression quality</span><output>82</output></div><input type="range" name="quality" min="45" max="95" value="82" aria-label="Compression quality"></div>
</div>`;
const formats = { original: "Original format", webp: "WebP", avif: "AVIF" };
const filterLabel = { all: "All images", missing: "Missing alt", has: "Has alt" };
const sizeOf = (n) => n > 0 ? n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB` : "";

function safeImage(url) {
  return typeof url === "string" && (/^https:\/\//i.test(url) || /^\/(?!\/)[^\\]*$/.test(url));
}

export function mountLibrary(root, { request, platform }) {
  root.classList.add("wa-cms");
  root.innerHTML = tableMarkup;
  const $ = (selector) => root.querySelector(selector);
  const buttons = (attr) => [...root.querySelectorAll(`[data-${attr}]`)];
  const action = (name) => $(`[data-action="${name}"]`);
  const input = (name) => $(`[name="${name}"]`);
  const template = document.createElement("template");
  template.innerHTML = rowMarkup;
  const selected = new Set();
  const results = new Map();
  let page = 1, search = "", filter = "all", mode = "alt", more = false, items = [], supported = [], ready = false, busy = false, loading = false, stopped = false, disposed = false;
  let progress = 0;
  $(".wa-platform").textContent = platform;
  if (matchMedia("(max-width: 700px)").matches) $("details").open = false;
  input("language").replaceChildren(...FALLBACK_LANGUAGES.map(({name,code}) => new Option(name, code, false, code === "en")));
  input("style").replaceChildren(...styles.map(([id,label]) => new Option(label, id, false, id === 2)));

  const missing = (item) => !item.alt?.trim();
  const eligible = (item) => mode === "alt" ? item.hasAltField : item.canOptimize;
  const visible = () => items.filter((item) => filter === "all" || (filter === "missing" ? missing(item) : !missing(item)));
  const pageTargets = () => items.filter((item) => eligible(item) && (mode !== "alt" || missing(item)));
  const enabled = () => mode === "alt" ? ready : supported.length > 0;
  const error = (message = "") => { $(".wa-error").hidden = !message; $(".wa-error").textContent = message; };

  function controls() {
    const disabled = busy || loading;
    for (const node of root.querySelectorAll(".wa-search input,.wa-search button,.wa-filters button,.wa-modes button,.wa-fields input,.wa-fields select")) node.disabled = disabled;
    action("refresh").disabled = disabled;
    action("previous").disabled = disabled || page < 2;
    action("next").disabled = disabled || !more;
    action("selected").disabled = disabled || !enabled() || !selected.size;
    action("page").disabled = disabled || !enabled() || !pageTargets().length;
    action("stop").hidden = !busy;
    action("stop").disabled = stopped;
    const rows = visible().filter(eligible);
    const marked = rows.filter((item) => selected.has(item.id)).length;
    action("check").checked = rows.length > 0 && marked === rows.length;
    action("check").indeterminate = marked > 0 && marked < rows.length;
    action("check").disabled = disabled || !rows.length;
    const regenerating = mode === "alt" ? items.filter((item) => selected.has(item.id) && !missing(item)).length : 0;
    $(".wa-selected").textContent = `${selected.size} selected${regenerating ? ` · ${regenerating} to regenerate` : ""}`;
    action("selected").textContent = mode === "optimize" ? "Optimize selected" : regenerating > 0 && regenerating === selected.size ? "Regenerate selected" : "Generate for selected";
    action("page").textContent = mode === "alt" ? "Fill missing on page" : "Optimize this page";
  }

  function render() {
    if (disposed) return;
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.focus : undefined;
    const rows = visible();
    $("tbody").replaceChildren(...rows.map((item) => {
      const row = template.content.firstElementChild.cloneNode(true);
      const checkbox = row.querySelector("input");
      const button = row.querySelector("button");
      const badge = row.querySelector(".wa-badge");
      const result = results.get(item.id);
      const missingAlt = missing(item);
      const label = mode === "optimize" ? "Optimize image" : missingAlt ? "Generate alt text" : "Regenerate alt text";
      checkbox.setAttribute("aria-label", `Select ${item.name}`);
      checkbox.dataset.focus = `select-${item.id}`;
      checkbox.checked = selected.has(item.id);
      checkbox.disabled = loading || busy || !eligible(item);
      checkbox.onchange = () => { checkbox.checked ? selected.add(item.id) : selected.delete(item.id); controls(); };
      const img = row.querySelector("img");
      if (safeImage(item.url)) img.src = item.url;
      else img.classList.add("wa-no-image");
      row.querySelector("strong").textContent = item.name;
      row.querySelector(".wa-image small").textContent = item.context || "";
      badge.dataset.kind = result?.status || (!item.hasAltField ? "skipped" : missingAlt ? "missing" : "saved");
      badge.textContent = result?.status === "running" ? "Working" : result?.status === "saved" ? "Saved" : result?.status === "check" ? "Check result" : result?.status === "skipped" ? "Skipped" : !item.hasAltField ? "No writable alt field" : missingAlt ? "Missing alt" : "Has alt";
      row.querySelector(".wa-description").textContent = item.alt || "";
      row.querySelector(".wa-result").textContent = result?.message || "";
      row.querySelector(".wa-size").textContent = sizeOf(item.bytes);
      button.hidden = !eligible(item);
      button.disabled = loading || busy || !enabled();
      button.dataset.focus = `action-${item.id}`;
      button.textContent = label;
      button.setAttribute("aria-label", `${label} for ${item.name}`);
      button.onclick = () => void run([item], true);
      return row;
    }));
    if (focused) [...root.querySelectorAll("[data-focus]")].find((element) => element.dataset.focus === focused)?.focus();
    $(".wa-empty").hidden = rows.length > 0;
    $(".wa-empty").textContent = loading ? "Loading images..." : "No images match this view.";
    $(".wa-paging span").textContent = `Page ${page} · ${items.length} images`;
    const countMissing = items.filter(missing).length;
    for (const button of buttons("filter")) {
      const name = button.dataset.filter;
      button.textContent = `${filterLabel[name]} ${name === "all" ? items.length : name === "missing" ? countMissing : items.length - countMissing}`;
      button.setAttribute("aria-pressed", String(name === filter));
    }
    for (const button of buttons("mode")) button.setAttribute("aria-pressed", String(mode === button.dataset.mode));
    $(".wa-alt").hidden = mode !== "alt";
    if ($(".wa-opt")) $(".wa-opt").hidden = mode !== "optimize";
    $(".wa-unavailable").hidden = mode !== "alt" || ready || loading;
    $(".wa-unavailable").textContent = "WriteAlt generation is not configured.";
    controls();
  }

  async function load(nextPage, nextSearch) {
    if (busy || loading) return;
    loading = true;
    render();
    try {
      const data = await request("list", { page: nextPage, search: nextSearch });
      if (disposed) return;
      items = data.items;
      ready = data.ready === true;
      more = data.more === true;
      supported = Array.isArray(data.formats) ? data.formats.filter((name) => Object.hasOwn(formats, name)) : [];
      if (supported.length) {
        if (!$(".wa-modes")) {
          $(".wa-top").insertAdjacentHTML("afterend", modeMarkup);
          $(".wa-alt").insertAdjacentHTML("afterend", optimizationMarkup);
        }
        const selectedFormat = input("format").value;
        input("format").replaceChildren(...supported.map((name) => new Option(formats[name], name, false, name === selectedFormat)));
      } else {
        mode = "alt";
        $(".wa-modes")?.remove();
        $(".wa-opt")?.remove();
      }
      page = nextPage;
      search = nextSearch;
      selected.clear();
      results.clear();
      error();
    } catch (err) { if (!disposed) error(err.message); }
    finally { loading = false; render(); }
  }

  async function run(targets, explicit = false) {
    if (busy || loading || !targets.length || !enabled()) return;
    busy = true;
    stopped = false;
    progress = 0;
    let saved = 0, skipped = 0, failed = 0;
    const meter = $("progress");
    meter.hidden = false;
    meter.max = targets.length;
    meter.value = 0;
    const prefs = mode === "alt"
      ? { language: input("language").value, style: Number(input("style").value), keywords: input("keywords").value }
      : { format: input("format").value, quality: Number(input("quality").value) };
    error();
    for (const item of targets) {
      if (disposed || stopped) break;
      $(".wa-status").textContent = `Processing ${progress + 1} of ${targets.length}...`;
      results.set(item.id, { status: "running" });
      render();
      try {
        const result = await request(mode, { ...prefs, id: item.id, revision: item.revision, replaceExisting: mode === "alt" && explicit && !missing(item) });
        if (disposed) return;
        results.set(item.id, result);
        if (result.asset) Object.assign(item, result.asset);
        if (result.status === "saved") saved++;
        else if (result.status === "skipped") skipped++;
        else failed++;
      } catch (err) {
        if (disposed) return;
        results.set(item.id, {status: "check", message: err.message});
        failed++;
        if (/API key|credits|could not reach/i.test(err.message || "")) stopped = true;
      }
      selected.delete(item.id);
      meter.value = ++progress;
    }
    if (disposed) return;
    busy = false;
    $(".wa-status").textContent = `${saved} saved · ${skipped} skipped · ${failed} to review${stopped ? " · Stopped" : ""}`;
    render();
  }

  $(".wa-search").onsubmit = (event) => { event.preventDefault(); void load(1, $(".wa-search input").value.trim()); };
  action("refresh").onclick = () => void load(page, search);
  action("previous").onclick = () => void load(page - 1, search);
  action("next").onclick = () => void load(page + 1, search);
  action("selected").onclick = () => void run(items.filter((item) => selected.has(item.id) && eligible(item)), true);
  action("page").onclick = () => void run(pageTargets());
  action("stop").onclick = () => { stopped = true; controls(); };
  action("check").onchange = () => {
    for (const item of visible().filter(eligible)) action("check").checked ? selected.add(item.id) : selected.delete(item.id);
    render();
  };
  for (const button of buttons("filter")) button.onclick = () => { filter = button.dataset.filter; render(); };
  root.onclick = (event) => {
    const next = event.target.closest("button[data-mode]")?.dataset.mode;
    if (!next || mode === next || busy || loading || !supported.length) return;
    mode = next;
    selected.clear();
    results.clear();
    $("progress").hidden = true;
    $(".wa-status").textContent = "";
    error();
    render();
  };
  root.oninput = (event) => { if (event.target === input("quality")) $(".wa-quality output").textContent = event.target.value; };
  void load(1, "");
  return () => { disposed = true; root.onclick = null; root.oninput = null; root.replaceChildren(); };
}
