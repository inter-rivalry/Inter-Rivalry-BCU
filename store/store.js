/* IR AI Store — Groq-powered shopping advice + Pixabay visual inspiration.
   Product suggestions and colour/style advice come from the existing ir-ai function.
   Pixabay images are temporary visual inspiration, NOT verified product listings.
   Pixabay API calls stay server-side in the ir-pixabay-search Edge Function. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
  const FUNCTION_NAME = "ir-ai";
  const PIXABAY_FUNCTION_NAME = "ir-pixabay-search";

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

  function pixabayCategoryFor(product) {
    const raw = String(product?.category || byId("category")?.value || "").toLowerCase();
    const map = {
      fashion: "fashion",
      footwear: "fashion",
      accessories: "fashion",
      beauty: "fashion",
      electronics: "computer",
      "home & living": "buildings",
      "sports & fitness": "sports",
      books: "education",
      education: "education",
      sports: "sports",
      food: "food",
      travel: "travel",
      business: "business",
      computer: "computer",
      nature: "nature",
      people: "people"
    };
    return map[raw] || "";
  }

  async function findIllustration(query, product) {
    const q = cleanQuery(query);
    if (!q) return null;

    try {
      const { data, error } = await client.functions.invoke(PIXABAY_FUNCTION_NAME, {
        body: {
          query: q,
          category: pixabayCategoryFor(product),
          per_page: 6,
          page: 1
        }
      });
      if (error) {
        let message = error.message || "Pixabay image search failed.";
        if (error.context && typeof error.context.json === "function") {
          try { const detail = await error.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
        }
        throw new Error(message);
      }
      if (!data || data.success !== true || !Array.isArray(data.images)) return null;

      const item = data.images.find((row) => safeHttpUrl(row.image_url) && safeHttpUrl(row.source_url));
      if (!item) return null;
      return {
        imageUrl: safeHttpUrl(item.image_url),
        sourceUrl: safeHttpUrl(item.source_url),
        title: String(item.title || "Pixabay image"),
        creator: String(item.creator || "Pixabay contributor"),
        source: "Pixabay",
        attribution: String(data.attribution || "Images provided by Pixabay"),
        cached: data.cached === true
      };
    } catch (error) {
      console.warn("IR AI Pixabay lookup skipped:", error);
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

  const detailsModal = byId("detailsModal");
  const detailsBody = byId("detailsBody");
  const detailsClose = byId("detailsClose");
  let lastDetailsTrigger = null;

  function openProductDetails(product, illustration, trigger) {
    lastDetailsTrigger = trigger || null;
    detailsBody.replaceChildren();

    const category = product.category || "AI SUGGESTION";
    const title = product.name || product.title || "IR AI suggestion";
    detailsBody.appendChild(textElement("div", "product-category", category));
    detailsBody.appendChild(textElement("h2", "", title));

    if (illustration?.imageUrl) {
      const image = document.createElement("img");
      image.className = "details-image";
      image.src = illustration.imageUrl;
      image.alt = illustration.title || `Visual inspiration for ${title}`;
      image.referrerPolicy = "no-referrer";
      detailsBody.appendChild(image);
    }

    if (product.brand) detailsBody.appendChild(textElement("p", "product-brand", product.brand));
    if (product.description) detailsBody.appendChild(textElement("p", "details-description", product.description));

    const meta = document.createElement("div");
    meta.className = "details-meta";
    const colour = product.color || product.colour || product.suggested_color;
    if (colour) meta.appendChild(textElement("div", "", `Colour suggestion: ${colour}`));
    if (product.style) meta.appendChild(textElement("div", "", `Style: ${product.style}`));
    const reason = product.match_reason || product.reason;
    if (reason) meta.appendChild(textElement("div", "", `Why IR AI suggested it: ${reason}`));
    if (product.features) {
      const features = Array.isArray(product.features) ? product.features.join(" · ") : String(product.features);
      if (features) meta.appendChild(textElement("div", "", `Features: ${features}`));
    }
    if (meta.childElementCount) detailsBody.appendChild(meta);

    // Only show a price and direct Buy Now CTA for a product explicitly marked
    // as a verified listing with a valid product URL. AI-generated estimates
    // and Pixabay inspiration are not treated as real listings.
    const verifiedUrl = product.is_verified_listing === true
      ? safeHttpUrl(product.product_url || product.buy_url || product.url)
      : "";
    const numericPrice = Number(product.price);
    const hasVerifiedPrice = verifiedUrl && product.price != null && product.price !== "" && Number.isFinite(numericPrice) && numericPrice >= 0;

    if (hasVerifiedPrice) {
      detailsBody.appendChild(textElement("div", "price", `₹${numericPrice.toLocaleString("en-IN")}`));
    }

    if (verifiedUrl) {
      const buy = document.createElement("a");
      buy.className = "details-buy";
      buy.href = verifiedUrl;
      buy.target = "_blank";
      buy.rel = "noopener noreferrer";
      buy.textContent = "BUY NOW ↗";
      detailsBody.appendChild(buy);
      if (!hasVerifiedPrice) detailsBody.appendChild(textElement("p", "details-note", "Open the seller page to check the current price and availability."));
    } else {
      const searchUrl = `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(title + (colour ? ` ${colour}` : ""))}`;
      const explore = document.createElement("a");
      explore.className = "details-buy";
      explore.href = searchUrl;
      explore.target = "_blank";
      explore.rel = "noopener noreferrer";
      explore.textContent = "FIND BUYING OPTIONS ↗";
      detailsBody.appendChild(explore);
      detailsBody.appendChild(textElement("p", "details-note", "This is an AI idea with an illustrative image, not a verified store listing. Compare the seller, exact item, price and availability before buying."));
    }

    if (illustration?.sourceUrl) {
      const credit = textElement("p", "image-credit", `${illustration.attribution || "Images provided by Pixabay"} · by ${illustration.creator} via Pixabay`);
      const source = document.createElement("a");
      source.href = illustration.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = "View image on Pixabay";
      credit.append(" · ", source);
      detailsBody.appendChild(credit);
    }

    detailsModal.classList.add("open");
    detailsModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    detailsClose.focus();
  }

  function closeProductDetails() {
    detailsModal.classList.remove("open");
    detailsModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    lastDetailsTrigger?.focus();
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

    let imageCredit = null;
    if (illustration?.sourceUrl) {
      imageCredit = document.createElement("div");
      imageCredit.className = "image-credit";
      const label = document.createElement("span");
      label.textContent = "Image: Pixabay · ";
      const source = document.createElement("a");
      source.href = illustration.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = illustration.creator || "Contributor";
      imageCredit.append(label, source);
    }

    const content = document.createElement("div");
    content.className = "product-content";
    content.appendChild(textElement("div", "product-category", product.category || "AI SUGGESTION"));
    content.appendChild(textElement("h3", "product-title", product.name || product.title || `Suggestion ${index + 1}`));

    const shortText = product.short_description || product.tagline || product.match_reason || product.reason || "An idea selected by IR AI for your requirements.";
    content.appendChild(textElement("p", "product-description", shortText));

    const view = document.createElement("button");
    view.type = "button";
    view.className = "details-button";
    view.textContent = "VIEW DETAILS  ↗";
    view.addEventListener("click", () => openProductDetails(product, illustration, view));
    content.appendChild(view);

    if (imageCredit) card.append(media, imageCredit, content);
    else card.append(media, content);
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

    // Search Pixabay concurrently, but keep the AI suggestions even if image search fails.
    // Pixabay search-result image URLs are temporary; persistent image hosting will use
    // our own Supabase catalogue/storage phase rather than permanent hotlinking.
    const illustrations = await Promise.all(suggestions.map((item) => findIllustration(productImageQuery(item), item)));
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
        status("Your AI suggestions are ready. Pixabay images are visual inspiration, not verified shop listings.");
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

  detailsClose?.addEventListener("click", closeProductDetails);
  detailsModal?.addEventListener("click", (event) => {
    if (event.target === detailsModal) closeProductDetails();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && detailsModal?.classList.contains("open")) closeProductDetails();
  });

  button?.addEventListener("click", findProducts);
  byId("needInput")?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") findProducts();
  });
})();
