import { expect, test, type Page } from "@playwright/test";

const sessionStorageKey = "sb-127-auth-token";
const orgId = "11111111-1111-4111-8111-111111111111";
const secondaryOrgId = "22222222-2222-4222-8222-222222222222";
const materialId = "33333333-3333-4333-8333-333333333333";
const locationId = "44444444-4444-4444-8444-444444444444";
const supplierId = "55555555-5555-4555-8555-555555555555";
const draftPoId = "66666666-6666-4666-8666-666666666666";
const sentPoId = "77777777-7777-4777-8777-777777777777";
const poLineId = "88888888-8888-4888-8888-888888888888";

async function revealMobileNavigation(page: Page) {
  const toggle = page.getByRole("button", { name: /^(Open menu|Ouvrir le menu)$/ });
  if (await toggle.isVisible()) await toggle.click();
}

type BillingSummary = {
  plan: string;
  status: string;
  billing_interval: string;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  scheduled_plan: string | null;
  scheduled_interval: string | null;
  scheduled_effective_at: string | null;
  trial_ends_at: string | null;
  past_due_since: string | null;
  cancel_at_period_end: boolean;
};

type Entitlements = {
  selectedPlan: "starter" | "operations" | "business" | "enterprise";
  effectivePlan: "starter" | "operations" | "business" | "enterprise";
  billingStatus: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  isReadOnly: boolean;
  accessReason: string;
  features: { organizationAuditLog: boolean; auditCsvExport: boolean };
  limits: Record<string, number | null>;
};

type AppState = {
  organizations: Array<{
    role: "owner" | "manager" | "member" | "viewer";
    organization: { id: string; name: string; created_at: string };
  }>;
  membersByOrg: Record<string, Array<{ user_id: string; email: string | null; full_name: string | null; role: string; created_at: string }>>;
  materials: Array<{ id: string; sku: string; name: string; uom: string; is_active: boolean; min_stock: number; total_quantity: number; primary_location: string;
    balances?: Array<{ location_id: string; quantity: number; location: { code?: string | null; name: string } }> }>;
  locations: Array<{ id: string; code: string; name: string; is_active: boolean }>;
  suppliers: Array<{ id: string; name: string; lead_time_days: number; is_active: boolean; created_at: string; vendor_number: number }>;
  purchaseOrders: Array<{
    id: string;
    po_number: string;
    status: "draft" | "sent" | "partial" | "received" | "cancelled";
    currency: "EUR";
    created_at: string;
    expected_at: string | null;
    sent_at: string | null;
    received_at: string | null;
    supplier: { id: string; name: string } | null;
    lines: Array<{ id: string; material_id: string; quantity_ordered: number; quantity_received: number; unit_price: number }>;
  }>;
  movements: Array<{ id: string; created_at: string; quantity_delta: number; reason: string; note: string | null; material: { sku: string; name: string; uom: string } | null; location: { code: string | null; name: string } | null }>;
  billingSummary: BillingSummary;
  entitlements: Entitlements;
  readOnlyStockFailure?: string;
  stockMovementPosts: number;
};

function makeSession(email = "ava@northstar.build", fullName = "Ava Laurent") {
  return {
    access_token: `access-${email}`,
    refresh_token: `refresh-${email}`,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      aud: "authenticated",
      role: "authenticated",
      email,
      user_metadata: {
        full_name: fullName,
        selected_plan: "starter"
      },
      app_metadata: { provider: "email", providers: ["email"] }
    }
  };
}

async function seedSession(page: Page, session = makeSession()) {
  await page.addInitScript(
    ({ storageKey, tokenKey, value }) => {
      localStorage.setItem(tokenKey, value.access_token);
      localStorage.setItem(storageKey, JSON.stringify(value));
    },
    { storageKey: sessionStorageKey, tokenKey: "lockstock.accessToken", value: session }
  );
}

function baseAppState(): AppState {
  return {
    organizations: [
      { role: "owner", organization: { id: orgId, name: "Northstar Materials", created_at: "2026-08-01T09:00:00.000Z" } },
      { role: "manager", organization: { id: secondaryOrgId, name: "South Bay Logistics", created_at: "2026-08-02T09:00:00.000Z" } }
    ],
    membersByOrg: {
      [orgId]: [
        { user_id: "user-ava", email: "ava@northstar.build", full_name: "Ava Laurent", role: "owner", created_at: "2026-08-01T09:00:00.000Z" },
        { user_id: "user-noah", email: "noah@northstar.build", full_name: "Noah Martin", role: "manager", created_at: "2026-08-03T09:00:00.000Z" }
      ],
      [secondaryOrgId]: [
        { user_id: "user-zoe", email: "zoe@southbay.build", full_name: "Zoe Kim", role: "owner", created_at: "2026-08-02T09:00:00.000Z" }
      ]
    },
    materials: [
      { id: materialId, sku: "MAT-100", name: "Masonry Cement", uom: "BAG", is_active: true, min_stock: 10, total_quantity: 26, primary_location: "Main Warehouse" }
    ],
    locations: [
      { id: locationId, code: "MAIN", name: "Main Warehouse", is_active: true }
    ],
    suppliers: [
      { id: supplierId, name: "Acme Supply", lead_time_days: 7, is_active: true, created_at: "2026-08-01T09:00:00.000Z", vendor_number: 42 }
    ],
    purchaseOrders: [
      {
        id: draftPoId,
        po_number: "PO-2001",
        status: "draft",
        currency: "EUR",
        created_at: "2026-08-13T10:00:00.000Z",
        expected_at: "2026-08-30T00:00:00.000Z",
        sent_at: null,
        received_at: null,
        supplier: { id: supplierId, name: "Acme Supply" },
        lines: [{ id: poLineId, material_id: materialId, quantity_ordered: 12, quantity_received: 0, unit_price: 18 }]
      },
      {
        id: sentPoId,
        po_number: "PO-2002",
        status: "sent",
        currency: "EUR",
        created_at: "2026-08-13T11:00:00.000Z",
        expected_at: "2026-08-28T00:00:00.000Z",
        sent_at: "2026-08-13T12:00:00.000Z",
        received_at: null,
        supplier: { id: supplierId, name: "Acme Supply" },
        lines: [{ id: "99999999-9999-4999-8999-999999999999", material_id: materialId, quantity_ordered: 5, quantity_received: 0, unit_price: 22 }]
      }
    ],
    movements: [
      {
        id: "move-1",
        created_at: "2026-08-13T10:30:00.000Z",
        quantity_delta: 4,
        reason: "adjustment",
        note: null,
        material: { sku: "MAT-100", name: "Masonry Cement", uom: "BAG" },
        location: { code: "MAIN", name: "Main Warehouse" }
      }
    ],
    billingSummary: {
      plan: "business",
      status: "trialing",
      billing_interval: "monthly",
      stripe_subscription_id: "sub_123",
      current_period_end: null,
      scheduled_plan: null,
      scheduled_interval: null,
      scheduled_effective_at: null,
      trial_ends_at: "2026-08-28T00:00:00.000Z",
      past_due_since: null,
      cancel_at_period_end: false
    },
    entitlements: {
      selectedPlan: "business",
      effectivePlan: "business",
      billingStatus: "trialing",
      trialEndsAt: "2026-08-28T00:00:00.000Z",
      currentPeriodEnd: null,
      isReadOnly: false,
      accessReason: "trial",
      features: { organizationAuditLog: true, auditCsvExport: true },
      limits: {
        users: 20,
        workspaces: 1,
        teams: 20,
        locations: null,
        materials: 25000,
        suppliers: 2500,
        purchaseOrdersPerMonth: 2500,
        stockMovementsPerMonth: 50000,
        csvImportRows: 10000,
        auditExportDays: 366
      }
    },
    stockMovementPosts: 0
  };
}

async function installAuthRoutes(page: Page, session = makeSession()) {
  await page.route("**/auth/v1/token*", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session) });
  });

  await page.route("**/auth/v1/user", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session.user) });
  });
}

async function installAppRoutes(page: Page, state: AppState) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    const fulfill = (status: number, payload: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(payload) });

    if (path === "/api/platform/me") {
      return fulfill(200, { isPlatformAdmin: false, role: null });
    }

    if (path === "/api/account/profile" && method === "POST") {
      return fulfill(200, { data: { ok: true } });
    }

    if (path === "/api/organizations" && method === "GET") {
      return fulfill(200, { data: state.organizations });
    }

    if (path === "/api/organizations" && method === "POST") {
      const body = request.postDataJSON() as { name?: string };
      state.organizations = [
        ...state.organizations,
        {
          role: "owner",
          organization: { id: `org-${Date.now()}`, name: body.name ?? "LockStock Group", created_at: new Date().toISOString() }
        }
      ];
      return fulfill(201, { data: { id: state.organizations[0].organization.id, name: body.name ?? "LockStock Group" } });
    }

    const membersMatch = path.match(/^\/api\/organizations\/([^/]+)\/members$/);
    if (membersMatch && method === "GET") {
      return fulfill(200, { data: state.membersByOrg[membersMatch[1]] ?? [] });
    }

    if (path === "/api/billing/summary" && method === "GET") {
      return fulfill(200, { data: state.billingSummary });
    }

    if (path === "/api/billing/entitlements" && method === "GET") {
      return fulfill(200, { data: state.entitlements });
    }

    if (path === "/api/audit-log" && method === "GET") {
      return fulfill(200, { data: [] });
    }

    if (path === "/api/invitations/pending" && method === "GET") {
      return fulfill(200, { data: [] });
    }

    if (path === "/api/billing/start-trial" && method === "POST") {
      state.billingSummary = { ...state.billingSummary, status: "trialing", trial_ends_at: "2026-08-31T00:00:00.000Z" };
      return fulfill(201, { data: { orgId, trialEndsAt: state.billingSummary.trial_ends_at } });
    }

    if (path === "/api/billing/cancel" && method === "POST") {
      state.billingSummary = { ...state.billingSummary, cancel_at_period_end: true };
      return fulfill(200, { data: { cancelAtPeriodEnd: true } });
    }

    if (path === "/api/billing/reactivate" && method === "POST") {
      state.billingSummary = { ...state.billingSummary, cancel_at_period_end: false };
      return fulfill(200, { data: { cancelAtPeriodEnd: false } });
    }

    if (path === "/api/billing/portal-session" && method === "POST") {
      return fulfill(201, { data: { url: `${page.url().split("/").slice(0, 3).join("/")}/billing-portal` } });
    }

    if (path === "/api/reports/stock-health" && method === "GET") {
      return fulfill(200, { data: { total_materials: state.materials.length, total_quantity: 26, out_of_stock: 0, low_stock: 1 } });
    }

    if (path === "/api/alerts/low-stock" && method === "GET") {
      return fulfill(200, { data: [] });
    }

    if (path === "/api/locations" && method === "GET") {
      return fulfill(200, { data: state.locations, meta: { total: state.locations.length, page: 1, limit: 20, total_pages: 1 } });
    }

    if (path === "/api/suppliers" && method === "GET") {
      return fulfill(200, { data: state.suppliers, meta: { total: state.suppliers.length, page: 1, limit: 20, total_pages: 1 } });
    }

    if (path === "/api/materials" && method === "GET") {
      return fulfill(200, { data: state.materials, meta: { total: state.materials.length, page: 1, limit: 20, total_pages: 1 } });
    }

    if (path === "/api/stock/movements" && method === "GET") {
      return fulfill(200, { data: state.movements, meta: { total: state.movements.length, page: 1, limit: 20, total_pages: 1 } });
    }

    if (path === "/api/stock/movements" && method === "POST") {
      state.stockMovementPosts += 1;
      if (state.readOnlyStockFailure) {
        return fulfill(403, { error: state.readOnlyStockFailure });
      }
      state.movements = [
        {
          id: `move-${state.movements.length + 1}`,
          created_at: new Date().toISOString(),
          quantity_delta: 3,
          reason: "adjustment",
          note: null,
          material: { sku: "MAT-100", name: "Masonry Cement", uom: "BAG" },
          location: { code: "MAIN", name: "Main Warehouse" }
        },
        ...state.movements
      ];
      return fulfill(201, { data: { id: state.movements[0].id } });
    }

    if (path === "/api/purchase-orders" && method === "GET") {
      return fulfill(200, { data: state.purchaseOrders, meta: { total: state.purchaseOrders.length, page: 1, limit: 20, total_pages: 1 } });
    }

    const poStatusMatch = path.match(/^\/api\/purchase-orders\/([^/]+)\/status$/);
    if (poStatusMatch && method === "PATCH") {
      const body = request.postDataJSON() as { status: "sent" | "cancelled" };
      state.purchaseOrders = state.purchaseOrders.map((po) =>
        po.id === poStatusMatch[1]
          ? {
              ...po,
              status: body.status,
              sent_at: body.status === "sent" ? new Date("2026-08-16T10:00:00.000Z").toISOString() : po.sent_at,
              received_at: body.status === "cancelled" ? null : po.received_at
            }
          : po
      );
      return fulfill(200, { data: { id: poStatusMatch[1], status: body.status } });
    }

    const receiveMatch = path.match(/^\/api\/purchase-orders\/([^/]+)\/receive$/);
    if (receiveMatch && method === "POST") {
      state.purchaseOrders = state.purchaseOrders.map((po) =>
        po.id === receiveMatch[1]
          ? { ...po, status: "received", received_at: new Date("2026-08-16T10:05:00.000Z").toISOString() }
          : po
      );
      return fulfill(200, { data: { id: receiveMatch[1] } });
    }

    throw new Error(`Unhandled API request in E2E fixture: ${method} ${path}`);
  });
}

async function seedSignedInPage(page: Page) {
  await seedSession(page);
  await page.addInitScript(
    ({ orgKey, orgValue }) => {
      localStorage.setItem(orgKey, orgValue);
    },
    { orgKey: "lockstock.orgId", orgValue: orgId }
  );
}

type A11yNode = {
  role?: string;
  name?: string;
  children?: A11yNode[];
};

function collectA11yViolations(node: A11yNode | null, path: string[] = [], violations: string[] = []) {
  if (!node) {
    return violations;
  }

  const role = node.role ?? "";
  const name = typeof node.name === "string" ? node.name.trim() : "";
  const actionableRoles = new Set(["button", "checkbox", "combobox", "dialog", "link", "radio", "slider", "switch", "textbox", "tab", "menuitem"]);

  if (actionableRoles.has(role) && !name) {
    violations.push(`${[...path, role || "node"].join(" > ")} is missing an accessible name`);
  }

  for (const child of node.children ?? []) {
    collectA11yViolations(child, [...path, role || "node"], violations);
  }

  return violations;
}

test("landing sign-in redirects into the inventory shell", async ({ page }) => {
  await installAppRoutes(page, baseAppState());
  await installAuthRoutes(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Sign In" }).click();
  const authDialog = page.getByRole("dialog", { name: "Welcome back" });
  await expect(authDialog).toBeVisible();
  await authDialog.locator('input[type="email"]').fill("ava@northstar.build");
  await authDialog.locator('input[type="password"]').fill("strong-password");
  await authDialog.getByRole("button", { name: "Sign In" }).click();

  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole("heading", { name: "Inventory Management" })).toBeVisible();
});

test("contact page persists the selected locale and renders explicit French messages", async ({ page }) => {
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("lockstock.locale"))).toBe("en");
  await page.getByRole("button", { name: "FR" }).click();

  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { name: "Parlez-nous de vos operations d'inventaire" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Envoyer le message" })).toBeVisible();

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { name: "Parlez-nous de vos operations d'inventaire" })).toBeVisible();
});

test("contact page restores a saved locale without pre-hydration document mutation", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("lockstock.locale", "fr");
  });

  await page.goto("/contact", { waitUntil: "networkidle" });

  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).not.toHaveAttribute("data-locale");
});

test("landing page renders French copy from message keys after a locale switch", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await revealMobileNavigation(page);
  await page.getByRole("button", { name: "FR", exact: true }).click();

  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { name: /Maitrisez votre inventaire/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Du contrôle du stock à la réception fournisseur" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Demarrer/ })).toHaveCount(2);
});

test("payment trial start stores the workspace and opens inventory", async ({ page }) => {
  await seedSignedInPage(page);
  await installAuthRoutes(page);
  await installAppRoutes(page, baseAppState());
  await page.goto("/payment", { waitUntil: "domcontentloaded" });

  await page.getByRole("button", { name: "Start free trial" }).click();
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.locator("body")).toContainText("Inventory Management");
});

test("real platform me route rejects unauthenticated requests", async ({ page }) => {
  const response = await page.request.get("/api/platform/me");
  expect(response.status()).toBe(401);
});

test("critical pages stay accessible at desktop and mobile widths", async ({ page }) => {
  await installAppRoutes(page, baseAppState());
  await installAuthRoutes(page);

  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Master Your Inventory/i })).toBeVisible();

  await seedSignedInPage(page);
  for (const viewportWidth of [1280, 375]) {
    await page.setViewportSize({ width: viewportWidth, height: 1200 });

    const scans: Array<{ path: string; heading: RegExp }> = [
      { path: "/account", heading: /^Account$/ },
      { path: "/inventory", heading: /^Inventory Management$/ },
      { path: "/payment", heading: /Pay for the capacity you need/i }
    ];

    for (const scan of scans) {
      await page.goto(scan.path, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: scan.heading })).toBeVisible();
      const snapshot = await page.accessibility.snapshot({ interestingOnly: false });
      expect(collectA11yViolations(snapshot)).toEqual([]);
    }
  }
});

test("short desktop navigation keeps lower sections clear of account actions", async ({ page }) => {
  await seedSignedInPage(page);
  await installAppRoutes(page, baseAppState());
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/inventory", { waitUntil: "domcontentloaded" });
  const sidebar = page.locator(".shell-nav");
  await expect(sidebar).toHaveCSS("position", "fixed");
  await expect(sidebar).toHaveCSS("width", "256px");
  const firstLink = page.getByRole("navigation", { name: "LockStock", exact: true }).getByRole("link").first();
  const secondLink = page.getByRole("navigation", { name: "LockStock", exact: true }).getByRole("link").nth(1);
  expect((await secondLink.boundingBox())!.y).toBeGreaterThan((await firstLink.boundingBox())!.y);
  await page.getByRole("button", { name: "Collapse navigation", exact: true }).click();
  await expect(sidebar).toHaveCSS("width", "72px");
  for (const name of ["EN", "FR"]) {
    const language = page.getByRole("button", { name, exact: true });
    await expect(language).toBeVisible();
    const bounds = await language.boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(720);
  }
  await revealMobileNavigation(page);
  await page.getByRole("button", { name: "FR", exact: true }).click();
  await expect(page.getByRole("link", { name: "Réapprovisionnement", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("button", { name: "Expand navigation", exact: true }).click();
  await expect(sidebar).toHaveCSS("width", "256px");
  await page.getByRole("link", { name: "Members", exact: true }).click();
  await expect(page).toHaveURL(/\/members$/);
  await page.getByRole("link", { name: "Workflows", exact: true }).click();
  await expect(page).toHaveURL(/\/workflows$/);
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test("inventory page can switch workspaces after login", async ({ page }) => {
  const state = baseAppState();
  await seedSignedInPage(page);
  await installAuthRoutes(page);
  await installAppRoutes(page, state);

  await page.goto("/members", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Active workspace:")).toContainText("Northstar Materials");

  const openGroup = page.getByRole("button", { name: "Open Group" });
  await expect(openGroup).toBeEnabled({ timeout: 15_000 });
  await openGroup.click();
  await expect(page.getByText("Active workspace:")).toContainText("South Bay Logistics");
});

test("membership acceptance clears actions, displays audit event, and supports leaving", async ({ page }) => {
  const state = baseAppState();
  const invited = { ...state.organizations[1], role: "member" as const };
  state.organizations = [state.organizations[0]];
  let accepted = false;
  await seedSignedInPage(page);
  await installAuthRoutes(page);
  await installAppRoutes(page, state);
  await page.route("**/api/invitations/pending", route => route.fulfill({ json: { data: accepted ? [] : [{
    id: "invite", direction: "received", organization_name: invited.organization.name,
    email: "ava@northstar.build", role: "member", status: "pending", expires_at: "2026-10-05"
  }] } }));
  await page.route("**/api/invitations/invite/accept", route => {
    accepted = true;
    state.organizations.push(invited);
    return route.fulfill({ json: { data: { org_id: secondaryOrgId, organization_name: invited.organization.name, membership_role: "member" } } });
  });
  await page.route(`**/api/organizations/${secondaryOrgId}/members`, route => route.fulfill({ status: 403, json: { error: "Manager role required" } }));
  await page.route("**/api/audit-log", route => route.fulfill({ json: { data: accepted && route.request().headers()["x-org-id"] === secondaryOrgId ? [{
    id: "membership-event", actor_user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", action: "created", entity_type: "member",
    entity_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", entity_label: "member", message: "Member created: member", metadata: {}, created_at: "2026-09-28T00:00:00Z"
  }] : [] } }));
  await page.route(`**/api/organizations/${secondaryOrgId}/leave`, route => {
    state.organizations = state.organizations.filter(item => item.organization.id !== secondaryOrgId);
    return route.fulfill({ json: { data: { removed: true } } });
  });
  await page.goto("/members");
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reject", exact: true })).toHaveCount(0);
  await expect(page.getByText("Active workspace:")).toContainText(invited.organization.name);
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await expect(page.getByText("Member created: member", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Members", exact: true }).click();
  await page.getByRole("button", { name: "Leave group", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Leave group", exact: true });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "Leave group", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Leave group", exact: true }).click();
  await dialog.getByRole("button", { name: "Leave group", exact: true }).click();
  await expect(page.getByRole("button", { name: "Leave group", exact: true })).toHaveCount(0);
  await expect(page.getByText("Active workspace:")).toContainText("Northstar Materials");
});

test("stock movement creation works and rejects read-only workspaces", async ({ page }) => {
  const state = baseAppState();
  await seedSignedInPage(page);
  await installAuthRoutes(page);
  await installAppRoutes(page, state);

  await page.goto("/stock-movements", { waitUntil: "domcontentloaded" });
  const moveDialog = page.getByRole("dialog", { name: "Move material" });
  await page.getByRole("button", { name: "Move Material" }).click();
  await expect(moveDialog).toBeVisible();
  await moveDialog.getByRole("combobox", { name: "Material" }).selectOption(materialId);
  await moveDialog.getByRole("combobox", { name: "Reason" }).selectOption("adjustment");
  await moveDialog.getByRole("combobox", { name: "Location" }).selectOption(locationId);
  await moveDialog.getByRole("combobox", { name: "Material" }).selectOption(materialId);
  await moveDialog.getByRole("combobox", { name: "Location" }).selectOption(locationId);
  const quantity = moveDialog.getByLabel("Change in quantity");
  await quantity.fill("0.125");
  await quantity.press("ArrowUp");
  await expect(quantity).toHaveValue("1.125");
  await moveDialog.getByRole("button", { name: "−1", exact: true }).click();
  await expect(quantity).toHaveValue("0.125");
  await moveDialog.getByRole("button", { name: "+1", exact: true }).click();
  await expect(quantity).toHaveValue("1.125");
  await quantity.fill("2");
  await quantity.press("ArrowUp");
  await expect(quantity).toHaveValue("3");
  await page.getByRole("button", { name: "Add to Stock" }).click();

  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody tr").first()).toContainText("3");
  expect(state.stockMovementPosts).toBe(1);
  await expect(moveDialog).toBeHidden();

  state.readOnlyStockFailure = "Workspace is read-only.";
  state.entitlements = {
    ...state.entitlements,
    isReadOnly: true,
    accessReason: "trial_expired",
    billingStatus: "trialing"
  };

  await page.getByRole("button", { name: "Move Material" }).click();
  await expect(moveDialog).toBeVisible();
  await moveDialog.getByRole("combobox", { name: "Material" }).selectOption(materialId);
  await moveDialog.getByRole("combobox", { name: "Reason" }).selectOption("adjustment");
  await moveDialog.getByRole("combobox", { name: "Location" }).selectOption(locationId);
  await moveDialog.getByRole("combobox", { name: "Material" }).selectOption(materialId);
  await moveDialog.getByRole("combobox", { name: "Location" }).selectOption(locationId);
  await moveDialog.getByLabel("Change in quantity").fill("3");
  await page.getByRole("button", { name: "Add to Stock" }).click();

  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody tr").first()).toContainText("3");
  expect(state.stockMovementPosts).toBe(2);
});

test("mobile inventory prioritizes stock cards and preserves filters and navigation", async ({ page }) => {
  const state = baseAppState();
  state.materials[0].min_stock = 30;
  state.materials[0].balances = [
    { location_id: locationId, quantity: 25, location: { code: "MAIN", name: "Main Warehouse" } },
    { location_id: "site", quantity: 1, location: { code: "SITE", name: "Site" } }
  ];
  await seedSignedInPage(page); await installAppRoutes(page, state);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/inventory");
  await expect(page.getByRole("navigation", { name: "LockStock" })).toBeHidden();
  const row = page.locator("tbody tr").first();
  await expect(row).toContainText("Masonry Cement");
  const quantity = row.getByRole("cell", { name: /25 BAG$/ });
  await expect(quantity).toBeVisible();
  const bounds = await quantity.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  expect(bounds!.y + bounds!.height).toBeLessThan(780);
  expect((await page.locator(".shell-nav").boundingBox())!.height).toBeLessThan(80);
  await expect(page.getByText("Manage your stock and track inventory levels.", { exact: true })).toBeHidden();
  await expect(row.getByText("Low Stock", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "output/playwright/audit-next-inventory-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("combobox", { name: "Sort inventory by", exact: true }).selectOption("quantity");
  await expect(page.locator("tbody tr").first()).toContainText("1 BAG");
  await page.getByRole("button", { name: "Ascending", exact: true }).click();
  await expect(page.locator("tbody tr").first()).toContainText("25 BAG");
  await page.getByRole("combobox", { name: "Inventory status", exact: true }).selectOption("out-of-stock");
  await expect(page.getByText("No inventory items match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Reset filters", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Additional columns", exact: true }).check();
  await expect(page.getByRole("button", { name: "Export CSV", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await expect(page.getByRole("button", { name: "Export CSV", exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Additional columns", exact: true }).focus();
  for (let index = 0; index < 16; index++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement;
      if (!active.closest("main")) return null;
      const rect = active.getBoundingClientRect();
      return { inHeader: !!active.closest("thead"), width: rect.width, height: rect.height };
    });
    if (focus) { expect(focus.inHeader).toBe(false); expect(focus.width).toBeGreaterThan(2); expect(focus.height).toBeGreaterThan(2); }
  }
  await revealMobileNavigation(page);
  await expect(page.getByRole("navigation", { name: "LockStock" }).getByRole("link")).toHaveCount(9);
  await revealMobileNavigation(page);
  await page.getByRole("button", { name: "FR", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Ouvrir le menu", exact: true })).toBeFocused();
  await expect(page.getByText("25 BAG", { exact: true })).toBeVisible();
  await page.screenshot({ path: "output/playwright/audit-next-inventory-fr-mobile.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});

test("order numbers open accessible details and mixed-unit progress uses lines", async ({ page }) => {
  const state = baseAppState();
  const po = state.purchaseOrders[1]; po.status = "partial";
  po.lines = [
    { id: "piece", material_id: materialId, quantity_ordered: 1, quantity_received: 1, unit_price: 10 },
    { id: "bulk", material_id: materialId, quantity_ordered: 1000, quantity_received: 10, unit_price: 2 }
  ];
  await seedSignedInPage(page); await installAppRoutes(page, state);
  await page.goto("/purchase-orders");
  const row = page.getByRole("row").filter({ hasText: po.po_number });
  await expect(row).toContainText("1 / 2 lines complete"); await expect(row).toContainText("1 partially received");
  const open = row.getByRole("button", { name: `Open purchase order ${po.po_number}`, exact: true });
  await open.focus(); await page.keyboard.press("Enter");
  const details = page.getByRole("dialog", { name: `Purchase order ${po.po_number}`, exact: true });
  await expect(details.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  expect((await details.locator(".modal-card").boundingBox())!.width).toBeGreaterThan(800);
  await page.screenshot({ path: "output/playwright/audit-next-order-details.png", fullPage: true });
  await page.keyboard.press("Escape"); await expect(open).toBeFocused();
  await open.click(); await details.getByRole("button", { name: "Receive", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Receive purchase order" }).getByRole("combobox", { name: "Line", exact: true })).toHaveValue("bulk");
  await expect(page.getByRole("dialog", { name: "Receive purchase order" }).getByRole("combobox", { name: "Purchase Order", exact: true })).toBeFocused();
  await page.getByRole("dialog", { name: "Receive purchase order" }).getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(open).toBeFocused();
});

test("long order details keep rejected status feedback visible on mobile", async ({ page }) => {
  const state = baseAppState();
  const po = state.purchaseOrders[0];
  po.lines = Array.from({ length: 24 }, (_, index) => ({ id: `line-${index}`, material_id: materialId, quantity_ordered: 2, quantity_received: 0, unit_price: 1 }));
  await seedSignedInPage(page); await installAppRoutes(page, state);
  await page.route(`**/api/purchase-orders/${po.id}/status`, route => route.fulfill({ status: 403, json: { error: "Denied" } }));
  await page.setViewportSize({ width: 390, height: 900 }); await page.goto("/purchase-orders");
  await page.getByRole("button", { name: `Open purchase order ${po.po_number}`, exact: true }).click();
  const details = page.getByRole("dialog", { name: `Purchase order ${po.po_number}`, exact: true });
  await details.getByRole("button", { name: "Mark Sent", exact: true }).click();
  await expect(details.getByRole("alert")).toHaveText("You do not have permission to perform this action.");
  await expect(details.getByRole("alert")).toBeInViewport();
});

test("replenishment has the shared workflow guide and localized gallery diagram", async ({ page }) => {
  await seedSignedInPage(page);
  await installAppRoutes(page, baseAppState());
  await page.route("**/api/replenishment?*", route => route.fulfill({ json: { data: {
    rows: [], total: 0, counts: { ready: 0, review: 0, setup: 0, draft: 0, covered: 0 }, can_write: true
  } } }));
  await page.goto("/replenishment");
  await page.getByRole("button", { name: "Workflow", exact: true }).click();
  const guide = page.getByRole("dialog");
  const diagram = guide.getByRole("img", { name: "Replenishment workflow", exact: true });
  await expect(diagram).toBeVisible();
  await expect(diagram).toHaveAttribute("src", "/workflows/replenishment-workflow.svg");
  await expect.poll(() => diagram.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1440);
  await page.screenshot({ path: "output/playwright/replenishment-workflow-en.png", fullPage: true });
  await guide.getByRole("button", { name: "Close", exact: true }).click();
  await page.goto("/workflows");
  await expect(page.getByRole("heading", { name: "Replenishment workflow", exact: true })).toBeVisible();
  await revealMobileNavigation(page);
  await page.getByRole("button", { name: "FR", exact: true }).click();
  await expect(page.getByRole("img", { name: "Workflow de réapprovisionnement", exact: true })).toHaveAttribute("src", "/workflows/replenishment-workflow-fr.svg");
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/replenishment");
  await page.getByRole("button", { name: "Workflow", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("img", { name: "Workflow de réapprovisionnement", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "output/playwright/replenishment-workflow-fr-mobile.png", fullPage: true });
});

test("date fields keep dd-mmm-yyyy while purchase orders submit ISO dates", async ({ page }) => {
  await seedSignedInPage(page);
  await installAppRoutes(page, baseAppState());
  await page.route("**/api/purchase-orders", route => route.request().method() === "POST"
    ? route.fulfill({ status: 201, json: { data: { id: "date-check" } } }) : route.fallback());
  await page.goto("/purchase-orders");
  await page.getByRole("button", { name: "Create PO", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create purchase order" });
  const date = dialog.getByRole("textbox", { name: "Expected Date" });
  await expect(dialog.getByLabel("Quantity", { exact: true })).toHaveValue("1");
  await expect(date).toHaveAttribute("placeholder", "dd-mmm-yyyy");
  await date.fill("14-Nov-2026");
  await dialog.getByRole("button", { name: "Open calendar", exact: true }).click();
  await page.keyboard.press("Escape");
  await dialog.locator('input[type="date"]').fill("2026-12-25", { force: true });
  await expect(date).toHaveValue("25-Dec-2026");
  await dialog.getByRole("combobox", { name: "Supplier", exact: true }).selectOption(supplierId);
  await dialog.getByRole("combobox", { name: "Material", exact: true }).selectOption(materialId);
  await dialog.getByRole("button", { name: "Add Item", exact: true }).click();
  await page.screenshot({ path: "output/playwright/date-mask-after.png", fullPage: true });
  const request = page.waitForRequest(req => req.url().endsWith("/api/purchase-orders") && req.method() === "POST");
  await dialog.getByRole("button", { name: "Create Purchase Order", exact: true }).click();
  expect((await request).postDataJSON().expected_at).toBe("2026-12-25");
  await expect(dialog).toBeHidden();
});

for (const collapsed of [true, false]) {
  test(`sidebar restores ${collapsed ? "collapsed" : "expanded"} layout before hydration and after reload`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedSignedInPage(page);
    await installAppRoutes(page, baseAppState());
    await page.addInitScript(value => {
      if (localStorage.getItem("lockstock.sidebar.collapsed") === null) localStorage.setItem("lockstock.sidebar.collapsed", String(value));
    }, collapsed);
    const hydrationErrors: string[] = [];
    page.on("console", event => {
      if (event.type() === "error" && /hydration|didn't match|server rendered HTML/i.test(event.text())) hydrationErrors.push(event.text());
    });
    let releaseScripts = () => {};
    let scripts = new Promise<void>(resolve => { releaseScripts = resolve; });
    await page.route("**/_next/**/*.js*", async route => { await scripts; await route.continue(); });
    const sidebar = page.locator(".shell-nav");
    const checkLayout = async (value: boolean) => {
      await expect(sidebar).toHaveCSS("width", value ? "72px" : "256px");
      await expect(page.locator("main")).toHaveCSS("padding-left", value ? "96px" : "280px");
    };
    await page.goto("/inventory", { waitUntil: "commit" });
    await checkLayout(collapsed);
    releaseScripts();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    const toggle = page.getByRole("button", { name: collapsed ? "Expand navigation" : "Collapse navigation", exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", String(!collapsed));
    await toggle.click();
    await checkLayout(!collapsed);

    scripts = new Promise<void>(resolve => { releaseScripts = resolve; });
    await page.reload({ waitUntil: "commit" });
    await checkLayout(!collapsed);
    releaseScripts();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(sidebar).toHaveAttribute("data-collapsed", String(!collapsed));
    await page.setViewportSize({ width: 390, height: 900 });
    const navigation = page.getByRole("navigation", { name: "LockStock", exact: true });
    await expect(navigation).toBeHidden();
    await page.getByRole("button", { name: "Open menu", exact: true }).click();
    await expect(navigation.getByText("Inventory", { exact: true })).toBeVisible();
    await expect(sidebar).toHaveCSS("width", "358px");
    expect(hydrationErrors).toEqual([]);
  });
}

for (const width of [1440, 390]) {
  test(`inventory loading keeps the section in place at ${width}px and preserves error recovery`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedSignedInPage(page);
    await installAppRoutes(page, baseAppState());
    let releaseRead = () => {};
    let gate = new Promise<void>(resolve => { releaseRead = resolve; });
    let pause = true;
    let fail = false;
    await page.route("**/api/materials?*", async route => {
      if (pause) await gate;
      if (fail) return route.fulfill({ status: 503, json: { error: "Temporary read failure" } });
      await route.fallback();
    });
    await page.goto("/inventory");
    const summary = page.getByRole("heading", { name: "Inventory status", exact: true });
    const busy = page.locator('[aria-busy="true"]').filter({ has: summary });
    await expect(busy).toBeVisible();
    await expect(page.getByText("Loading data…", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Displayed data has not been refreshed.", { exact: true })).toHaveCount(0);
    const initialTop = (await summary.boundingBox())!.y;
    pause = false; releaseRead();
    await expect(busy).toHaveCount(0);
    expect(Math.abs((await summary.boundingBox())!.y - initialTop)).toBeLessThan(1);

    gate = new Promise<void>(resolve => { releaseRead = resolve; }); pause = true;
    const search = page.getByRole("textbox", { name: "Search by name or SKU...", exact: true });
    await search.fill("cement");
    await expect(busy).toBeVisible();
    await expect(page.getByText("Displayed data has not been refreshed.", { exact: true })).toHaveCount(0);
    expect(Math.abs((await summary.boundingBox())!.y - initialTop)).toBeLessThan(1);
    pause = false; releaseRead();
    await expect(busy).toHaveCount(0);
    expect(Math.abs((await summary.boundingBox())!.y - initialTop)).toBeLessThan(1);

    fail = true;
    await search.fill("steel");
    const error = page.getByRole("alert").filter({ hasText: "Could not load data" });
    await expect(error).toBeVisible();
    await expect(error).toContainText("Displayed data has not been refreshed.");
    fail = false;
    await error.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(error).toHaveCount(0);
  });
}

test("audit fixes keep company stock status consistent across split balances", async ({ page }) => {
  const state = baseAppState();
  state.materials[0].balances = [
    { location_id: locationId, quantity: 1, location: { code: "MAIN", name: "Main Warehouse" } },
    { location_id: "site", quantity: 25, location: { code: "SITE", name: "Site" } }
  ];
  await seedSignedInPage(page);
  await installAppRoutes(page, state);
  await page.goto("/");
  await page.getByRole("button", { name: "Open inventory", exact: true }).first().click();
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody .status-pill").filter({ hasText: "In Stock" })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Sort by Company stock status" })).toBeVisible();
  await page.screenshot({ path: "output/playwright/audit-inventory-after.png", fullPage: true });
  await page.getByRole("combobox", { name: "Inventory status", exact: true }).selectOption("low-stock");
  await expect(page.getByText("No inventory items match these filters.")).toBeVisible();
});

test("audit fixes select an outstanding receipt line and accept the exact decimal remainder", async ({ page }) => {
  const state = baseAppState();
  const po = state.purchaseOrders[1];
  po.status = "partial";
  po.lines = [
    { id: "completed", material_id: materialId, quantity_ordered: 1, quantity_received: 1, unit_price: 1 },
    { id: "remaining", material_id: materialId, quantity_ordered: 0.3, quantity_received: 0.1, unit_price: 1 }
  ];
  await seedSignedInPage(page);
  await installAppRoutes(page, state);
  await page.goto("/purchase-orders");
  await page.getByRole("row").filter({ hasText: po.po_number }).getByRole("button", { name: "Receive", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Receive purchase order" });
  await expect(dialog.getByRole("combobox", { name: "Line", exact: true })).toHaveValue("remaining");
  await expect(dialog.getByRole("combobox", { name: "Line", exact: true }).getByRole("option")).toHaveCount(2);
  await expect(dialog.getByRole("combobox", { name: "Purchase Order", exact: true }).getByRole("option")).toHaveCount(2);
  await dialog.getByRole("combobox", { name: "Location", exact: true }).selectOption(locationId);
  await dialog.getByLabel("Quantity Received", { exact: true }).fill("0.3");
  await expect(dialog.getByRole("button", { name: "Receive", exact: true })).toBeDisabled();
  await dialog.getByLabel("Quantity Received", { exact: true }).fill("0.2");
  await expect(dialog.getByRole("button", { name: "Receive", exact: true })).toBeEnabled();
  await page.screenshot({ path: "output/playwright/audit-receipt-after.png", fullPage: true });
  const request = page.waitForRequest(req => req.url().endsWith(`/api/purchase-orders/${po.id}/receive`) && req.method() === "POST");
  await dialog.getByRole("button", { name: "Receive", exact: true }).click();
  expect((await request).postDataJSON()).toEqual({ receipts: [{ po_line_id: "remaining", location_id: locationId, quantity_received: 0.2 }] });
  await expect(dialog).toBeHidden();
});

test("audit fixes show transfer stock before and after using the selected locations", async ({ page }) => {
  const state = baseAppState();
  state.locations.push({ id: "site", code: "SITE", name: "Site", is_active: true });
  state.materials[0].balances = [
    { location_id: locationId, quantity: 25, location: { code: "MAIN", name: "Main Warehouse" } },
    { location_id: "site", quantity: 1, location: { code: "SITE", name: "Site" } }
  ];
  await seedSignedInPage(page);
  await installAppRoutes(page, state);
  await page.goto("/stock-movements");
  await page.getByRole("button", { name: "Move Material", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Move Material" });
  await expect(dialog.getByRole("button", { name: "Add to Stock" })).toBeDisabled();
  await dialog.getByRole("combobox", { name: "Material", exact: true }).selectOption(materialId);
  await dialog.getByRole("combobox", { name: "Reason", exact: true }).selectOption("transfer");
  await dialog.getByRole("combobox", { name: "Transfer out", exact: true }).selectOption(locationId);
  await dialog.getByRole("combobox", { name: "Transfer to", exact: true }).selectOption("site");
  await dialog.getByLabel("Quantity", { exact: true }).fill("0.5");
  await expect(dialog.getByRole("status")).toContainText("25 → 24.5 BAG");
  await expect(dialog.getByRole("status")).toContainText("1 → 1.5 BAG");
  await expect(dialog.getByRole("button", { name: "Transfer stock" })).toBeEnabled();
  await page.screenshot({ path: "output/playwright/audit-transfer-after.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.getByRole("button", { name: "Transfer stock" }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole("button", { name: "Transfer stock" })).toBeInViewport();
  await page.screenshot({ path: "output/playwright/audit-transfer-mobile-after.png", fullPage: true });
});

test("audit fixes show customer-facing public copy in English and French", async ({ page }) => {
  for (const locale of ["en", "fr"]) {
    await page.goto("/france-pme");
    await page.getByRole("button", { name: locale.toUpperCase(), exact: true }).click();
    await expect(page.getByText(locale === "en" ? "15-day free trial" : "Essai gratuit 15 jours", { exact: false })).toBeVisible();
    for (const slug of ["construction-materiaux", "industrie-atelier", "maintenance-terrain"]) {
      await page.goto(`/france-pme/${slug}`);
      await expect(page.getByText(locale === "en" ? "Example workflow" : "Exemple de parcours", { exact: true })).toBeVisible();
      await expect(page.getByText(/Keywords to test|Mots-clés à tester|What the page should promise|Ce que la page doit promettre/)).toHaveCount(0);
    }
    await page.screenshot({ path: `output/playwright/audit-public-${locale}-after.png`, fullPage: true });
    await page.goto("/france-pme/checklist-audit-stock");
    await expect(page.locator("main ol li")).toHaveCount(20);
    await expect(page.locator("main")).not.toContainText(/CAC|qualified leads|leads qualifiés/);
    for (const route of ["/privacy", "/terms"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { name: locale === "en" ? "Document in preparation" : "Document en préparation" })).toBeVisible();
      await expect(page.locator("main")).not.toContainText(/docs\/|Do not enable paid self-service/);
    }
  }
});

test("purchase orders and owner billing actions follow the critical path", async ({ page }) => {
  const state = baseAppState();
  await seedSignedInPage(page);
  await installAppRoutes(page, state);

  await page.goto("/purchase-orders", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Mark Sent" }).click();
  await expect(page.locator("tr", { hasText: "PO-2001" })).toContainText("SENT");

  await page.goto("/account", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Subscription" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel renewal" }).click();
  await expect(page.getByText("Reactivate")).toBeVisible();
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByRole("button", { name: "Cancel renewal" })).toBeVisible();
});

test("members table keeps the desktop and mobile visual baseline", async ({ page }) => {
  await seedSignedInPage(page);
  await installAppRoutes(page, baseAppState());

  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.goto("/members", { waitUntil: "domcontentloaded" });
  const membersTable = page.getByTestId("members-section").locator("table").first();
  await expect(membersTable).toBeVisible();
  await page.mouse.move(1279, 1199);
  await expect.soft(membersTable).toHaveScreenshot("members-desktop.png", { animations: "disabled" });

  await page.setViewportSize({ width: 375, height: 1200 });
  await page.mouse.move(374, 1199);
  await expect.soft(membersTable).toHaveScreenshot("members-mobile.png", { animations: "disabled" });
});

test("landing shell keeps the desktop and mobile visual baseline", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const landing = page.locator("body");
  await expect(landing).toHaveScreenshot("landing-desktop.png", { animations: "disabled" });

  await page.setViewportSize({ width: 375, height: 1200 });
  await expect(landing).toHaveScreenshot("landing-mobile.png", { animations: "disabled" });
});

test("public page responsive shells keep the desktop and mobile visual baseline", async ({ page }) => {
  for (const path of ["/about", "/contact", "/pricing"]) {
    await page.setViewportSize({ width: 1280, height: 1200 });
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toHaveScreenshot(`${path.slice(1)}-desktop.png`, { animations: "disabled", caret: "initial" });

    await page.setViewportSize({ width: 375, height: 1200 });
    await expect(page.locator("body")).toHaveScreenshot(`${path.slice(1)}-mobile.png`, { animations: "disabled", caret: "initial" });
  }
});

test("Industrial Command keeps public and working screens within the viewport", async ({ page }) => {
  test.setTimeout(180_000);
  await seedSignedInPage(page);
  await installAppRoutes(page, baseAppState());
  await page.route("**/api/replenishment?*", route => route.fulfill({ json: { data: {
    rows: [{ material_id: materialId, sku: "MAT-100", name: "Masonry Cement", uom: "BAG",
      min_stock: "30", target_stock: "50", on_hand: "26", confirmed_incoming: "0",
      draft_planned: "0", suggested_order: "24", supplier_id: supplierId, currency: "EUR",
      unit_price: "18", uncertain: false, state: "ready", snapshot_token: "visual-fixture", orders: [] }],
    total: 1, counts: { ready: 1, review: 0, setup: 0, draft: 0, covered: 0 }, can_write: true
  } } }));
  await page.route("**/api/platform/me", route => route.fulfill({ json: { isPlatformAdmin: true, role: "admin" } }));
  await page.route("**/api/platform/overview*", route => route.fulfill({ json: {
    metrics: { totalOrganizations: 1, registeredUsers: 2, tenantUsers: 2, totalMaterials: 1,
      totalLocations: 1, totalStockMovements: 1, totalPurchaseOrders: 2, openPurchaseOrders: 2 },
    tenants: [], recentAudit: []
  } }));
  const routes = ["/", "/about", "/contact", "/pricing", "/privacy", "/terms", "/security",
    "/france-pme", "/france-pme/construction-materiaux", "/france-pme/industrie-atelier",
    "/france-pme/maintenance-terrain", "/france-pme/checklist-audit-stock", "/forgot-password",
    "/reset-password", "/inventory", "/materials", "/stock-movements", "/locations",
    "/vendors", "/purchase-orders", "/members", "/workflows", "/account", "/payment",
    "/replenishment", "/platform"];
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of routes) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.locator("h1").first()).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(path);
      const navigation = page.getByRole("navigation", { name: "LockStock", exact: true });
      if (await navigation.count()) {
        const overlaps = await navigation.locator("a").evaluateAll(links => links.slice(1).some((link, index) =>
          (() => {
            const a = link.getBoundingClientRect();
            const b = links[index].getBoundingClientRect();
            return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
          })()));
        expect.soft(overlaps, `${path} navigation links at ${width}px must not overlap`).toBe(false);
      }
      if (path === "/platform") await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect.soft(overflow, `${path} at ${width}px must scroll tables internally`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `.superpowers/industrial-command/screenshots/${process.platform}/${width}-${path.slice(1).replaceAll("/", "-") || "home"}.png`, fullPage: true });
    }
  }
  await page.goto("/inventory", { waitUntil: "networkidle" });
  await revealMobileNavigation(page);
  await page.getByRole("button", { name: "FR", exact: true }).click();
  const frenchNav = page.getByRole("navigation", { name: "LockStock", exact: true });
  await expect(frenchNav.getByRole("link", { name: "Réapprovisionnement", exact: true })).toHaveAttribute("href", "/replenishment");
  const frenchOverlaps = await frenchNav.locator("a").evaluateAll(links => links.slice(1).some((link, index) =>
    (() => {
            const a = link.getBoundingClientRect();
            const b = links[index].getBoundingClientRect();
            return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
          })()));
  expect(frenchOverlaps).toBe(false);
  await page.screenshot({ path: `.superpowers/industrial-command/screenshots/${process.platform}/375-fr-inventory.png`, fullPage: true });
});

test("Industrial Command account anchors and campaign CTAs stay readable", async ({ page }) => {
  const readContrast = (element: Element) => {
    const style = getComputedStyle(element);
    const luminance = (color: string) => {
      const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => v / 255)
        .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    };
    let backdrop = element;
    while (getComputedStyle(backdrop).backgroundColor === "rgba(0, 0, 0, 0)" && backdrop.parentElement) backdrop = backdrop.parentElement;
    const a = luminance(style.color), b = luminance(getComputedStyle(backdrop).backgroundColor);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  };
  await seedSignedInPage(page);
  await installAppRoutes(page, baseAppState());
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/account", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /^Security$/ }).click();
    const heading = await page.locator("#account-security h3").boundingBox();
    const header = await page.locator(".shell-nav").boundingBox();
    if (width > 980) {
      expect.soft(heading!.x, `Security heading must clear the sidebar at ${width}px`).toBeGreaterThanOrEqual(header!.x + header!.width + 8);
    } else {
      expect.soft(heading!.y, `Security heading must clear the sticky header at ${width}px`).toBeGreaterThanOrEqual(header!.y + header!.height + 8);
    }
  }
  await page.goto("/france-pme", { waitUntil: "networkidle" });
  const ctas = page.locator('a[class*="primaryLink"]');
  expect(await ctas.count()).toBeGreaterThan(0);
  for (const cta of await ctas.all()) {
    const contrast = await cta.evaluate(readContrast);
    expect.soft(contrast, "Campaign CTA text contrast").toBeGreaterThanOrEqual(4.5);
  }
  const secondaryCtas = page.locator('section[class*="hero"] a.ghost-btn:not([class*="primaryLink"])');
  expect(await secondaryCtas.count()).toBeGreaterThan(0);
  for (const cta of await secondaryCtas.all()) {
    expect.soft(await cta.evaluate(readContrast), "Secondary campaign CTA text contrast on dark hero").toBeGreaterThanOrEqual(4.5);
  }
  await page.goto("/account", { waitUntil: "networkidle" });
  const cancel = page.getByRole("button", { name: "Cancel renewal", exact: true });
  await cancel.hover();
  expect.soft(await cancel.evaluate(readContrast), "Cancel renewal hover contrast").toBeGreaterThanOrEqual(4.5);
});
