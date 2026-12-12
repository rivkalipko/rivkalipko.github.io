(() => {
  const root = document.documentElement;
  const themeButton = document.querySelector("#theme-toggle");
  const dialog = document.querySelector("#search-dialog");
  const openButton = document.querySelector("#search-open");
  const input = document.querySelector("#search-input");
  const results = document.querySelector("#search-results");
  let index = null;

  function syncTheme() {
    const dark = root.dataset.theme === "dark";
    themeButton?.setAttribute("aria-label", dark ? "Use light theme" : "Use dark theme");
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--bg").trim();
  }

  if (document.querySelector("#games")) {
    const homeLink = document.querySelector('.main-nav a[href="/"]');
    const gamesLink = document.querySelector('.main-nav a[href="/#games"]');
    function syncSection() {
      const atGames = location.hash === "#games";
      (atGames ? homeLink : gamesLink).removeAttribute("aria-current");
      (atGames ? gamesLink : homeLink).setAttribute("aria-current", atGames ? "location" : "page");
    }
    syncSection();
    addEventListener("hashchange", syncSection);
  }

  themeButton?.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* private mode */ }
    syncTheme();
  });
  syncTheme();

  async function loadIndex() {
    if (!index) index = await fetch("/search.json").then((response) => response.json());
    return index;
  }

  function escapeHtml(value) {
    const element = document.createElement("span");
    element.textContent = value;
    return element.innerHTML;
  }

  async function runSearch(query) {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      results.innerHTML = '<p class="search-hint">Search all articles by title, topic, or text.</p>';
      return;
    }
    let records;
    try {
      records = await loadIndex();
    } catch {
      results.innerHTML = '<p class="search-hint">Couldn’t load the articles. Please try again.</p>';
      return;
    }
    if (input.value.trim().toLowerCase() !== normalized) return;
    const terms = normalized.split(/\s+/);
    const matches = records.filter((record) => {
      const haystack = `${record.title} ${record.categories.join(" ")} ${record.excerpt} ${record.text}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    }).slice(0, 12);
    results.innerHTML = matches.length ? matches.map((record) => `
      <a class="search-result" href="${record.url}">
        <span>${escapeHtml(record.title)}</span>
        <small>${escapeHtml(record.categories.join(" · "))} · ${escapeHtml(record.date)}</small>
      </a>`).join("") : '<p class="search-hint">No articles matched that search.</p>';
  }

  openButton?.addEventListener("click", () => {
    dialog.showModal();
    input.focus();
    runSearch(input.value);
  });
  input?.addEventListener("input", () => runSearch(input.value));
  input?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  function setUpBlogStream() {
    const list = document.querySelector("[data-infinite-list]");
    if (!list) return;
    const cards = [...list.querySelectorAll(".post-card")];
    const buttons = [...document.querySelectorAll("[data-category-filter]")];
    const loadButton = document.querySelector("[data-load-more]");
    const sentinel = document.querySelector("[data-scroll-sentinel]");
    const batchSize = 9;
    let visibleLimit = batchSize;
    let activeCategory = "all";

    const matchesFilter = (card) => activeCategory === "all" || card.dataset.categories.split(/\s+/).includes(activeCategory);

    function render() {
      const matching = cards.filter(matchesFilter);
      cards.forEach((card) => { card.hidden = true; });
      matching.slice(0, visibleLimit).forEach((card) => { card.hidden = false; });
      buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.categoryFilter === activeCategory)));
      const shown = Math.min(visibleLimit, matching.length);
      if (loadButton) loadButton.hidden = shown >= matching.length;
      if (sentinel) sentinel.hidden = shown >= matching.length;
    }

    function revealMore() {
      const remaining = cards.filter(matchesFilter).length - visibleLimit;
      if (remaining <= 0) return;
      visibleLimit += batchSize;
      render();
    }

    function chooseCategory(category, updateHistory = true) {
      activeCategory = buttons.some((button) => button.dataset.categoryFilter === category) ? category : "all";
      visibleLimit = batchSize;
      if (updateHistory) {
        const url = new URL(location.href);
        if (activeCategory === "all") url.searchParams.delete("category");
        else url.searchParams.set("category", activeCategory);
        history.replaceState({}, "", url);
      }
      render();
    }

    // Switching categories deep in the list would otherwise leave the reader
    // stranded partway down a much shorter list.
    function scrollListIntoView() {
      const filterBar = document.querySelector(".category-filters");
      if (!filterBar) return;
      const headerOffset = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--header-height"), 10) || 64;
      const listTop = list.getBoundingClientRect().top + window.scrollY;
      const target = listTop - filterBar.offsetHeight - headerOffset;
      if (window.scrollY > target) window.scrollTo({ top: target, behavior: "auto" });
    }

    buttons.forEach((button) => button.addEventListener("click", () => {
      chooseCategory(button.dataset.categoryFilter);
      scrollListIntoView();
    }));
    loadButton?.addEventListener("click", revealMore);
    addEventListener("popstate", () => chooseCategory(new URLSearchParams(location.search).get("category") || "all", false));

    if ("IntersectionObserver" in window && sentinel) {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) revealMore();
      }, { rootMargin: "600px 0px" });
      observer.observe(sentinel);
    }

    chooseCategory(new URLSearchParams(location.search).get("category") || "all", false);
  }

  function setUpSubscription() {
    const form = document.querySelector("[data-subscribe-form]");
    if (!form) return;
    const status = form.querySelector("[data-subscribe-status]");
    const button = form.querySelector("button[type=submit]");

    // Without JS the form posts normally and the endpoint redirects back here.
    const outcome = new URLSearchParams(location.search).get("subscribed");
    if (outcome && status) {
      status.textContent = outcome === "1"
        ? "Thanks — you’re on the list."
        : "That didn’t work. Please try again.";
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (status) status.textContent = "Subscribing…";
      if (button) button.disabled = true;
      try {
        const response = await fetch(form.action, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            email: form.elements.email.value,
            website: form.elements.website.value
          })
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.ok) {
          form.reset();
          if (status) status.textContent = "Thanks — you’re on the list.";
        } else if (status) {
          status.textContent = result.error || "That didn’t work. Please try again.";
        }
      } catch {
        if (status) status.textContent = "Couldn’t reach the server. Please try again in a moment.";
      }
      if (button) button.disabled = false;
    });
  }

  if (window.renderMathInElement) {
    document.querySelectorAll(".prose").forEach((element) => window.renderMathInElement(element, {
      delimiters: [
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false }
      ],
      throwOnError: false
    }));
  }

  for (const chart of document.querySelectorAll(".call-chart")) {
    const subsets = JSON.parse(chart.dataset.subsets);
    const [filter, units] = chart.querySelectorAll(".call-options");
    const active = group => [...group.children].findIndex(button => button.getAttribute("aria-pressed") === "true");
    const rows = chart.querySelectorAll(".call-row");
    chart.querySelector(".call-controls").hidden = false;
    chart.addEventListener("click", event => {
      const selected = event.target.closest(".call-options button");
      if (!selected) return;
      for (const button of selected.parentElement.children) {
        button.setAttribute("aria-pressed", String(button === selected));
      }
      const data = subsets[active(filter)];
      const counts = active(units) === 1;
      const max = Math.max(...data.map(row => row[0]));
      rows.forEach((row, index) => {
        const [n, full, side] = data[index];
        row.querySelector(".call-label span").textContent = n + " clips";
        row.querySelectorAll(".call-bar").forEach((bar, j) => {
          const v = j ? side : full;
          const percent = (100 * v / n).toFixed(1) + "%";
          bar.querySelector("i").style.width = (100 * v / (counts ? max : n)) + "%";
          bar.querySelector("b").textContent = counts ? String(v) : percent;
          bar.setAttribute("aria-label", (j ? "Correct side" : "Full call correct") + ": " + v + " of " + n + " (" + percent + ")");
        });
      });
    });
  }

  setUpBlogStream();
  setUpSubscription();

  const params = new URLSearchParams(location.search);
  const legacyGlossary = params.get("glossary");
  if (legacyGlossary && location.pathname === "/") {
    location.replace(`/glossary/${encodeURIComponent(legacyGlossary)}/`);
    return;
  }
  const legacySearch = params.get("s");
  if (legacySearch && dialog) {
    dialog.showModal();
    input.value = legacySearch;
    runSearch(legacySearch);
  }
})();
