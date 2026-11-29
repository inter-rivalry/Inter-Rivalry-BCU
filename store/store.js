/* IR AI Store — Groq Edge Function frontend.
   Product cards only use fields returned by the secure ir-ai function.
   No sample products, invented images, or fabricated shopping URLs are added. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
  const FUNCTION_NAME = "ir-ai";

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
    } catch {
      return "";
    }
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
      return { value: `₹${price.toLocaleString("en-IN")}`, note: "Price supplied by the product source" };
    }
    const estimate = String(product.estimated_price_range || "").trim();
    if (estimate && estimate.toLowerCase() !== "unknown") {
      return { value: estimate, note: "AI estimate — verify the final price before buying" };
    }
    return { value: "Price unavailable", note: "Check the destination page for current pricing" };
  }

  function createProductCard(product, index) {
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
      image.addEventListener("error", () => {
        media.replaceChildren(textElement("span", "image-fallback", "IR"));
      }, { once: true });
      media.appendChild(image);
    } else {
      media.appendChild(textElement("span", "image-fallback", "IR"));
    }

    const content = document.createElement("div");
    content.className = "product-content";
    content.appendChild(textElement("div", "product-category", product.category || "RECOMMENDED"));

    const title = textElement("h3", "product-title", product.name || `Recommendation ${index + 1}`);
    content.appendChild(title);

    if (product.brand && String(product.brand).toLowerCase() !== "unknown") {
      content.appendChild(textElement("div", "product-brand", product.brand));
    }

    if (product.description) {
      content.appendChild(textElement("p", "product-description", product.description));
    }

    if (product.match_reason) {
      content.appendChild(textElement("p", "match-reason", product.match_reason));
    }

    const bottom = document.createElement("div");
    bottom.className = "product-bottom";
    const price = formatPrice(product);
    bottom.appendChild(textElement("div", "price", price.value));
    bottom.appendChild(textElement("div", "price-note", price.note));

    const destination = safeHttpUrl(product.product_url) || safeHttpUrl(product.affiliate_url);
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

  function renderProducts(products, analysis) {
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
      resultsEl.appendChild(createProductCard(product, index));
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
    status("IR AI is analysing your request. Please wait.");
    resultsEl.replaceChildren();
    analysisEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    countEl.textContent = "SEARCHING...";

    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      const session = sessionData?.session;

      if (!session?.access_token) {
        throw new Error("Please sign in to INTER RIVALRY first, then return to IR AI Store.");
      }

      const { data, error } = await client.functions.invoke(FUNCTION_NAME, {
        body: { brief }
      });

      if (error) {
        let message = error.message || "The AI request could not be completed.";
        if (error.context && typeof error.context.json === "function") {
          try {
            const detail = await error.context.json();
            if (detail?.error) message = detail.error;
          } catch (_) {}
        }
        throw new Error(message);
      }

      if (!data || data.success === false) {
        throw new Error(data?.error || "IR AI could not prepare recommendations.");
      }

      const products = Array.isArray(data.products)
        ? data.products
        : Array.isArray(data.recommendations)
          ? data.recommendations
          : [];

      renderProducts(products, data.analysis || "");
      if (products.length) {
        status("Recommendations are ready. Check product details, current prices and availability on the destination page before purchasing.");
      } else {
        status("IR AI responded, but did not return any product suggestions. Try describing your requirements in more detail.");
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
