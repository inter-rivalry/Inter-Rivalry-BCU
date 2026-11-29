/* IR AI — Supabase-connected browser client.
 * Replace the contents of store/store.js with this file.
 * Uses the signed-in INTER RIVALRY session and sends the request shape
 * expected by the ir-ai Edge Function: { brief: { requirements, ... } }.
 */
const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
const FUNCTION_NAME = "ir-ai";

const byId = (id) => document.getElementById(id);
let irSupabase = null;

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
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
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

  const validProducts = products.filter((product) => product && typeof product === "object");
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
      } catch { /* Ignore invalid image URLs. */ }
    }
    addText(card, "h3", product.name || product.title);
    addText(card, "p", product.store || product.retailer, "product-store");
    if (product.price !== undefined && product.price !== null) {
      addText(card, "p", `${safeText(product.currency) || "₹"}${safeText(product.price)}`, "product-price");
    }
    addText(card, "p", product.description);
    addText(card, "p", product.reason, "product-reason");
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
      } catch { /* Ignore invalid product links. */ }
    }
    results.appendChild(card);
  });
}

function showAnalysis(analysis) {
  const results = byId("productResults");
  if (!results) return;
  results.replaceChildren();
  const card = document.createElement("article");
  card.className = "product-card";
  addText(card, "h3", analysis.summary || "Your shopping brief is ready.");
  addText(card, "p", analysis.search_query ? `Suggested search: ${analysis.search_query}` : "");
  addText(card, "p", analysis.category ? `Category: ${analysis.category}` : "");
  addText(card, "p", analysis.budget_guidance || "");
  if (Array.isArray(analysis.key_requirements) && analysis.key_requirements.length) {
    addText(card, "p", `Key requirements: ${analysis.key_requirements.join(" · ")}`);
  }
  if (Array.isArray(analysis.comparison_priorities) && analysis.comparison_priorities.length) {
    addText(card, "p", `Compare by: ${analysis.comparison_priorities.join(" · ")}`);
  }
  results.appendChild(card);
  const count = byId("count");
  if (count) count.textContent = "BRIEF READY";
  const empty = byId("emptyState");
  if (empty) empty.hidden = true;
}

function getClient() {
  if (irSupabase) return irSupabase;
  if (!window.supabase?.createClient) {
    throw new Error("The secure sign-in service did not load. Refresh the page and try again.");
  }
  irSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return irSupabase;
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
  if (requirements.length > 1200) {
    setStatus("Please keep your description within 1,200 characters.");
    return;
  }

  let client;
  let accessToken;
  try {
    client = getClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    accessToken = data?.session?.access_token;
  } catch (error) {
    console.error("IR AI session check failed:", error);
    setStatus("Could not check your INTER RIVALRY sign-in. Refresh the page and try again.");
    return;
  }

  if (!accessToken) {
    setStatus("Please sign in to INTER RIVALRY first, then return here and try again.");
    return;
  }

  const brief = {
    requirements,
    category: byId("category")?.value || "any",
    max_budget: byId("budget")?.value || null,
    stores: byId("stores")?.value || "all",
    priority: byId("priority")?.value || "balanced"
  };

  try {
    sessionStorage.setItem("ir-ai-shopping-brief", JSON.stringify(brief));
  } catch (error) {
    console.warn("Could not save the shopping brief for this session.", error);
  }

  clearResults();
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  setStatus("IR AI is analysing your shopping requirements…");

  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/${FUNCTION_NAME}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${accessToken}`
      },
      // The Edge Function reads body.brief.requirements.
      body: JSON.stringify({ brief })
    });

    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; }
    catch { data = { message: raw }; }

    if (!response.ok) {
      throw new Error(safeText(data?.error || data?.message || raw || `HTTP ${response.status}`));
    }

    if (data?.analysis && typeof data.analysis === "object") {
      showAnalysis(data.analysis);
      if (data.analysis.clarification_needed && data.analysis.clarification_question) {
        setStatus(data.analysis.clarification_question);
      } else {
        setStatus("Your shopping brief is ready. Live product listings will appear when approved retailer catalogues are connected.");
      }
    } else {
      const products = Array.isArray(data?.products) ? data.products : Array.isArray(data?.recommendations) ? data.recommendations : [];
      renderProducts(products);
      setStatus(data?.message || data?.notice || (products.length
        ? "Your product results are ready. Check retailer details before buying."
        : "IR AI received your request, but no product listings were returned."));
    }
  } catch (error) {
    console.error("IR AI request failed:", error);
    setStatus(`IR AI could not complete the request: ${error instanceof Error ? error.message : "Unknown error"}`);
  } finally {
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  byId("searchButton")?.addEventListener("click", () => { void runSearch(); });
});
