/* IR AI Store — AI discovery + verified IR product catalogue.
   AI explains what may fit. Only catalogue rows provide product photos, prices and links.
   No marketplace names are exposed in the storefront; no product data is fabricated. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
  const FUNCTION_NAME = "ir-ai";
  const PRODUCT_SEARCH_FUNCTION = "ir-product-search";
  const CATALOG_TABLE = "ir_products";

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

  function formatPrice(product) {
    const price = Number(product.price);
    if (Number.isFinite(price) && price > 0) {
      return { value: `₹${price.toLocaleString("en-IN")}`, note: "Catalogue price — verify before purchase" };
    }
    return { value: "Price unavailable", note: "Check the product page for current pricing" };
  }

  function createProductCard(product, index, aiReason = "") {
    const card = document.createElement("article");
    card.className = "product-card";

    const media = document.createElement("div");
    media.className = "product-media";
    const imageUrl = safeHttpUrl(product.image_url);
    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = String(product.name || "Product image");
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => media.replaceChildren(textElement("span", "image-fallback", "IR")), { once: true });
      media.appendChild(image);
    } else {
      media.appendChild(textElement("span", "image-fallback", "IR"));
    }

    const content = document.createElement("div");
    content.className = "product-content";
    content.appendChild(textElement("div", "product-category", product.category || "RECOMMENDED"));
    content.appendChild(textElement("h3", "product-title", product.name || `Product ${index + 1}`));
    if (product.brand) content.appendChild(textElement("div", "product-brand", product.brand));
    if (product.description) content.appendChild(textElement("p", "product-description", product.description));
    const reason = aiReason || product.match_reason || "Listed in the IR product catalogue.";
    content.appendChild(textElement("p", "match-reason", reason));

    const bottom = document.createElement("div");
    bottom.className = "product-bottom";
    const price = formatPrice(product);
    bottom.appendChild(textElement("div", "price", price.value));
    bottom.appendChild(textElement("div", "price-note", price.note));
    const destination = safeHttpUrl(product.product_url);
    if (destination) {
      const link = document.createElement("a");
      link.className = "product-action";
      link.href = destination;
      link.target = "_blank";
      link.rel = "noopener noreferrer sponsored";
      link.textContent = "VIEW PRODUCT ↗";
      bottom.appendChild(link);
    } else {
      const unavailable = textElement("div", "product-action disabled", "SHOPPING LINK NOT AVAILABLE YET");
      unavailable.setAttribute("aria-disabled", "true");
      bottom.appendChild(unavailable);
    }
    content.appendChild(bottom);
    card.append(media, content);
    return card;
  }

  function tokensFrom(value) {
    return String(value || "").toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  }

  function scoreProduct(product, terms, selectedCategory, maxBudget) {
    const category = String(product.category || "").toLowerCase();
    const selected = String(selectedCategory || "any").toLowerCase();
    if (selected !== "any" && category !== selected) return -1;
    const price = Number(product.price);
    if (Number.isFinite(maxBudget) && Number.isFinite(price) && price > maxBudget) return -1;
    const haystack = [product.name, product.brand, product.category, product.description, ...(Array.isArray(product.keywords) ? product.keywords : [])].join(" ").toLowerCase();
    let score = 0;
    for (const term of terms) if (haystack.includes(term)) score += 1;
    if (selected !== "any") score += 2;
    return score;
  }

  async function loadCatalogue(brief) {
    const { data, error } = await client.from(CATALOG_TABLE)
      .select("id,name,brand,category,description,price,image_url,product_url,keywords")
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    const terms = tokensFrom(brief.requirements);
    return (data || [])
      .map((product) => ({ product, score: scoreProduct(product, terms, brief.category, brief.max_budget) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 24)
      .map((item) => item.product);
  }

  function renderProducts(products, analysis, aiProducts = []) {
    resultsEl.replaceChildren();
    const safeProducts = Array.isArray(products) ? products.filter((p) => p && typeof p === "object") : [];
    countEl.textContent = `${safeProducts.length} PRODUCT${safeProducts.length === 1 ? "" : "S"}`;
    emptyEl.classList.toggle("hidden", safeProducts.length > 0);
    if (analysis) {
      analysisEl.textContent = String(analysis);
      analysisEl.classList.remove("hidden");
    } else {
      analysisEl.textContent = "";
      analysisEl.classList.add("hidden");
    }
    safeProducts.forEach((product, index) => {
      const aiMatch = aiProducts.find((candidate) => String(candidate?.name || "").toLowerCase() === String(product.name || "").toLowerCase());
      resultsEl.appendChild(createProductCard(product, index, aiMatch?.match_reason || ""));
    });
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
    status("IR AI is analysing your request and checking the product catalogue.");
    resultsEl.replaceChildren();
    analysisEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    countEl.textContent = "SEARCHING...";

    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.access_token) throw new Error("Please sign in to INTER RIVALRY first, then return to IR AI Store.");

      // Search the connected product provider on demand. The Edge Function keeps
      // provider credentials server-side and refreshes the Supabase catalogue.
      const { data: productData, error: productError } = await client.functions.invoke(
        PRODUCT_SEARCH_FUNCTION,
        { body: { query: requirements } }
      );
      if (productError) {
        let message = productError.message || "Live product search could not be completed.";
        if (productError.context && typeof productError.context.json === "function") {
          try { const detail = await productError.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
        }
        throw new Error(message);
      }
      if (!productData || productData.success === false) {
        throw new Error(productData?.error || "The product provider did not return results.");
      }

      // Keep the existing Groq-powered IR AI function for the shopping analysis.
      const { data: aiData, error: aiError } = await client.functions.invoke(FUNCTION_NAME, { body: { brief } });
      if (aiError) {
        let message = aiError.message || "The AI request could not be completed.";
        if (aiError.context && typeof aiError.context.json === "function") {
          try { const detail = await aiError.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
        }
        throw new Error(message);
      }
      if (!aiData || aiData.success === false) throw new Error(aiData?.error || "IR AI could not prepare recommendations.");
      const aiProducts = Array.isArray(aiData.products) ? aiData.products : Array.isArray(aiData.recommendations) ? aiData.recommendations : [];

      // Real photos, prices and destinations come only from verified catalogue rows.
      const catalogueProducts = await loadCatalogue(brief);
      renderProducts(catalogueProducts, aiData.analysis || "", aiProducts);
      if (catalogueProducts.length) {
        status("Live product search complete. Matching products were refreshed in the IR catalogue; prices and availability can change, so verify before purchase.");
      } else {
        status("The live product search completed, but no available products matched your request. Try different keywords or adjust your budget/category.");
      }
    } catch (error) {
      console.error("IR AI Store error:", error);
      renderProducts([], "");
      status(error.message || "Something went wrong. Please try again.", true);
      countEl.textContent = "0 PRODUCTS";
    } finally {
      button.disabled = false;
      button.textContent = "✦  FIND MY PRODUCTS  ↗";
    }
  }

  button?.addEventListener("click", findProducts);
  byId("needInput")?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") findProducts();
  });
})();
