import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import RootLayout from "@/app/layout";

describe("RootLayout", () => {
  it("keeps the locale server-rendered while restoring only the sidebar preference before hydration", () => {
    const markup = renderToStaticMarkup(<RootLayout><main>LockStock</main></RootLayout>);
    expect(markup).toContain('<html lang="en"');
    expect(markup).toContain('id="sidebar-preference"');
    expect(markup).toContain("lockstock.sidebar.collapsed");
    expect(markup).not.toContain("lockstock.locale");
    expect(markup).not.toContain("data-locale");
  });

  it("limits bootstrap hydration suppression to the document root", () => {
    const layout = RootLayout({ children: <main>LockStock</main> });

    expect(layout.props.suppressHydrationWarning).toBe(true);
    for (const child of layout.props.children) {
      expect(child.props.suppressHydrationWarning).toBeUndefined();
    }
  });
});
