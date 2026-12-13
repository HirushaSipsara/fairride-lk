// Small helpers shared by every page.
export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
export const $ = (sel) => document.querySelector(sel);
export const rs = (n) => `Rs. ${Number(n).toLocaleString('en-LK')}`;
export const km = (n) => `${Number(n).toFixed(2)} km`;
export const store = {
  get: (k) => JSON.parse(localStorage.getItem(k) || 'null'),
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};
export function driverCard(d) {
  const badge = d.status === 'approved' ? '<span class="pill">Approved by fare authority</span>' : `<span class="pill bad">${d.status}</span>`;
  return `<h2>${escapeHtml(d.name)}</h2><div class="code" style="text-align:left">${escapeHtml(d.plate)}</div><p class="muted">${escapeHtml(d.province)} Province</p>${badge}`;
}
export function rateLine(r) {
  return `${escapeHtml(r.province)} rate: ${rs(r.firstKmRs)} first km, ${rs(r.perKmRs)} each extra km`;
}
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
