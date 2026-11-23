(() => {
  const selector = "input,textarea,select";
  const eligible = field => field.matches(selector) &&
    (!(field instanceof HTMLInputElement) || ["text", "email", "tel", "number"].includes(field.type));
  const prefix = "rule:" + location.origin + "/";
  const rules = new Map();
  const applied = new WeakMap();
  let clicked;

  function labelText(label) {
    // A wrapping label can contain a select or a textarea with its own text.
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        return node.matches("input,textarea,select,script,style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
    });
    const parts = [];
    while (walker.nextNode()) parts.push(walker.currentNode.textContent);
    return parts.join(" ").trim();
  }

  function signals(field) {
    const refs = (field.getAttribute("aria-labelledby") || "").split(/\s+/)
      .map(id => id && document.getElementById(id)).filter(Boolean);
    const labels = [refs.map(labelText).join(" "), field.getAttribute("aria-label"),
      ...Array.from(field.labels || [], labelText), field.getAttribute("placeholder")].map(normalize).filter(Boolean);
    const id = field.id, name = field.getAttribute("name") || "";
    const form = field.form;
    const key = (labels.length || id || name) ? prefix + JSON.stringify([
      form?.id || form?.getAttribute("name") || "", field.localName, name, id, labels
    ]) : null;
    return { labels, id, name, key };
  }

  function infer({ labels, id, name }) {
    // An unknown visible description can distinguish e.g. a recipient or gift card.
    const candidates = labels.length ? labels : [name, id].map(normalize);
    const matches = new Set(candidates.map(value => aliases.get(value)).filter(Boolean));
    return matches.size === 1 ? matches.values().next().value : null;
  }

  function update(field) {
    const previous = applied.get(field);
    const current = field.getAttribute("autocomplete");
    const owned = previous && current === previous.token;
    if (!owned) applied.delete(field);
    if (!owned && current && current.trim().toLowerCase() !== "on") return;
    const formOff = field.form?.getAttribute("autocomplete")?.toLowerCase() === "off";
    const original = owned ? previous.original : current;
    let token;
    if (eligible(field) && !(formOff && !original) && !field.matches(":disabled") &&
        !field.readOnly && !field.closest("[hidden],[inert]")) {
      const data = signals(field);
      token = rules.get(data.key) ?? infer(data);
      if (token === "ignore") token = null;
      if (token === "country-name" && field instanceof HTMLSelectElement &&
          Array.from(field.options).some(option => /^[A-Z]{2}$/.test(option.value))) token = "country";
    }
    if (token && token !== current) {
      applied.set(field, { token, original });
      field.setAttribute("autocomplete", token);
    } else if (!token && owned) {
      if (previous.original === null) field.removeAttribute("autocomplete");
      else field.setAttribute("autocomplete", previous.original);
      applied.delete(field);
    }
  }

  let fieldCount = { visible: 0, total: 0 };
  let framesChanged = false;
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      let total = 0;
      let visible = 0;
      for (const field of document.querySelectorAll(selector)) {
        update(field);
        if (!applied.has(field)) continue;
        total++;
        if (field.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
            field.offsetWidth && field.offsetHeight && window.innerWidth && window.innerHeight) visible++;
      }
      if (total !== fieldCount.total || visible !== fieldCount.visible || framesChanged) {
        fieldCount = { visible, total };
        framesChanged = false;
        chrome.runtime.sendMessage({ badgeChanged: true }).catch(() => {});
      }
    }, 0);
  }

  new MutationObserver(records => {
    // Removing a frame also removes its contribution, even if our own count is stable.
    framesChanged ||= records.some(record => Array.from(record.removedNodes).some(node =>
      node.nodeType === Node.ELEMENT_NODE && (node.matches("iframe,frame") || node.querySelector("iframe,frame"))));
    if (framesChanged) schedule();
    for (const record of records) {
      if (record.type === "attributes" && record.attributeName === "autocomplete" &&
          applied.get(record.target)?.token === record.target.getAttribute("autocomplete")) continue;
      // Ignore unrelated animations, counters and layout changes on long-lived pages.
      const target = record.target.nodeType === Node.TEXT_NODE ? record.target.parentElement : record.target;
      if (target instanceof Element && (target.matches(selector + ",form,fieldset,option") ||
          target.closest("label,[id]") && document.querySelector("[aria-labelledby]") ||
          target.closest("label"))) { schedule(); break; }
      if (record.type === "attributes" && target.querySelector?.(selector)) { schedule(); break; }
      const relevant = selector + ",label,option,[id]";
      if ([...record.addedNodes, ...record.removedNodes].some(node =>
          node.nodeType === Node.ELEMENT_NODE && (node.matches(relevant) || node.querySelector(relevant)))) {
        schedule();
        break;
      }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ["autocomplete", "for", "type", "id", "name", "aria-label", "aria-labelledby",
      "placeholder", "disabled", "readonly", "hidden", "inert", "form", "class", "style", "open"] });

  for (const event of ["change", "toggle", "transitionend", "animationend", "load"]) {
    document.addEventListener(event, schedule, true);
  }
  window.addEventListener("resize", schedule);

  document.addEventListener("contextmenu", event => {
    clicked = event.isTrusted && event.target instanceof Element && eligible(event.target) ? event.target : null;
  }, true);

  chrome.runtime.onMessage.addListener(({ choice, getFieldCount }, sender, respond) => {
    if (getFieldCount) {
      respond(fieldCount);
      return;
    }
    if (!clicked?.isConnected || !(Object.hasOwn(fieldNames, choice) || ["ignore", "forget"].includes(choice))) return;
    const { key } = signals(clicked);
    if (!key) return;
    if (choice === "forget") chrome.storage.local.remove(key);
    else chrome.storage.local.set({ [key]: choice });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith(prefix)) continue;
      if (change.newValue === undefined) rules.delete(key);
      else rules.set(key, change.newValue);
    }
    schedule();
  });
  chrome.storage.local.get(null).then(entries => {
    for (const [key, value] of Object.entries(entries)) if (key.startsWith(prefix)) rules.set(key, value);
    schedule();
  });
  schedule();
})();
