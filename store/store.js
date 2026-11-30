/* IR AI Store — Groq-powered shopping advice + illustrative, openly-licensed images.
   Product suggestions and colour/style advice come from the existing ir-ai function.
   Openverse supplies visual inspiration only; it is NOT a live shopping catalogue.
   No marketplace credentials, product catalogue, CSV import, or extra API key required. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
  const FUNCTION_NAME = "ir-ai";
  const OPENVERSE_API = "https://api.openverse.org/v1/images/";

  const byId = (id) => document.getElementById(id);
  const statusEl = byId("status");
  const button = byId("searchButton");
  const resultsEl = byId("productResults");
  const emptyEl = byId("emptyState");
  const countEl = byId("count");
  const analysisEl = byId("analysisBox");

  if (!window.supabase?.createClient) {
    status("Could not load the secure connection library. Refresh the page and try again.", true);
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  function status(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("error", isError);
  }

  function safeHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
      const url = new URL(value.trim());
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch { return ""; }
  }

  function textElement(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value == null ? "" : String(value);
    return node;
  }

  function cleanQuery(value) {
    return String(value || "")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);
  }

  async function findIllustration(query) {
    const q = cleanQuery(query);
    if (!q) return null;
    const url = new URL(OPENVERSE_API);
    url.searchParams.set("q", q);
    url.searchParams.set("page_size", "5");
    url.searchParams.set("license_type", "all-cc");
    url.searchParams.set("mature", "false");
    url.searchParams.set("filter_dead", "true");

    try {
      const response = await fetch(url.toString(), { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Image search returned ${response.status}`);
      const payload = await response.json();
      const rows = Array.isArray(payload.results) ? payload.results : [];
      const item = rows.find((row) => safeHttpUrl(row.thumbnail || row.url) && safeHttpUrl(row.foreign_landing_url));
      if (!item) return null;
      return {
        imageUrl: safeHttpUrl(item.thumbnail || item.url),
        sourceUrl: safeHttpUrl(item.foreign_landing_url),
        title: String(item.title || "Openly licensed image"),
        creator: String(item.creator || "Creator not listed"),
        license: String(item.license || "License details"),
        licenseUrl: safeHttpUrl(item.license_url),
        attribution: String(item.attribution || "")
      };
    } catch (error) {
      console.warn("IR AI image lookup skipped:", error);
      return null;
    }
  }

  function productImageQuery(product) {
    const name = product.name || product.title || "";
    const colour = product.color || product.colour || product.suggested_color || "";
    const style = product.style || "";
    const category = product.category || "";
    return [colour, style, name, category].filter(Boolean).join(" ");
  }

  function createProductCard(product, index, illustration) {
    const card = document.createElement("article");
    card.className = "product-card";

    const media = document.createElement("div");
    media.className = "product-media";
    if (illustration?.imageUrl) {
      const image = document.createElement("img");
      image.src = illustration.imageUrl;
      image.alt = illustration.title || `Visual inspiration for ${product.name || "this suggestion"}`;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => media.replaceChildren(textElement("span", "image-fallback", "IR")), { once: true });
      media.appendChild(image);
    } else {
      media.appendChild(textElement("span", "image-fallback", "IR"));
    }

    const content = document.createElement("div");
    content.className = "product-content";
    content.appendChild(textElement("div", "product-category", product.category || "AI SUGGESTION"));
    content.appendChild(textElement("h3", "product-title", product.name || product.title || `Suggestion ${index + 1}`));
    if (product.brand) content.appendChild(textElement("div", "product-brand", product.brand));
    if (product.description) content.appendChild(textElement("p", "product-description", product.description));

    const details = [
      product.color || product.colour || product.suggested_color ? `Colour idea: ${product.color || product.colour || product.suggested_color}` : "",
      product.style ? `Style: ${product.style}` : ""
    ].filter(Boolean).join(" · ");
    if (details) content.appendChild(textElement("p", "product-detail", details));
    const reason = product.match_reason || product.reason || "Suggested by IR AI based on your requirements.";
    content.appendChild(textElement("p", "match-reason", reason));

    const bottom = document.createElement("div");
    bottom.className = "product-bottom";
    bottom.appendChild(textElement("div", "price", "Explore this idea"));
    bottom.appendChild(textElement("div", "price-note", "Illustrative suggestion — not a verified product listing or price."));

    if (illustration?.sourceUrl) {
      const source = document.createElement("a");
      source.className = "product-action";
      source.href = illustration.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = "IMAGE SOURCE & CREDIT ↗";
      bottom.appendChild(source);
      const credit = textElement("p", "image-credit", `${illustration.title} · ${illustration.creator} · ${illustration.license}`);
      if (illustration.licenseUrl) {
        const licenseLink = document.createElement("a");
        licenseLink.href = illustration.licenseUrl;
        licenseLink.target = "_blank";
        licenseLink.rel = "noopener noreferrer";
        licenseLink.textContent = "View licence";
        credit.append(" · ", licenseLink);
      }
      bottom.appendChild(credit);
    } else {
      bottom.appendChild(textElement("div", "image-credit", "No suitable openly licensed illustration was found for this suggestion."));
    }

    content.appendChild(bottom);
    card.append(media, content);
    return card;
  }

  function normalizeSuggestions(data) {
    const source = Array.isArray(data?.products) ? data.products
      : Array.isArray(data?.recommendations) ? data.recommendations
      : Array.isArray(data?.suggestions) ? data.suggestions : [];
    return source.filter((item) => item && typeof item === "object").slice(0, 9);
  }

  async function renderSuggestions(suggestions, analysis) {
    resultsEl.replaceChildren();
    countEl.textContent = `${suggestions.length} IDEA${suggestions.length === 1 ? "" : "S"}`;
    emptyEl.classList.toggle("hidden", suggestions.length > 0);
    if (analysis) {
      analysisEl.textContent = String(analysis);
      analysisEl.classList.remove("hidden");
    } else {
      analysisEl.textContent = "";
      analysisEl.classList.add("hidden");
    }

    // Search illustrations concurrently, but keep the AI results even if images fail.
    const illustrations = await Promise.all(suggestions.map((item) => findIllustration(productImageQuery(item))));
    suggestions.forEach((item, index) => resultsEl.appendChild(createProductCard(item, index, illustrations[index])));
  }

  async function findProducts() {
    const requirements = (byId("needInput").value || "").trim();
    if (!requirements) {
      status("Please describe what you are looking for first.", true);
      byId("needInput").focus();
      return;
    }
    const budgetValue = (byId("budget").value || "").trim();
    const budget = budgetValue ? Number(budgetValue) : null;
    if (budgetValue && (!Number.isFinite(budget) || budget < 0)) {
      status("Please enter a valid maximum budget.", true);
      byId("budget").focus();
      return;
    }

    const brief = {
      requirements,
      category: byId("category").value || "any",
      max_budget: budget,
      priority: byId("priority").value || "balanced"
    };

    button.disabled = true;
    button.textContent = "✦  ANALYSING YOUR REQUIREMENTS...";
    status("IR AI is understanding your needs and preparing visual inspiration.");
    resultsEl.replaceChildren();
    analysisEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    countEl.textContent = "THINKING...";

    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.access_token) throw new Error("Please sign in to INTER RIVALRY first, then return to IR AI Store.");

      // Existing Groq-powered function remains the only AI shopping backend.
      const { data: aiData, error: aiError } = await client.functions.invoke(FUNCTION_NAME, { body: { brief } });
      if (aiError) {
        let message = aiError.message || "The AI request could not be completed.";
        if (aiError.context && typeof aiError.context.json === "function") {
          try { const detail = await aiError.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
        }
        throw new Error(message);
      }
      if (!aiData || aiData.success === false) throw new Error(aiData?.error || "IR AI could not prepare recommendations.");

      const suggestions = normalizeSuggestions(aiData);
      await renderSuggestions(suggestions, aiData.analysis || aiData.explanation || "");
      if (suggestions.length) {
        status("Your AI suggestions are ready. Images are visual inspiration from openly licensed sources, not verified shop listings.");
      } else {
        status("IR AI responded, but no suggestion cards were returned. Try describing the item, use, style or occasion in more detail.", true);
      }
    } catch (error) {
      console.error("IR AI Store error:", error);
      resultsEl.replaceChildren();
      renderSuggestions([], "");
      status(error.message || "Something went wrong. Please try again.", true);
      countEl.textContent = "0 IDEAS";
    } finally {
      button.disabled = false;
      button.textContent = "✦  FIND MY IDEAS  ↗";
    }
  }

  button?.addEventListener("click", findProducts);
  byId("needInput")?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") findProducts();
  });
})();
