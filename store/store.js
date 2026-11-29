/* IR AI — first standalone frontend phase. No mock product data or fake AI replies. */
(() => {
  const byId = (id) => document.getElementById(id);
  const status = byId('status');
  const button = byId('searchButton');
  button?.addEventListener('click', () => {
    const requirements = (byId('needInput')?.value || '').trim();
    if (!requirements) {
      status.textContent = 'Please describe what you are looking for first.';
      byId('needInput')?.focus();
      return;
    }
    const brief = {
      requirements,
      category: byId('category')?.value || 'any',
      max_budget: byId('budget')?.value || null,
      stores: byId('stores')?.value || 'all',
      priority: byId('priority')?.value || 'balanced',
      created_at: new Date().toISOString()
    };
    try { sessionStorage.setItem('ir-ai-shopping-brief', JSON.stringify(brief)); }
    catch (error) { console.warn('Could not save the shopping brief for this session.', error); }
    status.textContent = 'Your shopping brief has been saved for this session. Live product search is not active yet: the approved product catalogue and secure AI backend must be connected before recommendations can be displayed.';
    const count = byId('count');
    if (count) count.textContent = '0 PRODUCTS';
  });
})();
