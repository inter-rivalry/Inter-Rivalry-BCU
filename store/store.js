/* IR AI — browser client for the Supabase Edge Function.
 * Set SUPABASE_URL and SUPABASE_ANON_KEY before deploying.
 * GitHub Pages cannot execute TypeScript directly; this JavaScript file
 * is the one to use in store/index.html.
 */
const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
const FUNCTION_NAME = "ir-ai";

const byId = (id) => document.getElementById(id);

function setStatus(message) {
  const status = byId("status");
  if (status) status.textContent = message;
}

function clearResults() {
  const results = byId("productResults");
  if (results) results.replaceChildren();

  const count = byId("count");
  if (count) count.textContent = "0 PRODUCTS";

  const empty = byId("emptyState");
  if (empty) empty.hidden = false;
}

function safeText(value) {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function addText(parent, tag, value, className) {
  const text = safeText(value).trim();
  if (!text) return null;

  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.appendChild(element);
  return element;
}

function renderProducts(products) {
  const results = byId("productResults");
  if (!results) return;

  results.replaceChildren();

  const validProducts = products.filter((product) =>
    product &&
    typeof product === "object" &&
    (
      safeText(product.name || product.title).trim() ||
      safeText(product.url || product.product_url).trim()
    )
  );

  const count = byId("count");
  if (count) count.textContent = `${validProducts.length} PRODUCTS`;

  const empty = byId("emptyState");
  if (empty) empty.hidden = validProducts.length > 0;

  validProducts.forEach((product) => {
    const card = document.createElement("article");
    card.className = "product-card";

    const imageUrl = safeText(product.image_url || product.image).trim();

    if (imageUrl) {
      try {
        const parsed = new URL(imageUrl);

        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          const image = document.createElement("img");
          image.src = parsed.href;
          image.alt = safeText(product.name || product.title) || "Product image";
          image.loading = "lazy";
          card.appendChild(image);
        }
      } catch {
        // Ignore malformed image URLs.
      }
    }

    addText(card, "h3", product.name || product.title);
    addText(card, "p", product.store || product.retailer, "product-store");

    if (product.price !== undefined && product.price !== null) {
      const currency = safeText(product.currency) || "₹";
      addText(
        card,
        "p",
        `${currency}${safeText(product.price)}`,
        "product-price"
      );
    }

    addText(card, "p", product.description);
    addText(card, "p", product.reason, "product-reason");

    if (Array.isArray(product.features)) {
      addText(
        card,
        "p",
        product.features.map(safeText).filter(Boolean).join(" · ")
      );
    } else {
      addText(card, "p", product.features);
    }

    const destination = safeText(product.product_url || product.url).trim();

    if (destination) {
      try {
        const parsed = new URL(destination);

        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          const link = document.createElement("a");
          link.href = parsed.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.className = "product-buy-link";
          link.textContent = "VIEW AT RETAILER ↗";
          card.appendChild(link);
        }
      } catch {
        // Do not render unsafe or malformed destinations.
      }
    }

    results.appendChild(card);
  });
}

function extractPayload(data) {
  let payload = data;

  // Support a function that returns an output_text string.
  if (payload && typeof payload.output_text === "string") {
    try {
      payload = JSON.parse(payload.output_text);
    } catch {
      return { products: [], message: payload.output_text };
    }
  }

  // Also support a function that wraps the model result in result or data.
  if (payload && payload.result && typeof payload.result === "object") {
    payload = payload.result;
  }

  if (payload && payload.data && typeof payload.data === "object") {
    payload = payload.data;
  }

  const products = Array.isArray(payload?.products)
    ? payload.products
    : Array.isArray(payload?.recommendations)
      ? payload.recommendations
      : [];

  const message = safeText(
    payload?.message ||
    payload?.summary ||
    payload?.analysis ||
    payload?.answer
  );

  return { products, message };
}

async function runSearch() {
  const input = byId("needInput");
  const button = byId("searchButton");
  const requirements = (input?.value || "").trim();

  if (!requirements) {
    setStatus("Please describe what you are looking for first.");
    input?.focus();
    return;
  }

  if (
    SUPABASE_URL.includes("YOUR_PROJECT_REF") ||
    SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY") ||
    SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_PUBLISHABLE_KEY")
  ) {
    setStatus(
      "Setup required: add your Supabase project URL and anon key in store.js before searching."
    );
    return;
  }

  const brief = {
    // The Edge Function validates `need`; keep `requirements` as a
    // compatibility alias for earlier versions of the IR AI backend.
    need: requirements,
    requirements,
    category: byId("category")?.value || "any",
    max_budget: byId("budget")?.value || null,
    stores: byId("stores")?.value || "all",
    priority: byId("priority")?.value || "balanced",
    created_at: new Date().toISOString()
  };

  try {
    sessionStorage.setItem("ir-ai-shopping-brief", JSON.stringify(brief));
  } catch (error) {
    console.warn("Could not save the shopping brief.", error);
  }

  clearResults();

  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }

  setStatus("IR AI is analysing your shopping requirements…");

  try {
    const response = await fetch(
      `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/${FUNCTION_NAME}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_ANON_KEY,
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify(brief)
      }
    );

    const raw = await response.text();
    let data = {};

    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { message: raw };
    }

    if (!response.ok) {
      throw new Error(
        safeText(data?.error || data?.message || raw || `HTTP ${response.status}`)
      );
    }

    const parsed = extractPayload(data);
    renderProducts(parsed.products);

    if (parsed.products.length) {
      setStatus(
        parsed.message ||
        "Here are the product results returned by the connected backend. Check retailer details before buying."
      );
    } else {
      setStatus(
        parsed.message ||
        "The AI function responded, but it did not return product records. The approved catalogue or retailer feeds still need to be connected."
      );
    }
  } catch (error) {
    console.error("IR AI request failed:", error);

    setStatus(
      `IR AI could not complete the request: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  } finally {
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  byId("searchButton")?.addEventListener("click", () => {
    void runSearch();
  });
});
