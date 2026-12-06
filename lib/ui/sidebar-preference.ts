export const SIDEBAR_COLLAPSED_STORAGE_KEY = "lockstock.sidebar.collapsed";

// Run in the document head so the saved layout applies before React hydrates.
// Only this fixed preference is read; no stored content is injected into HTML.
export const SIDEBAR_PREFERENCE_SCRIPT = `try{document.documentElement.dataset.sidebarCollapsed=String(localStorage.getItem(${JSON.stringify(SIDEBAR_COLLAPSED_STORAGE_KEY)})==="true")}catch{}`;

export function applySidebarCollapsed(collapsed: boolean) {
  document.documentElement.dataset.sidebarCollapsed = String(collapsed);
}
