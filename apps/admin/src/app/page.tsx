"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  discountPercent,
  formatInr,
  type AdminOrder,
  type Merchant,
  type AdminStats,
  type Banner,
  type Category,
  type DynamicCoupon,
  type OrderStatus,
  type Product,
  type RiderProfile,
  type SupportClaim,
} from "@omino/shared";
import { API_URL } from "@/lib/api";
import {
  notifyBrowser,
  playChime,
  requestNotificationPermission,
} from "@/lib/sound";

type AdminTab =
  | "orders"
  | "products"
  | "procurement"
  | "riders"
  | "coupons"
  | "claims"
  | "notifications"
  | "banners"
  | "areas"
  | "refunds";

type RefundLedgerRow = {
  id: string;
  userId: string;
  orderId: string | null;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  amountPaise: number;
  currency: string;
  purpose: string;
  paymentStatus: string;
  paidAt: string | null;
  refundedAt: string | null;
  walletCreditedAt: string | null;
  gatewayRefundId: string | null;
  gatewayRefundStatus: string | null;
  gatewayRefundAmountPaise: number | null;
  gatewayRefundUpdatedAt: string | null;
  refundReason?: string | null;
  refundAdminName?: string | null;
  refundAdminId?: string | null;
  refundAuditStatus?: string | null;
  refundAuditCreatedAt?: string | null;
  refundAuditUpdatedAt?: string | null;
  customerPhone: string;
  customerName: string | null;
};

type InventoryMovement = {
  id: string;
  productId: string;
  productName: string;
  movementType: string;
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  actorLabel: string;
  createdAt: string;
};

type InventoryForecastPayload = {
  lookbackDays: number;
  targetCoverDays: number;
  generatedAt: string;
  products: {
    productId: string; name: string; stock: number; soldLast30Days: number;
    averageDailySales: number; daysRemaining: number | null; recommendedReorder: number;
    status: "out_of_stock" | "critical" | "reorder" | "plan" | "healthy";
  }[];
  summary: { outOfStock: number; critical: number; reorder: number; recommendedUnits: number };
};

type ProcurementPayload = {
  suppliers: { id: string; name: string; contactName: string; phone: string; email: string; address: string; isActive: boolean }[];
  purchaseOrders: {
    id: string; supplierId: string; supplierName: string; status: string; reference: string;
    notes: string; totalCostPaise: number; createdAt: string; receivedAt: string | null;
    items: { id: string; productId: string; productName: string; unit: string; quantityOrdered: number; quantityReceived: number; unitCostPaise: number }[];
  }[];
};

type InventoryAnalyticsPayload = {
  movementCount: number;
  sold: number;
  restocked: number;
  returned: number;
  adjustmentCount: number;
  adjustmentUnits: number;
  daily: { date: string; sold: number; restocked: number }[];
  topSelling: { name: string; quantity: number }[];
  topRestocked: { name: string; quantity: number }[];
};

type OverviewPayload = {
  stats: AdminStats;
  inventoryMovements?: InventoryMovement[];
  products: Product[];
  orders: AdminOrder[];
  categories: Category[];
  banners: Banner[];
  merchants: Merchant[];
  coupons?: DynamicCoupon[];
  claims?: SupportClaim[];
  riders?: RiderProfile[];
};

const ORDER_STATUSES: OrderStatus[] = [
  "placed",
  "packing",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

export default function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminInfo, setAdminInfo] = useState<{
    email: string;
    name: string;
    role: string;
  } | null>(null);
  const [tab, setTab] = useState<AdminTab>("orders");
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderPage, setOrderPage] = useState(0);
  const [orderTotal, setOrderTotal] = useState(0);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const ordersPerPage = 25;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refunds, setRefunds] = useState<RefundLedgerRow[]>([]);
  const [refundsLoading, setRefundsLoading] = useState(false);
  const [refundsError, setRefundsError] = useState<string | null>(null);
  const [refundSearch, setRefundSearch] = useState("");
  const [refundStatusFilter, setRefundStatusFilter] = useState("all");
  const [reconcilingRefund, setReconcilingRefund] = useState<string | null>(null);
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});

  const [prodSearch, setProdSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [movementSearch, setMovementSearch] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState("all");
  const [movementFrom, setMovementFrom] = useState("");
  const [movementTo, setMovementTo] = useState("");
  const [movementPage, setMovementPage] = useState(0);
  const [inventoryHistory, setInventoryHistory] = useState<InventoryMovement[]>([]);
  const [inventoryHistoryTotal, setInventoryHistoryTotal] = useState(0);
  const [inventoryHistoryLoading, setInventoryHistoryLoading] = useState(false);
  const [inventoryHistoryError, setInventoryHistoryError] = useState<string | null>(null);
  const [inventoryAnalytics, setInventoryAnalytics] = useState<InventoryAnalyticsPayload | null>(null);
  const [inventoryForecast, setInventoryForecast] = useState<InventoryForecastPayload | null>(null);
  const [inventoryForecastLoading, setInventoryForecastLoading] = useState(false);
  const [inventoryForecastError, setInventoryForecastError] = useState<string | null>(null);
  const [procurement, setProcurement] = useState<ProcurementPayload>({ suppliers: [], purchaseOrders: [] });
  const [procurementLoading, setProcurementLoading] = useState(false);
  const [procurementError, setProcurementError] = useState<string | null>(null);
  const [supplierForm, setSupplierForm] = useState({ name: "", contactName: "", phone: "", email: "", address: "" });
  const [supplierEditingId, setSupplierEditingId] = useState<string | null>(null);
  const [purchaseDraft, setPurchaseDraft] = useState({
    supplierId: "", reference: "", notes: "",
    items: [{ productId: "", quantity: "10", unitCostRupees: "0" }],
  });
  const [procurementBusy, setProcurementBusy] = useState(false);
  const [receiveQuantities, setReceiveQuantities] = useState<Record<string, string>>({});
  const [inventoryAnalyticsLoading, setInventoryAnalyticsLoading] = useState(false);
  const [inventoryAnalyticsError, setInventoryAnalyticsError] = useState<string | null>(null);
  const [showNewProd, setShowNewProd] = useState(false);
  const [newMerchant, setNewMerchant] = useState({ name: "", phone: "", email: "", address: "" });
  const [merchantBusy, setMerchantBusy] = useState(false);
  const [newProd, setNewProd] = useState({
    name: "",
    brand: "Farmcart",
    unit: "500 g",
    emoji: "🥬",
    tint: "#EFEDFF",
    priceRupees: "49",
    mrpRupees: "59",
    stock: "24",
    merchantId: "",
    categoryId: "",
    imageDataUrl: null as string | null,
  });

  const [newBanner, setNewBanner] = useState({
    title: "",
    subtitle: "",
    tint: "#1f4d3a",
    emoji: "🧺",
  });

  const [newArea, setNewArea] = useState({
    pincode: "",
    city: "Bengaluru",
    storeName: "",
    etaMinutes: "10",
  });

  const [broadcast, setBroadcast] = useState({
    title: "",
    body: "",
    userId: "",
  });

  const [newCoupon, setNewCoupon] = useState({
    code: "",
    label: "",
    description: "",
    discountType: "flat" as "flat" | "percent" | "free_delivery",
    discountValueRupees: "40",
    maxDiscountRupees: "60",
    minOrderRupees: "199",
  });

  const [newRider, setNewRider] = useState({
    name: "",
    phone: "",
    email: "",
    password: "",
    vehicle: "EV Scooter · KA-01-EV-1010",
    pincode: "560034",
  });

  const [editModal, setEditModal] = useState<{
    product: Product;
    priceRupees: string;
    mrpRupees: string;
    discountPct: string;
    stock: string;
    isBestseller: boolean;
    isDeal: boolean;
    imageDataUrl?: string | null;
  } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  function compressProductPhoto(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 700;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        img.onerror = () => reject(new Error("Invalid image file"));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error("Could not read file"));
      reader.readAsDataURL(file);
    });
  }

  const openEditProductModal = (p: Product) => {
    const price = Math.round(p.pricePaise / 100);
    const mrp = Math.round(p.mrpPaise / 100);
    const pct = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
    setEditModal({
      product: p,
      priceRupees: String(price),
      mrpRupees: String(mrp),
      discountPct: String(pct),
      stock: String(p.stock),
      isBestseller: false,
      isDeal: p.mrpPaise > p.pricePaise,
      imageDataUrl: undefined,
    });
  };

  async function downloadInventoryMovementsCsv() {
    try {
      const params = new URLSearchParams({
        type: movementTypeFilter, search: movementSearch.trim(), from: movementFrom,
        to: movementTo, limit: "500", offset: "0",
      });
      const first = await adminFetch<{ movements: InventoryMovement[]; total: number }>(
        `/admin/inventory/movements?${params.toString()}`,
      );
      const allRows = [...first.movements];
      for (let offset = allRows.length; offset < first.total; offset += 500) {
        params.set("offset", String(offset));
        const page = await adminFetch<{ movements: InventoryMovement[] }>(
          `/admin/inventory/movements?${params.toString()}`,
        );
        allRows.push(...page.movements);
      }
      const rows = [
        ["Movement ID", "Product ID", "Product", "Action", "Quantity change", "Quantity before", "Quantity after", "Reason", "Actor", "Created at"],
        ...allRows.map((movement) => [
          movement.id, movement.productId, movement.productName, movement.movementType,
          movement.quantityDelta, movement.quantityBefore, movement.quantityAfter,
          movement.reason, movement.actorLabel, movement.createdAt,
        ]),
      ];
      const escapeCsv = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
      const csv = "\uFEFF" + rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `omino-inventory-activity-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(`Exported ${allRows.length} inventory records`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not export inventory history");
    }
  }

  function downloadSampleProductsXlsx() {
    const ws = XLSX.utils.json_to_sheet([
      {
        name: "Organic Honey",
        brand: "OMINO Pure",
        unit: "250 g",
        emoji: "🍯",
        tint: "#FFF8E1",
        priceRupees: 149,
        mrpRupees: 199,
        stock: 30,
        category: "dairy",
      },
      {
        name: "Paracetamol 650mg",
        brand: "Dolo",
        unit: "15 tabs",
        emoji: "💊",
        tint: "#FCE8EC",
        priceRupees: 30,
        mrpRupees: 35,
        stock: 50,
        category: "pain-fever",
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");
    XLSX.writeFile(wb, "omino-products-sample.xlsx");
  }

  function downloadSampleRidersXlsx() {
    const ws = XLSX.utils.json_to_sheet([
      {
        name: "Rahul V.",
        phone: "+91 98450 55667",
        vehicle: "EV Scooter · KA-01-EV-8821",
        pincode: "560034",
      },
      {
        name: "Manoj K.",
        phone: "+91 99001 77880",
        vehicle: "EV Bike · KA-05-EV-3344",
        pincode: "560038",
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Riders");
    XLSX.writeFile(wb, "omino-riders-sample.xlsx");
  }

  async function handleBulkProductsUpload(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBulkBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const items = rows
        .map((r) => {
          const name = String(r.name ?? r.Name ?? "").trim();
          const priceRupees = Number(
            r.priceRupees ?? r.price ?? r.Price ?? 0,
          );
          const mrpRupees = Number(
            r.mrpRupees ?? r.mrp ?? r.MRP ?? priceRupees,
          );
          return {
            name,
            brand: String(r.brand ?? r.Brand ?? "OMINO").trim() || "OMINO",
            unit: String(r.unit ?? r.Unit ?? "1 pc").trim() || "1 pc",
            emoji: String(r.emoji ?? r.Emoji ?? "📦").trim() || "📦",
            tint: String(r.tint ?? r.Tint ?? "#EFEDFF").trim() || "#EFEDFF",
            pricePaise: Math.max(100, Math.round(priceRupees * 100)),
            mrpPaise: Math.max(100, Math.round(mrpRupees * 100)),
            stock: Math.max(0, Math.round(Number(r.stock ?? r.Stock ?? 20))),
            categoryHint: String(
              r.category ?? r.Category ?? r.categorySlug ?? "",
            ).trim(),
          };
        })
        .filter((i) => i.name.length >= 2 && i.pricePaise >= 100);

      if (items.length === 0) {
        throw new Error("No valid product rows found in Excel/CSV");
      }
      const res = await adminFetch<{ createdCount: number }>(
        "/admin/products/bulk",
        {
          method: "POST",
          body: JSON.stringify({ items }),
        },
      );
      notify(`Imported ${res.createdCount} products from Excel!`);
      loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Excel import failed");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkRidersUpload(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBulkBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const ridersList = rows
        .map((r) => ({
          name: String(r.name ?? r.Name ?? "").trim(),
          phone: String(r.phone ?? r.Phone ?? "").trim(),
          vehicle:
            String(r.vehicle ?? r.Vehicle ?? "EV Scooter").trim() ||
            "EV Scooter",
          pincode: String(r.pincode ?? r.Pincode ?? "560034")
            .replace(/\D/g, "")
            .slice(0, 6),
        }))
        .filter(
          (r) =>
            r.name.length >= 2 &&
            r.phone.length >= 6 &&
            r.pincode.length === 6,
        );

      if (ridersList.length === 0) {
        throw new Error(
          "No valid rider rows found (need name, phone, vehicle, 6-digit pincode)",
        );
      }
      const res = await adminFetch<{ createdCount: number }>(
        "/admin/riders/bulk",
        {
          method: "POST",
          body: JSON.stringify({ riders: ridersList }),
        },
      );
      notify(`Registered ${res.createdCount} riders from Excel!`);
      loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Rider Excel import failed");
    } finally {
      setBulkBusy(false);
    }
  }

  const prevOrderCountRef = useRef<number | null>(null);
  const ordersRequestRef = useRef(0);
  const overviewRequestRef = useRef(0);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const adminFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}, tokenOverride?: string) => {
      const token = tokenOverride ?? adminToken;
      const res = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init.headers ?? {}),
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          try {
            window.sessionStorage.removeItem("omino_admin_token");
          } catch {
            // ignore
          }
          setAdminToken(null);
        }
        throw new Error(json.error ?? `Request failed (${res.status})`);
      }
      return json as T;
    },
    [adminToken],
  );

  const loadOrders = useCallback(async (requestedPage: number) => {
    const requestId = ++ordersRequestRef.current;
    const safeRequestedPage = Math.max(0, Math.floor(requestedPage));
    setOrdersLoading(true);
    try {
      let page = safeRequestedPage;
      let result = await adminFetch<{ orders: AdminOrder[]; total: number; limit: number; offset: number }>(
        `/admin/orders?limit=${ordersPerPage}&offset=${page * ordersPerPage}`,
      );
      if (requestId !== ordersRequestRef.current) return;

      // If orders were deleted while an admin was viewing the last page, load
      // the new last page immediately instead of leaving an empty page visible.
      const lastPage = Math.max(0, Math.ceil(result.total / ordersPerPage) - 1);
      if (page > lastPage) {
        page = lastPage;
        result = await adminFetch<{ orders: AdminOrder[]; total: number; limit: number; offset: number }>(
          `/admin/orders?limit=${ordersPerPage}&offset=${page * ordersPerPage}`,
        );
        if (requestId !== ordersRequestRef.current) return;
      }

      if (prevOrderCountRef.current !== null && result.total > prevOrderCountRef.current) {
        playChime("order");
        notifyBrowser(
          "New OMINO Order!",
          page === 0 && result.orders[0]
            ? `Order #${result.orders[0].id.slice(0, 8)} just arrived.`
            : "A new order just arrived.",
        );
      }
      prevOrderCountRef.current = result.total;
      setOrders(result.orders);
      setOrderTotal(result.total);
      setOrderPage(page);
      setData((previous) =>
        previous
          ? { ...previous, stats: { ...previous.stats, totalOrders: result.total } }
          : previous,
      );
    } catch (err) {
      if (requestId === ordersRequestRef.current) {
        notify(err instanceof Error ? err.message : "Could not load orders");
      }
    } finally {
      if (requestId === ordersRequestRef.current) setOrdersLoading(false);
    }
  }, [adminFetch, notify]);

  const loadInventoryHistory = useCallback(async () => {
    setInventoryHistoryLoading(true);
    setInventoryHistoryError(null);
    try {
      const params = new URLSearchParams({
        type: movementTypeFilter, search: movementSearch.trim(),
        from: movementFrom, to: movementTo, limit: "100",
        offset: String(movementPage * 100),
      });
      const result = await adminFetch<{ movements: InventoryMovement[]; total: number }>(
        `/admin/inventory/movements?${params.toString()}`,
      );
      setInventoryHistory(result.movements);
      setInventoryHistoryTotal(result.total);
    } catch (err) {
      setInventoryHistoryError(err instanceof Error ? err.message : "Could not load inventory history");
    } finally {
      setInventoryHistoryLoading(false);
    }
  }, [adminFetch, movementFrom, movementPage, movementSearch, movementTo, movementTypeFilter]);

  useEffect(() => {
    if (adminToken && tab === "products") void loadInventoryHistory();
  }, [adminToken, tab, loadInventoryHistory]);

  const loadInventoryAnalytics = useCallback(async () => {
    setInventoryAnalyticsLoading(true);
    setInventoryAnalyticsError(null);
    try {
      const params = new URLSearchParams({ from: movementFrom, to: movementTo });
      const result = await adminFetch<InventoryAnalyticsPayload>(`/admin/inventory/analytics?${params.toString()}`);
      setInventoryAnalytics(result);
    } catch (err) {
      setInventoryAnalyticsError(err instanceof Error ? err.message : "Could not load inventory analytics");
    } finally {
      setInventoryAnalyticsLoading(false);
    }
  }, [adminFetch, movementFrom, movementTo]);

  useEffect(() => {
    if (adminToken && tab === "products") void loadInventoryAnalytics();
  }, [adminToken, tab, loadInventoryAnalytics]);

  const loadInventoryForecast = useCallback(async () => {
    setInventoryForecastLoading(true);
    setInventoryForecastError(null);
    try {
      const result = await adminFetch<InventoryForecastPayload>("/admin/inventory/forecast");
      setInventoryForecast(result);
    } catch (err) {
      setInventoryForecastError(err instanceof Error ? err.message : "Could not load inventory forecast");
    } finally {
      setInventoryForecastLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    if (adminToken && tab === "products") void loadInventoryForecast();
  }, [adminToken, tab, loadInventoryForecast]);

  const loadProcurement = useCallback(async () => {
    setProcurementLoading(true);
    setProcurementError(null);
    try {
      const result = await adminFetch<ProcurementPayload>("/admin/procurement");
      setProcurement(result);
      setPurchaseDraft((previous) => ({
        ...previous,
        supplierId: previous.supplierId || result.suppliers[0]?.id || "",
      }));
    } catch (err) {
      setProcurementError(err instanceof Error ? err.message : "Could not load procurement data");
    } finally {
      setProcurementLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    const firstProductId = data?.products[0]?.id;
    if (!firstProductId) return;
    setPurchaseDraft((previous) => ({
      ...previous,
      items: previous.items.map((item) => ({ ...item, productId: item.productId || firstProductId })),
    }));
  }, [data?.products]);

  useEffect(() => {
    if (adminToken && tab === "procurement") void loadProcurement();
  }, [adminToken, tab, loadProcurement]);

  const loadRefunds = useCallback(async () => {
    setRefundsLoading(true);
    setRefundsError(null);
    try {
      const result = await adminFetch<{ refunds: RefundLedgerRow[] }>("/admin/payments/refunds");
      setRefunds(result.refunds ?? []);
    } catch (err) {
      setRefundsError(err instanceof Error ? err.message : "Could not load refund ledger");
    } finally {
      setRefundsLoading(false);
    }
  }, [adminFetch]);

  const loadOverview = useCallback(
    async (keyOverride?: string) => {
      const requestId = ++overviewRequestRef.current;
      const requestToken = keyOverride ?? adminToken;
      if (!requestToken) return;
      setLoading(true);
      setError(null);
      try {
        const res = await adminFetch<OverviewPayload>(
          "/admin/overview",
          {},
          requestToken,
        );
        if (requestId !== overviewRequestRef.current) return;
        if (
          prevOrderCountRef.current !== null &&
          res.stats.totalOrders > prevOrderCountRef.current
        ) {
          playChime("order");
          notifyBrowser(
            "New OMINO Order!",
            `Order #${res.orders[0]?.id.slice(0, 8) ?? ""} just arrived.`,
          );
        }
        prevOrderCountRef.current = res.stats.totalOrders;
        setData(res);
        setOrders(res.orders);
        setOrderTotal(res.stats.totalOrders);
        setOrderPage(0);
        const firstSub = res.categories[0]?.children?.[0]?.id ?? "";
        setNewProd((prev) =>
          prev.categoryId ? prev : { ...prev, categoryId: firstSub },
        );
      } catch (err) {
        if (requestId === overviewRequestRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load admin");
        }
      } finally {
        if (requestId === overviewRequestRef.current) setLoading(false);
      }
    },
    [adminFetch, adminToken],
  );

  useEffect(() => {
    if (adminToken && tab === "refunds") void loadRefunds();
  }, [adminToken, tab, loadRefunds]);

  useEffect(() => {
    try {
      const t = window.sessionStorage.getItem("omino_admin_token");
      if (t) {
        setAdminToken(t);
        void adminFetch<{ admin: { email: string; name: string; role: string } | null }>(
          "/admin/auth/me",
          {},
          t,
        )
          .then((res) => {
            if (res.admin) setAdminInfo(res.admin);
            return loadOverview(t);
          })
          .catch(() => {
            setAdminToken(null);
          });
      }
    } catch {
      // ignore
    }
  }, [adminFetch, loadOverview]);

  useEffect(() => {
    // Refresh only the current order page instead of downloading the full overview.
    if (!adminToken || tab !== "orders") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadOrders(orderPage);
    }, 10000);
    return () => clearInterval(timer);
  }, [adminToken, tab, orderPage, loadOrders]);

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault(); setProcurementBusy(true);
    try {
      await adminFetch(supplierEditingId ? `/admin/suppliers/${supplierEditingId}` : "/admin/suppliers", {
        method: supplierEditingId ? "PATCH" : "POST",
        body: JSON.stringify(supplierForm),
      });
      setSupplierForm({ name: "", contactName: "", phone: "", email: "", address: "" });
      setSupplierEditingId(null);
      notify(supplierEditingId ? "Supplier updated" : "Supplier created");
      await loadProcurement();
    } catch (err) { notify(err instanceof Error ? err.message : "Could not save supplier"); }
    finally { setProcurementBusy(false); }
  }

  async function toggleSupplierActive(supplier: ProcurementPayload["suppliers"][number]) {
    setProcurementBusy(true);
    try {
      await adminFetch(`/admin/suppliers/${supplier.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !supplier.isActive }),
      });
      if (purchaseDraft.supplierId === supplier.id && supplier.isActive) {
        setPurchaseDraft((previous) => ({ ...previous, supplierId: "" }));
      }
      notify(supplier.isActive ? "Supplier deactivated; purchase history retained" : "Supplier reactivated");
      await loadProcurement();
    } catch (err) { notify(err instanceof Error ? err.message : "Could not update supplier status"); }
    finally { setProcurementBusy(false); }
  }

  async function handleCreatePurchaseOrder(e: React.FormEvent) {
    e.preventDefault(); setProcurementBusy(true);
    try {
      const items = purchaseDraft.items.map((item) => ({
        productId: item.productId, quantity: Number(item.quantity),
        unitCostPaise: Math.round(Number(item.unitCostRupees) * 100),
      }));
      await adminFetch("/admin/purchase-orders", { method: "POST", body: JSON.stringify({
        supplierId: purchaseDraft.supplierId, reference: purchaseDraft.reference,
        notes: purchaseDraft.notes, items,
      }) });
      setPurchaseDraft((previous) => ({ ...previous, reference: "", notes: "",
        items: [{ productId: data?.products[0]?.id ?? "", quantity: "10", unitCostRupees: "0" }] }));
      notify("Purchase order created"); await loadProcurement();
    } catch (err) { notify(err instanceof Error ? err.message : "Could not create purchase order"); }
    finally { setProcurementBusy(false); }
  }

  async function receivePurchaseOrder(order: ProcurementPayload["purchaseOrders"][number]) {
    const received = order.items
      .map((item) => ({ itemId: item.id, quantity: Number(receiveQuantities[item.id] ?? 0) }))
      .filter((item) => Number.isSafeInteger(item.quantity) && item.quantity > 0);
    if (!received.length) {
      notify("Enter a received quantity for at least one product");
      return;
    }
    setProcurementBusy(true);
    try {
      await adminFetch(`/admin/purchase-orders/${order.id}/receive`, {
        method: "POST", body: JSON.stringify({ items: received }),
      });
      setReceiveQuantities((previous) => {
        const next = { ...previous };
        for (const item of received) delete next[item.itemId];
        return next;
      });
      notify(`Recorded ${received.reduce((sum, item) => sum + item.quantity, 0)} received units`);
      await Promise.all([loadProcurement(), loadOverview()]);
    } catch (err) { notify(err instanceof Error ? err.message : "Could not receive purchase order"); }
    finally { setProcurementBusy(false); }
  }

  async function cancelPurchaseOrder(order: ProcurementPayload["purchaseOrders"][number]) {
    const confirmed = window.confirm(
      `Cancel ${order.reference || `PO-${order.id.slice(0, 8)}`}? Already received stock will remain in inventory; only outstanding units will be cancelled.`,
    );
    if (!confirmed) return;
    setProcurementBusy(true);
    try {
      const result = await adminFetch<{ outstandingUnits: number; receivedUnits: number }>(
        `/admin/purchase-orders/${order.id}/cancel`,
        { method: "POST" },
      );
      notify(`Purchase order cancelled · ${result.outstandingUnits} outstanding units cancelled; ${result.receivedUnits} received units retained`);
      await loadProcurement();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not cancel purchase order");
    } finally {
      setProcurementBusy(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch(`${API_URL}/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Invalid email or password");
      }
      try {
        window.sessionStorage.setItem("omino_admin_token", json.token);
      } catch {
        // ignore
      }
      void requestNotificationPermission();
      setAdminToken(json.token);
      setAdminInfo(json.admin);
      setPassword("");
      await loadOverview(json.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    // Invalidate in-flight dashboard and paginated-order requests immediately.
    overviewRequestRef.current += 1;
    ordersRequestRef.current += 1;
    if (adminToken) {
      await fetch(`${API_URL}/admin/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => undefined);
    }
    try {
      window.sessionStorage.removeItem("omino_admin_token");
    } catch {
      // ignore
    }
    setAdminToken(null);
    setAdminInfo(null);
    setData(null);
  }

  const leafCategories = useMemo(() => {
    const list: { id: string; label: string }[] = [];
    for (const parent of data?.categories ?? []) {
      for (const child of parent.children ?? []) {
        list.push({ id: child.id, label: `${parent.name} → ${child.name}` });
      }
    }
    return list;
  }, [data?.categories]);

  const inventorySummary = useMemo(() => {
    const products = data?.products ?? [];
    return {
      total: products.length,
      low: products.filter((product) => product.stock > 0 && product.stock <= 10).length,
      out: products.filter((product) => product.stock <= 0).length,
    };
  }, [data?.products]);

  const supplierPerformance = useMemo(() => {
    const orders = procurement.purchaseOrders;
    const totalOrderedUnits = orders.reduce((sum, order) =>
      sum + order.items.reduce((lineSum, item) => lineSum + item.quantityOrdered, 0), 0);
    const totalReceivedUnits = orders.reduce((sum, order) =>
      sum + order.items.reduce((lineSum, item) => lineSum + item.quantityReceived, 0), 0);
    const totalSpendPaise = orders.reduce((sum, order) => sum + order.totalCostPaise, 0);
    const pendingOrders = orders.filter((order) => order.status === "ordered" || order.status === "partially_received").length;
    const suppliers = procurement.suppliers.map((supplier) => {
      const supplierOrders = orders.filter((order) => order.supplierId === supplier.id);
      const orderedUnits = supplierOrders.reduce((sum, order) =>
        sum + order.items.reduce((lineSum, item) => lineSum + item.quantityOrdered, 0), 0);
      const receivedUnits = supplierOrders.reduce((sum, order) =>
        sum + order.items.reduce((lineSum, item) => lineSum + item.quantityReceived, 0), 0);
      return {
        ...supplier,
        orderCount: supplierOrders.length,
        spendPaise: supplierOrders.reduce((sum, order) => sum + order.totalCostPaise, 0),
        pendingUnits: orderedUnits - receivedUnits,
        fillRate: orderedUnits ? Math.round((receivedUnits / orderedUnits) * 100) : null,
      };
    }).sort((a, b) => b.spendPaise - a.spendPaise);
    return {
      totalOrders: orders.length,
      pendingOrders,
      totalSpendPaise,
      fillRate: totalOrderedUnits ? Math.round((totalReceivedUnits / totalOrderedUnits) * 100) : 0,
      suppliers,
    };
  }, [procurement]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    const list = (data?.products ?? []).filter((product) => {
      if (stockFilter === "low" && !(product.stock > 0 && product.stock <= 10)) return false;
      if (stockFilter === "out" && product.stock > 0) return false;
      return !q ||
        product.name.toLowerCase().includes(q) ||
        product.brand.toLowerCase().includes(q) ||
        product.categoryName.toLowerCase().includes(q);
    });
    return list;
  }, [data?.products, prodSearch, stockFilter]);

  const filteredInventoryMovements = useMemo(() => {
    const query = movementSearch.trim().toLowerCase();
    return (data?.inventoryMovements ?? []).filter((movement) => {
      if (movementTypeFilter !== "all" && movement.movementType !== movementTypeFilter) {
        return false;
      }
      return !query ||
        movement.productName.toLowerCase().includes(query) ||
        movement.reason.toLowerCase().includes(query) ||
        movement.actorLabel.toLowerCase().includes(query);
    });
  }, [data?.inventoryMovements, movementSearch, movementTypeFilter]);



  if (!adminToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6FC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E5F2] bg-white p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="rounded-xl bg-[#17152B] px-3 py-1.5 text-lg font-black tracking-tight text-white">
              om<span className="text-[#6554D9]">ino</span> ADMIN
            </span>
            <span className="rounded-full bg-[#EFEDFF] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#6554D9]">
              Private Console
            </span>
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[#14181F]">
            Admin Sign In
          </h1>
          <p className="mt-1 text-xs text-[#706D83]">
            Sign in with your administrator email and password.
          </p>

          <form onSubmit={handleLogin} className="mt-4 space-y-3">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@omino.app"
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-[#6554D9] focus:outline-none"
            />
            <div className="flex gap-2"><input required type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete="current-password" className="min-w-0 flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm text-[#14181F] focus:border-[#6554D9] focus:outline-none" /><button type="button" onClick={() => setShowPassword(v => !v)} className="rounded-xl border border-zinc-300 px-3 py-2 text-xs font-bold text-[#6554D9]">{showPassword ? "Hide" : "Show"}</button></div>
            {authError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {authError}
              </div>
            )}
            <button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-xl bg-[#6554D9] py-2.5 text-sm font-extrabold text-white hover:bg-[#5141C5] disabled:opacity-60"
            >
              {authBusy ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6FC] text-[#14181F]">
      <header className="sticky top-0 z-30 border-b border-[#E8E5F2] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-[#17152B] px-3 py-1.5 text-lg font-black tracking-tight text-white">
              om<span className="text-[#6554D9]">ino</span> ADMIN
            </span>
            {adminInfo && (
              <span className="hidden text-xs font-bold text-[#706D83] sm:inline-block">
                {adminInfo.name} ({adminInfo.email})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadOverview()}
              className="rounded-lg border border-[#6554D9] bg-[#EFEDFF] px-3 py-1.5 text-xs font-extrabold text-[#6554D9]"
            >
              ↻ Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
            >
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="omino-page-enter mx-auto max-w-7xl space-y-6 px-4 py-6">
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
            {error}
          </div>
        )}

        {data?.stats && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: "Revenue",
                value: formatInr(data.stats.revenuePaise),
              },
              { label: "Total Orders", value: data.stats.totalOrders },
              { label: "Active Orders", value: data.stats.activeOrders },
              { label: "Products", value: data.stats.totalProducts },
              { label: "Out of Stock", value: data.stats.outOfStockCount },
              { label: "Service Hubs", value: data.stats.serviceAreasCount },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="omino-interactive-card rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#706D83]">
                  {kpi.label}
                </div>
                <div className="tabular-nums mt-1 text-xl font-black text-[#14181F]">
                  {kpi.value}
                </div>
              </div>
            ))}
          </section>
        )}

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "orders", label: `Orders (${orderTotal})` },
              {
                id: "products",
                label: `Products (${data?.products.length ?? 0})`,
              },
              { id: "procurement", label: "Suppliers & Purchase Orders" },
              {
                id: "riders",
                label: `Riders (${data?.riders?.length ?? 0})`,
              },
              {
                id: "coupons",
                label: `Coupons (${data?.coupons?.length ?? 0})`,
              },
              {
                id: "claims",
                label: `Claims (${data?.claims?.filter((c) => c.status === "open").length ?? 0})`,
              },
              {
                id: "notifications",
                label: "Broadcasts",
              },
              {
                id: "banners",
                label: `Banners (${data?.banners.length ?? 0})`,
              },
              {
                id: "areas",
                label: `Service Hubs (${data?.serviceAreas.length ?? 0})`,
              },
              { id: "refunds", label: `Refunds (${refunds.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                tab === t.id
                  ? "bg-[#6554D9] text-white shadow-xs"
                  : "border border-[#E8E5F2] bg-white text-[#706D83] hover:bg-zinc-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && !data ? (
          <div className="h-64 animate-pulse rounded-2xl bg-zinc-200" />
        ) : tab === "orders" ? (
          <section className="space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-[#E8E5F2] bg-white p-10 text-center text-sm text-[#706D83]">
                No orders yet.
              </div>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[#6554D9]">
                        #{order.id.slice(0, 8)} ·{" "}
                        {order.status.replaceAll("_", " ").toUpperCase()}
                      </div>
                      <div className="mt-0.5 text-sm font-extrabold text-[#14181F]">
                        {order.address.pincode} · {order.address.city}
                      </div>
                      <div className="text-xs text-[#706D83]">
                        {order.address.label}: {order.address.line1},{" "}
                        {order.address.pincode} ·{" "}
                        {order.paymentMethod.toUpperCase()} (
                        {order.paymentStatus})
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="tabular-nums text-base font-black text-[#14181F]">
                        {formatInr(order.bill.grandTotalPaise)}
                      </div>
                      <div className="text-[11px] text-[#706D83]">
                        {order.items.length} item
                        {order.items.length === 1 ? "" : "s"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
                    {ORDER_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/admin/orders/${order.id}/status`, {
                            method: "PATCH",
                            body: JSON.stringify({ status: st }),
                          });
                          notify(`Order #${order.id.slice(0, 8)} → ${st}`);
                          void loadOrders(orderPage);
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          order.status === st
                            ? "border-[#6554D9] bg-[#6554D9] text-white"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        {st.replaceAll("_", " ")}
                      </button>
                    ))}
                    {(data?.riders?.length ?? 0) > 0 && (
                      <select
                        defaultValue=""
                        onChange={async (e) => {
                          const riderId = e.target.value || null;
                          await adminFetch(
                            `/admin/orders/${order.id}/assign-rider`,
                            {
                              method: "PATCH",
                              body: JSON.stringify({ riderId }),
                            },
                          );
                          notify(`Updated rider for #${order.id.slice(0, 8)}`);
                          void loadOrders(orderPage);
                        }}
                        className="ml-auto rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#14181F]"
                      >
                        <option value="">
                          Rider: {order.tracking?.rider.name ?? "Auto"}
                        </option>
                        {(data?.riders ?? [])
                          .filter((r) => r.isActive)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              Assign {r.name} ({r.pincode})
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </div>
              ))
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E5F2] bg-white px-4 py-3">
              <div className="text-xs font-semibold text-[#706D83]" aria-live="polite">
                {orderTotal === 0 ? "No orders" : `Showing ${orderPage * ordersPerPage + 1}–${Math.min((orderPage + 1) * ordersPerPage, orderTotal)} of ${orderTotal} orders`}
                {ordersLoading ? " · Updating…" : ""}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" disabled={orderPage === 0 || ordersLoading} onClick={() => void loadOrders(orderPage - 1)} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold text-[#14181F] disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                <span className="min-w-16 text-center text-xs font-bold text-[#706D83]">Page {orderTotal === 0 ? 0 : orderPage + 1} / {Math.max(1, Math.ceil(orderTotal / ordersPerPage))}</span>
                <button type="button" disabled={(orderPage + 1) * ordersPerPage >= orderTotal || ordersLoading} onClick={() => void loadOrders(orderPage + 1)} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold text-[#14181F] disabled:cursor-not-allowed disabled:opacity-40">Next</button>
              </div>
            </div>
          </section>
        ) : tab === "products" ? (
          <section className="space-y-4">
            <form onSubmit={async (e) => { e.preventDefault(); setMerchantBusy(true); try { await adminFetch("/admin/merchants", { method: "POST", body: JSON.stringify(newMerchant) }); setNewMerchant({ name: "", phone: "", email: "", address: "" }); notify("Merchant added"); loadOverview(); } catch (err) { notify(err instanceof Error ? err.message : "Could not add merchant"); } finally { setMerchantBusy(false); } }} className="grid gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><h2 className="text-sm font-extrabold text-[#14181F]">Merchants</h2><p className="mt-1 text-xs text-[#706D83]">Add stores here, then assign each product to one of them.</p></div>
              <input required value={newMerchant.name} onChange={(e) => setNewMerchant((m) => ({ ...m, name: e.target.value }))} placeholder="Merchant name" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              <input value={newMerchant.phone} onChange={(e) => setNewMerchant((m) => ({ ...m, phone: e.target.value }))} placeholder="Contact phone" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              <input type="email" value={newMerchant.email} onChange={(e) => setNewMerchant((m) => ({ ...m, email: e.target.value }))} placeholder="Email (optional)" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              <input value={newMerchant.address} onChange={(e) => setNewMerchant((m) => ({ ...m, address: e.target.value }))} placeholder="Address (optional)" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              <button disabled={merchantBusy} className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{merchantBusy ? "Saving…" : "+ Add Merchant"}</button>
              <div className="sm:col-span-2 flex flex-wrap gap-2">{(data?.merchants ?? []).map((merchant) => <span key={merchant.id} className="rounded-lg bg-[#F4F2FF] px-3 py-1.5 text-xs font-bold text-[#5143B8]">{merchant.name}</span>)}</div>
            </form>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex w-full flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Search products by name, brand, or category..."
                  className="w-full min-w-[220px] max-w-md flex-1 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm focus:border-[#6554D9] focus:outline-none"
                />
                <select
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as "all" | "low" | "out")}
                  aria-label="Filter products by stock level"
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="all">All stock</option>
                  <option value="low">Low stock (1–10)</option>
                  <option value="out">Out of stock</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadSampleProductsXlsx}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-[#14181F] hover:bg-zinc-50"
                >
                  ⬇ Sample Excel
                </button>
                <label className="cursor-pointer rounded-xl border border-[#6554D9] bg-[#EFEDFF] px-3 py-2 text-xs font-extrabold text-[#6554D9] hover:bg-[#ddf7e8]">
                  {bulkBusy ? "Importing..." : "Upload Excel / CSV"}
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    disabled={bulkBusy}
                    onChange={handleBulkProductsUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewProd((v) => !v)}
                  className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white"
                >
                  {showNewProd ? "Cancel" : "+ Add Product"}
                </button>
              </div>
            </div>

            {showNewProd && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await adminFetch("/admin/products", {
                    method: "POST",
                    body: JSON.stringify({
                      name: newProd.name,
                      brand: newProd.brand,
                      unit: newProd.unit,
                      emoji: newProd.emoji,
                      tint: newProd.tint,
                      pricePaise: Math.round(Number(newProd.priceRupees) * 100),
                      mrpPaise: Math.round(Number(newProd.mrpRupees) * 100),
                      merchantId: newProd.merchantId,
                      categoryId: newProd.categoryId,
                      imageDataUrl: newProd.imageDataUrl,
                    }),
                  });
                  setShowNewProd(false);
                  setNewProd((p) => ({ ...p, name: "", imageDataUrl: null }));
                  notify("Product created");
                  loadOverview();
                }}
                className="grid gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 sm:grid-cols-4"
              >
                <input
                  required
                  value={newProd.name}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Product name"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  value={newProd.brand}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, brand: e.target.value }))
                  }
                  placeholder="Brand"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  value={newProd.unit}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, unit: e.target.value }))
                  }
                  placeholder="Unit (e.g. 500 g)"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  value={newProd.emoji}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, emoji: e.target.value }))
                  }
                  placeholder="Emoji"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  value={newProd.priceRupees}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, priceRupees: e.target.value }))
                  }
                  placeholder="Price (₹)"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  value={newProd.mrpRupees}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, mrpRupees: e.target.value }))
                  }
                  placeholder="MRP (₹)"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  value={newProd.stock}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, stock: e.target.value }))
                  }
                  placeholder="Stock"
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <select
                  required
                  value={newProd.merchantId}
                  onChange={(e) => setNewProd((p) => ({ ...p, merchantId: e.target.value }))}
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                >
                  <option value="">Choose merchant</option>
                  {(data?.merchants ?? []).filter((merchant) => merchant.isActive).map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.name}</option>)}
                </select>
                <select
                  value={newProd.categoryId}
                  onChange={(e) =>
                    setNewProd((p) => ({ ...p, categoryId: e.target.value }))
                  }
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                >
                  {leafCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
                  <label className="cursor-pointer rounded-xl border border-dashed border-[#6554D9] bg-[#EFEDFF] px-3.5 py-2 text-xs font-extrabold text-[#6554D9] hover:bg-[#ddf7e8]">
                    {newProd.imageDataUrl ? "Change Product Photo" : "Upload Product Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressProductPhoto(file);
                          setNewProd((p) => ({ ...p, imageDataUrl: dataUrl }));
                        } catch {
                          notify("Could not process photo");
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {newProd.imageDataUrl && (
                    <div className="flex items-center gap-2">
                      <img
                        src={newProd.imageDataUrl}
                        alt="Preview"
                        className="h-10 w-10 rounded-lg border border-zinc-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNewProd((p) => ({ ...p, imageDataUrl: null }))
                        }
                        className="text-xs font-bold text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white sm:col-span-4"
                >
                  Create Product
                </button>
              </form>
            )}

            <div className="grid gap-2 sm:grid-cols-3">
              <button type="button" onClick={() => setStockFilter("all")} className={`rounded-xl border p-3 text-left ${stockFilter === "all" ? "border-[#6554D9] bg-[#EFEDFF]" : "border-[#E8E5F2] bg-white"}`}>
                <div className="text-[10px] font-extrabold uppercase text-[#706D83]">Total products</div>
                <div className="mt-1 text-xl font-black text-[#14181F]">{inventorySummary.total}</div>
              </button>
              <button type="button" onClick={() => setStockFilter("low")} className={`rounded-xl border p-3 text-left ${stockFilter === "low" ? "border-amber-400 bg-amber-50" : "border-[#E8E5F2] bg-white"}`}>
                <div className="text-[10px] font-extrabold uppercase text-amber-700">Low stock · 1–10</div>
                <div className="mt-1 text-xl font-black text-amber-800">{inventorySummary.low}</div>
              </button>
              <button type="button" onClick={() => setStockFilter("out")} className={`rounded-xl border p-3 text-left ${stockFilter === "out" ? "border-red-400 bg-red-50" : "border-[#E8E5F2] bg-white"}`}>
                <div className="text-[10px] font-extrabold uppercase text-red-700">Out of stock</div>
                <div className="mt-1 text-xl font-black text-red-700">{inventorySummary.out}</div>
              </button>
            </div>
            <section className="space-y-4 rounded-2xl border border-[#E8E5F2] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#14181F]">Inventory analytics</h3>
                  <p className="mt-1 text-[11px] text-[#7A8491]">All-time totals or choose a date range. Aggregated across complete history.</p>
                </div>
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[10px] font-bold text-[#706D83]">{inventoryAnalytics?.movementCount.toLocaleString() ?? "—"} movements</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[10px] font-bold text-[#706D83]">From <input type="date" value={movementFrom} onChange={(event) => setMovementFrom(event.target.value)} className="ml-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" /></label>
                <label className="text-[10px] font-bold text-[#706D83]">To <input type="date" min={movementFrom || undefined} value={movementTo} onChange={(event) => setMovementTo(event.target.value)} className="ml-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" /></label>
                {(movementFrom || movementTo) && <button type="button" onClick={() => { setMovementFrom(""); setMovementTo(""); }} className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold">All time</button>}
                <button type="button" onClick={() => void loadInventoryAnalytics()} disabled={inventoryAnalyticsLoading} className="rounded-lg bg-[#6554D9] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Apply range</button>
              </div>
              {inventoryAnalyticsLoading ? <p className="text-xs text-[#7A8491]">Loading full-history analytics…</p> : inventoryAnalyticsError ? <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{inventoryAnalyticsError}</p> : null}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl bg-[#F0FDF4] p-3"><div className="text-[10px] font-bold uppercase text-emerald-700">Units sold</div><div className="mt-1 text-xl font-black text-emerald-800">{inventoryAnalytics?.sold ?? 0}</div></div>
                <div className="rounded-xl bg-[#EFF6FF] p-3"><div className="text-[10px] font-bold uppercase text-blue-700">Units restocked</div><div className="mt-1 text-xl font-black text-blue-800">{inventoryAnalytics?.restocked ?? 0}</div></div>
                <div className="rounded-xl bg-[#F5F3FF] p-3"><div className="text-[10px] font-bold uppercase text-violet-700">Units returned</div><div className="mt-1 text-xl font-black text-violet-800">{inventoryAnalytics?.returned ?? 0}</div></div>
                <div className="rounded-xl bg-[#FFF7ED] p-3"><div className="text-[10px] font-bold uppercase text-orange-700">Adjustments</div><div className="mt-1 text-xl font-black text-orange-800">{inventoryAnalytics?.adjustmentCount ?? 0}<span className="ml-1 text-xs font-semibold">· {inventoryAnalytics?.adjustmentUnits ?? 0} units</span></div></div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <h4 className="text-xs font-extrabold text-[#14181F]">Daily stock movement · latest 30 days</h4>
                  <div className="space-y-2">
                    {(inventoryAnalytics?.daily ?? []).slice().reverse().map((day) => {
                      const maxDaily = Math.max(1, ...(inventoryAnalytics?.daily ?? []).map((item) => Math.max(item.sold, item.restocked)));
                      return (
                        <div key={day.date} className="grid grid-cols-[82px_1fr_1fr] items-center gap-2 text-[10px]">
                          <span className="font-bold text-[#7A8491]">{new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                          <div className="flex h-5 items-center rounded bg-[#F0FDF4]"><div className="h-3 rounded bg-[#16A34A]" style={{ width: `${(day.sold / maxDaily) * 100}%` }} /><span className="ml-1 font-bold text-emerald-800">{day.sold}</span></div>
                          <div className="flex h-5 items-center rounded bg-[#EFF6FF]"><div className="h-3 rounded bg-[#3B82F6]" style={{ width: `${(day.restocked / maxDaily) * 100}%` }} /><span className="ml-1 font-bold text-blue-800">{day.restocked}</span></div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-4 text-[10px] font-semibold text-[#706D83]"><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#16A34A]" />Sold</span><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#3B82F6]" />Restocked</span></div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-[#14181F]">Top-selling products</h4>
                    {(inventoryAnalytics?.topSelling ?? []).length === 0 ? <p className="text-[11px] text-[#7A8491]">No sales in this date range.</p> : inventoryAnalytics?.topSelling.map((item) => <div key={item.name} className="flex items-center justify-between gap-2 text-[11px]"><span className="min-w-0 truncate text-[#706D83]">{item.name}</span><strong className="shrink-0 text-[#14181F]">{item.quantity}</strong></div>)}
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-[#14181F]">Most restocked</h4>
                    {(inventoryAnalytics?.topRestocked ?? []).length === 0 ? <p className="text-[11px] text-[#7A8491]">No restocks in this date range.</p> : inventoryAnalytics?.topRestocked.map((item) => <div key={item.name} className="flex items-center justify-between gap-2 text-[11px]"><span className="min-w-0 truncate text-[#706D83]">{item.name}</span><strong className="shrink-0 text-[#14181F]">{item.quantity}</strong></div>)}
                  </div>
                </div>
              </div>
            </section>
            <section className="space-y-3 rounded-2xl border border-[#E8E5F2] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <section className="space-y-3 rounded-2xl border border-[#E8E5F2] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="text-sm font-extrabold text-[#14181F]">Stock forecast & reorder planner</h3><p className="mt-1 text-[11px] text-[#7A8491]">Sales velocity over 30 days; reorder target is 14 days of projected demand.</p></div>
                <button type="button" onClick={() => void loadInventoryForecast()} disabled={inventoryForecastLoading} className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold disabled:opacity-50">Refresh forecast</button>
              </div>
              {inventoryForecastLoading ? <p className="text-xs text-[#7A8491]">Calculating stock forecast…</p> : inventoryForecastError ? <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{inventoryForecastError}</p> : null}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl bg-red-50 p-3"><div className="text-[10px] font-bold uppercase text-red-700">Out of stock</div><div className="mt-1 text-xl font-black text-red-800">{inventoryForecast?.summary.outOfStock ?? 0}</div></div>
                <div className="rounded-xl bg-orange-50 p-3"><div className="text-[10px] font-bold uppercase text-orange-700">Critical · ≤3 days</div><div className="mt-1 text-xl font-black text-orange-800">{inventoryForecast?.summary.critical ?? 0}</div></div>
                <div className="rounded-xl bg-amber-50 p-3"><div className="text-[10px] font-bold uppercase text-amber-700">Reorder · ≤7 days</div><div className="mt-1 text-xl font-black text-amber-800">{inventoryForecast?.summary.reorder ?? 0}</div></div>
                <div className="rounded-xl bg-blue-50 p-3"><div className="text-[10px] font-bold uppercase text-blue-700">Suggested units</div><div className="mt-1 text-xl font-black text-blue-800">{inventoryForecast?.summary.recommendedUnits ?? 0}</div></div>
              </div>
              <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-[11px]">
                <thead><tr className="border-b border-zinc-100 text-[10px] uppercase text-[#7A8491]"><th className="px-2 py-2">Product</th><th className="px-2 py-2">Stock</th><th className="px-2 py-2">Sold / 30d</th><th className="px-2 py-2">Daily avg.</th><th className="px-2 py-2">Days left</th><th className="px-2 py-2">Reorder qty.</th><th className="px-2 py-2">Status</th></tr></thead>
                <tbody>
                  {(inventoryForecast?.products ?? []).filter((item) => item.status !== "healthy").map((item) => {
                    const statusLabel = item.status === "out_of_stock" ? "Out of stock" : item.status === "critical" ? "Critical" : item.status === "reorder" ? "Reorder now" : "Plan reorder";
                    const statusClass = item.status === "out_of_stock" || item.status === "critical" ? "bg-red-50 text-red-700" : item.status === "reorder" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-700";
                    return <tr key={item.productId} className="border-b border-zinc-50"><td className="px-2 py-2 font-bold text-[#14181F]">{item.name}</td><td className="px-2 py-2">{item.stock}</td><td className="px-2 py-2">{item.soldLast30Days}</td><td className="px-2 py-2">{item.averageDailySales.toFixed(2)}</td><td className="px-2 py-2">{item.daysRemaining === null ? "—" : item.daysRemaining}</td><td className="px-2 py-2 font-black">{item.recommendedReorder}</td><td className="px-2 py-2"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${statusClass}`}>{statusLabel}</span></td></tr>;
                  })}
                  {(inventoryForecast?.products ?? []).every((item) => item.status === "healthy") && <tr><td colSpan={7} className="px-2 py-5 text-center text-[#7A8491]">No products currently need a reorder.</td></tr>}
                </tbody>
              </table></div>
              <p className="text-[10px] text-[#7A8491]">Estimate only; no purchase order is created. Products with no sales in the last 30 days have no days-left estimate.</p>
            </section>
            <h3 className="text-sm font-extrabold text-[#14181F]">Inventory history</h3>
                  <p className="mt-1 text-[11px] text-[#7A8491]">Search and export the complete stock movement history.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[10px] font-bold text-[#706D83]">{inventoryHistoryTotal.toLocaleString()} matching records</span>
                  <button
                    type="button"
                    onClick={downloadInventoryMovementsCsv}
                    disabled={inventoryHistoryTotal === 0}
                    className="rounded-xl bg-[#6554D9] px-3 py-2 text-xs font-bold text-white hover:bg-[#5141C5] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Export CSV
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={movementSearch}
                  onChange={(event) => { setMovementSearch(event.target.value); setMovementPage(0); }}
                  placeholder="Search product, reason, or actor..."
                  aria-label="Search inventory activity"
                  className="min-w-[220px] flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs focus:border-[#6554D9] focus:outline-none"
                />
                <select
                  value={movementTypeFilter}
                  onChange={(event) => { setMovementTypeFilter(event.target.value); setMovementPage(0); }}
                  aria-label="Filter inventory activity by action"
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="all">All actions</option>
                  <option value="restock">Restocks</option>
                  <option value="adjustment">Adjustments</option>
                  <option value="sale">Sales</option>
                  <option value="return">Returns</option>
                </select>
                <input type="date" aria-label="Inventory history from date" value={movementFrom} onChange={(event) => { setMovementFrom(event.target.value); setMovementPage(0); }} className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs" />
                <input type="date" aria-label="Inventory history to date" value={movementTo} min={movementFrom || undefined} onChange={(event) => { setMovementTo(event.target.value); setMovementPage(0); }} className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs" />
                {(movementSearch || movementTypeFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => { setMovementSearch(""); setMovementTypeFilter("all"); setMovementFrom(""); setMovementTo(""); setMovementPage(0); }}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-[#706D83] hover:bg-zinc-50"
                  >
                    Clear filters
                  </button>
                )}
              </div>
              {inventoryHistoryLoading ? (
                <p className="rounded-xl bg-[#F8FAFC] p-4 text-xs text-[#7A8491]">Loading inventory history…</p>
              ) : inventoryHistoryError ? (
                <p className="rounded-xl bg-red-50 p-4 text-xs text-red-700">{inventoryHistoryError}</p>
              ) : inventoryHistory.length === 0 ? (
                <p className="rounded-xl bg-[#F8FAFC] p-4 text-xs text-[#7A8491]">
                  {inventoryHistoryTotal === 0 ? "No inventory activity matches these filters." : "No records on this page."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="text-[10px] uppercase text-[#7A8491]">
                      <tr><th className="pb-2">Product</th><th className="pb-2">Action</th><th className="pb-2">Change</th><th className="pb-2">Stock</th><th className="pb-2">Reason / actor</th><th className="pb-2">When</th></tr>
                    </thead>
                    <tbody>
                      {inventoryHistory.map((movement) => (
                        <tr key={movement.id} className="border-t border-[#F0F2F4]">
                          <td className="py-2.5 pr-3 font-bold text-[#14181F]">{movement.productName}</td>
                          <td className="py-2.5 pr-3 capitalize">{movement.movementType.replaceAll("_", " ")}</td>
                          <td className={`py-2.5 pr-3 font-extrabold ${movement.quantityDelta > 0 ? "text-emerald-700" : "text-red-600"}`}>{movement.quantityDelta > 0 ? "+" : ""}{movement.quantityDelta}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{movement.quantityBefore} → {movement.quantityAfter}</td>
                          <td className="py-2.5 pr-3 text-[#706D83]">{movement.reason} · {movement.actorLabel}</td>
                          <td className="py-2.5 whitespace-nowrap text-[#7A8491]">{new Date(movement.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F2F4] pt-3">
                <span className="text-[11px] text-[#7A8491]">{inventoryHistoryTotal === 0 ? "0 records" : `Showing ${movementPage * 100 + 1}–${Math.min((movementPage + 1) * 100, inventoryHistoryTotal)} of ${inventoryHistoryTotal}`}</span>
                <div className="flex gap-2">
                  <button type="button" disabled={movementPage === 0 || inventoryHistoryLoading} onClick={() => setMovementPage((page) => Math.max(0, page - 1))} className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
                  <button type="button" disabled={(movementPage + 1) * 100 >= inventoryHistoryTotal || inventoryHistoryLoading} onClick={() => setMovementPage((page) => page + 1)} className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
                </div>
              </div>
            </section>
            <div className="space-y-2">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-2xl"
                      style={{ backgroundColor: p.tint }}
                    >
                      {p.emoji}
                    </span>
                    <div>
                      <div className="text-sm font-extrabold text-[#14181F]">
                        {p.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#706D83]">
                        <span>
                          {p.brand} · {p.unit} · {p.categoryName} · {p.merchantName ?? "OMINO"} ·
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          title="Click to edit price, discount & stock"
                          className="rounded-md bg-[#EFEDFF] px-1.5 py-0.5 font-extrabold text-[#6554D9] underline decoration-dotted hover:bg-[#ddf7e8]"
                        >
                          {formatInr(p.pricePaise)}
                        </button>
                        {p.mrpPaise > p.pricePaise && (
                          <>
                            <span className="line-through text-zinc-400">
                              {formatInr(p.mrpPaise)}
                            </span>
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6554D9]">
                              {discountPercent(p.pricePaise, p.mrpPaise)}% OFF
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        p.stock > 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      Stock: {p.stock}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditProductModal(p)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : tab === "procurement" ? (
          <section className="space-y-4">
            {procurementError && <p className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{procurementError}</p>}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-[#E8E5F2] bg-white p-4"><div className="text-[11px] font-bold text-[#7A8491]">Purchase orders</div><div className="mt-1 text-2xl font-black text-[#14181F]">{supplierPerformance.totalOrders}</div><div className="mt-1 text-[10px] text-[#7A8491]">{supplierPerformance.pendingOrders} awaiting delivery</div></div>
              <div className="rounded-2xl border border-[#E8E5F2] bg-white p-4"><div className="text-[11px] font-bold text-[#7A8491]">Committed procurement</div><div className="mt-1 text-2xl font-black text-[#14181F]">{formatInr(supplierPerformance.totalSpendPaise)}</div><div className="mt-1 text-[10px] text-[#7A8491]">Total value of purchase orders</div></div>
              <div className="rounded-2xl border border-[#E8E5F2] bg-white p-4"><div className="text-[11px] font-bold text-[#7A8491]">Unit fulfilment</div><div className="mt-1 text-2xl font-black text-[#14181F]">{supplierPerformance.fillRate}%</div><div className="mt-1 text-[10px] text-[#7A8491]">Received units / ordered units</div></div>
              <div className="rounded-2xl border border-[#E8E5F2] bg-white p-4"><div className="text-[11px] font-bold text-[#7A8491]">Active suppliers</div><div className="mt-1 text-2xl font-black text-[#14181F]">{procurement.suppliers.filter((supplier) => supplier.isActive).length}</div><div className="mt-1 text-[10px] text-[#7A8491]">{procurement.suppliers.length} saved suppliers total</div></div>
            </div>
            <section className="space-y-3 rounded-2xl border border-[#E8E5F2] bg-white p-4">
              <div><h3 className="text-sm font-extrabold text-[#14181F]">Supplier performance</h3><p className="mt-1 text-[11px] text-[#7A8491]">Spend, purchase-order count, pending units and received-unit fulfilment.</p></div>
              {supplierPerformance.suppliers.length === 0 ? <p className="py-4 text-xs text-[#7A8491]">Supplier metrics will appear after suppliers are added.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-[#7A8491]"><tr><th className="pb-2">Supplier</th><th className="pb-2">Orders</th><th className="pb-2">PO value</th><th className="pb-2">Pending units</th><th className="pb-2">Fulfilment</th></tr></thead><tbody>{supplierPerformance.suppliers.map((supplier) => <tr key={supplier.id} className="border-t border-zinc-100"><td className="py-3 font-bold text-[#14181F]">{supplier.name}<div className="text-[10px] font-normal text-[#7A8491]">{supplier.isActive ? "Active" : "Inactive"}</div></td><td className="py-3 tabular-nums">{supplier.orderCount}</td><td className="py-3 font-bold tabular-nums">{formatInr(supplier.spendPaise)}</td><td className="py-3 tabular-nums">{supplier.pendingUnits}</td><td className="py-3"><span className="font-bold">{supplier.fillRate === null ? "—" : `${supplier.fillRate}%`}</span>{supplier.fillRate !== null && <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-zinc-100"><div className="h-full rounded-full bg-[#6554D9]" style={{ width: `${supplier.fillRate}%` }} /></div>}</td></tr>)}</tbody></table></div>}
            </section>
            <div className="grid gap-4 xl:grid-cols-2">
              <form onSubmit={handleCreateSupplier} className="space-y-3 rounded-2xl border border-[#E8E5F2] bg-white p-4">
                <div><h3 className="text-sm font-extrabold text-[#14181F]">Add supplier</h3><p className="mt-1 text-[11px] text-[#7A8491]">Save supplier contact details for future purchase orders.</p></div>
                <input required value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} placeholder="Supplier / business name" className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input value={supplierForm.contactName} onChange={(e) => setSupplierForm({ ...supplierForm, contactName: e.target.value })} placeholder="Contact person" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
                  <input value={supplierForm.phone} onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })} placeholder="Phone" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
                  <input type="email" value={supplierForm.email} onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })} placeholder="Email" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
                  <input value={supplierForm.address} onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })} placeholder="Address" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button disabled={procurementBusy} className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{supplierEditingId ? "Update supplier" : "Save supplier"}</button>
                  {supplierEditingId && <button type="button" disabled={procurementBusy} onClick={() => { setSupplierEditingId(null); setSupplierForm({ name: "", contactName: "", phone: "", email: "", address: "" }); }} className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold">Cancel edit</button>}
                </div>
                <div className="border-t border-zinc-100 pt-3"><div className="mb-2 text-[11px] font-extrabold text-[#706D83]">Saved suppliers ({procurement.suppliers.length})</div>
                  <div className="max-h-64 space-y-2 overflow-y-auto">{procurement.suppliers.map((supplier) => <div key={supplier.id} className="rounded-lg bg-zinc-50 px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2"><div><span className="font-bold">{supplier.name}</span><span className={`ml-2 text-[10px] font-bold ${supplier.isActive ? "text-[#6554D9]" : "text-[#A16207]"}`}>{supplier.isActive ? "Active" : "Inactive"}</span><div className="mt-1 text-[#7A8491]">{supplier.phone || supplier.email || "No contact"}{supplier.contactName ? ` · ${supplier.contactName}` : ""}</div></div>
                      <div className="flex gap-1"><button type="button" disabled={procurementBusy} onClick={() => { setSupplierEditingId(supplier.id); setSupplierForm({ name: supplier.name, contactName: supplier.contactName, phone: supplier.phone, email: supplier.email, address: supplier.address }); }} className="rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-bold">Edit</button><button type="button" disabled={procurementBusy} onClick={() => void toggleSupplierActive(supplier)} className="rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-bold">{supplier.isActive ? "Deactivate" : "Reactivate"}</button></div>
                    </div>
                  </div>)}</div>
                </div>
              </form>
              <form onSubmit={handleCreatePurchaseOrder} className="space-y-3 rounded-2xl border border-[#E8E5F2] bg-white p-4">
                <div><h3 className="text-sm font-extrabold text-[#14181F]">Create purchase order</h3><p className="mt-1 text-[11px] text-[#7A8491]">Creating an order does not change stock. Stock changes only when received.</p></div>
                <select required value={purchaseDraft.supplierId} onChange={(e) => setPurchaseDraft({ ...purchaseDraft, supplierId: e.target.value })} className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs"><option value="">Choose supplier</option>{procurement.suppliers.filter((supplier) => supplier.isActive).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select>
                <input value={purchaseDraft.reference} onChange={(e) => setPurchaseDraft({ ...purchaseDraft, reference: e.target.value })} placeholder="PO reference (optional)" className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
                {purchaseDraft.items.map((item, index) => <div key={index} className="grid gap-2 rounded-xl border border-zinc-100 p-3 sm:grid-cols-[1fr_90px_110px_auto]">
                  <select required value={item.productId} onChange={(e) => setPurchaseDraft((previous) => ({ ...previous, items: previous.items.map((line, lineIndex) => lineIndex === index ? { ...line, productId: e.target.value } : line) }))} className="min-w-0 rounded-lg border border-zinc-200 px-2 py-2 text-xs"><option value="">Product</option>{(data?.products ?? []).map((product) => <option key={product.id} value={product.id}>{product.name} ({product.unit})</option>)}</select>
                  <input required type="number" min="1" step="1" value={item.quantity} aria-label="Quantity ordered" onChange={(e) => setPurchaseDraft((previous) => ({ ...previous, items: previous.items.map((line, lineIndex) => lineIndex === index ? { ...line, quantity: e.target.value } : line) }))} className="rounded-lg border border-zinc-200 px-2 py-2 text-xs" />
                  <input required type="number" min="0" step="0.01" value={item.unitCostRupees} aria-label="Unit cost in rupees" onChange={(e) => setPurchaseDraft((previous) => ({ ...previous, items: previous.items.map((line, lineIndex) => lineIndex === index ? { ...line, unitCostRupees: e.target.value } : line) }))} className="rounded-lg border border-zinc-200 px-2 py-2 text-xs" placeholder="₹ / unit" />
                  <button type="button" disabled={purchaseDraft.items.length === 1} onClick={() => setPurchaseDraft((previous) => ({ ...previous, items: previous.items.filter((_, lineIndex) => lineIndex !== index) }))} className="rounded-lg border border-zinc-200 px-2 text-xs disabled:opacity-30">Remove</button>
                </div>)}
                <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setPurchaseDraft((previous) => ({ ...previous, items: [...previous.items, { productId: data?.products[0]?.id ?? "", quantity: "10", unitCostRupees: "0" }] }))} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold">+ Add product</button><button disabled={procurementBusy || !procurement.suppliers.length || !data?.products.length} className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">Create purchase order</button></div>
                <textarea value={purchaseDraft.notes} onChange={(e) => setPurchaseDraft({ ...purchaseDraft, notes: e.target.value })} placeholder="Notes (optional)" rows={2} className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              </form>
            </div>
            <section className="space-y-3 rounded-2xl border border-[#E8E5F2] bg-white p-4">
              <div className="flex items-center justify-between"><div><h3 className="text-sm font-extrabold text-[#14181F]">Purchase orders</h3><p className="mt-1 text-[11px] text-[#7A8491]">Receiving creates stock movement audit entries.</p></div><button type="button" onClick={() => void loadProcurement()} className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold">Refresh</button></div>
              {procurementLoading ? <p className="text-xs text-[#7A8491]">Loading procurement…</p> : procurement.purchaseOrders.length === 0 ? <p className="py-8 text-center text-xs text-[#7A8491]">No purchase orders created yet.</p> : <div className="space-y-3">{procurement.purchaseOrders.map((order) => {
                const remaining = order.items.reduce((sum, item) => sum + item.quantityOrdered - item.quantityReceived, 0);
                return <div key={order.id} className="rounded-xl border border-zinc-100 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="text-xs font-extrabold text-[#14181F]">{order.reference || `PO-${order.id.slice(0, 8)}`} · {order.supplierName}</div><div className="mt-1 text-[10px] text-[#7A8491]">{new Date(order.createdAt).toLocaleString()} · {order.status.replaceAll("_", " ")}</div></div><div className="text-right"><div className="text-xs font-black">{formatInr(order.totalCostPaise)}</div></div></div>
                  <div className="mt-3 space-y-2">{order.items.map((item) => {
                    const remainingForItem = item.quantityOrdered - item.quantityReceived;
                    return <div key={item.id} className="grid grid-cols-[1fr_84px_auto] items-center gap-2 text-[11px] text-[#706D83]">
                      <span className="min-w-0">{item.productName} · {item.unit}<span className="ml-1 font-bold">{item.quantityReceived}/{item.quantityOrdered}</span></span>
                      {remainingForItem > 0 ? <input type="number" min="0" max={remainingForItem} step="1" value={receiveQuantities[item.id] ?? ""} onChange={(e) => setReceiveQuantities((previous) => ({ ...previous, [item.id]: e.target.value }))} aria-label={`Received quantity for ${item.productName}`} placeholder={`Max ${remainingForItem}`} className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" /> : <span className="text-right text-[10px] font-bold text-[#6554D9]">Complete</span>}
                      {remainingForItem > 0 && <span className="text-[10px] text-[#7A8491]">left</span>}
                    </div>;
                  })}</div>
                  {remaining > 0 && <button type="button" disabled={procurementBusy || !order.items.some((item) => Number(receiveQuantities[item.id] ?? 0) > 0)} onClick={() => void receivePurchaseOrder(order)} className="mt-3 rounded-lg bg-[#6554D9] px-3 py-2 text-[10px] font-extrabold text-white disabled:opacity-50">Record received quantities</button>}
                  {(order.status === "ordered" || order.status === "partially_received") && <button type="button" disabled={procurementBusy} onClick={() => void cancelPurchaseOrder(order)} className="mt-3 ml-2 rounded-lg border border-red-200 px-3 py-2 text-[10px] font-extrabold text-red-700 disabled:opacity-50">Cancel purchase order</button>}
                </div>;
              })}</div>}
            </section>
          </section>
        ) : tab === "riders" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E5F2] bg-white px-4 py-3 shadow-xs">
              <div className="text-xs font-bold text-[#706D83]">
                Register riders individually or bulk import from Excel/CSV:
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadSampleRidersXlsx}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-[#14181F] hover:bg-zinc-50"
                >
                  ⬇ Sample Rider Excel
                </button>
                <label className="cursor-pointer rounded-xl border border-[#6554D9] bg-[#EFEDFF] px-3 py-1.5 text-xs font-extrabold text-[#6554D9] hover:bg-[#ddf7e8]">
                  {bulkBusy ? "Importing..." : "Bulk Register Riders (Excel)"}
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    disabled={bulkBusy}
                    onChange={handleBulkRidersUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminFetch("/admin/riders", {
                  method: "POST",
                  body: JSON.stringify(newRider),
                });
                setNewRider({
                  name: "",
                  phone: "",
                  email: "",
                  password: "",
                  vehicle: "EV Scooter · KA-01-EV-1010",
                  pincode: "560034",
                });
                notify("Added delivery partner");
                loadOverview();
              }}
              className="grid gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-3"
            >
              <input
                required
                value={newRider.name}
                onChange={(e) =>
                  setNewRider((r) => ({ ...r, name: e.target.value }))
                }
                placeholder="Rider Name"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                value={newRider.phone}
                onChange={(e) =>
                  setNewRider((r) => ({ ...r, phone: e.target.value }))
                }
                placeholder="Phone (+91 ...)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input required type="email" value={newRider.email} onChange={(e) => setNewRider((r) => ({ ...r, email: e.target.value }))} placeholder="Rider email" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              <input required type="password" minLength={10} value={newRider.password} onChange={(e) => setNewRider((r) => ({ ...r, password: e.target.value }))} placeholder="Initial password (10+ chars)" className="rounded-xl border border-zinc-200 px-3 py-2 text-xs" />
              <input
                required
                value={newRider.vehicle}
                onChange={(e) =>
                  setNewRider((r) => ({ ...r, vehicle: e.target.value }))
                }
                placeholder="Vehicle (EV Scooter...)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                maxLength={6}
                value={newRider.pincode}
                onChange={(e) =>
                  setNewRider((r) => ({
                    ...r,
                    pincode: e.target.value.replace(/\D/g, ""),
                  }))
                }
                placeholder="Hub Pincode"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white"
              >
                + Add Rider
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(data?.riders ?? []).length === 0 ? (
                <div className="col-span-full rounded-2xl border border-[#E8E5F2] bg-white p-8 text-center text-xs text-[#706D83]">
                  No custom riders added yet. Add a delivery partner above to appear in Order Assignment and Nearby Rider Radar.
                </div>
              ) : (
                (data?.riders ?? []).map((rider) => (
                  <div
                    key={rider.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-[#14181F]">
                          {rider.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            rider.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-zinc-100 text-zinc-500"
                          }`}
                        >
                          {rider.isActive ? "Active" : "Paused"}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[#706D83]">
                        {rider.phone} · {rider.pincode}
                      </div>
                      <div className="text-[11px] text-[#706D83]">
                        {rider.vehicle} · {rider.rating}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/admin/riders/${rider.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ isActive: !rider.isActive }),
                          });
                          notify(
                            `${rider.name} ${rider.isActive ? "paused" : "activated"}`,
                          );
                          loadOverview();
                        }}
                        className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-bold text-[#14181F]"
                      >
                        {rider.isActive ? "Pause" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/admin/riders/${rider.id}`, {
                            method: "DELETE",
                          });
                          notify(`Removed ${rider.name}`);
                          loadOverview();
                        }}
                        className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        ) : tab === "notifications" ? (
          <section className="rounded-2xl border border-[#E8E5F2] bg-white p-5 shadow-xs">
            <h2 className="text-base font-extrabold text-[#14181F]">
              Send Push / In-App Notification
            </h2>
            <p className="mt-1 text-xs text-[#706D83]">
              Broadcast live announcements &amp; offers to all OMINO users.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminFetch("/admin/notifications", {
                  method: "POST",
                  body: JSON.stringify({
                    title: broadcast.title,
                    body: broadcast.body,
                  }),
                });
                setBroadcast({ title: "", body: "", userId: "" });
                notify("Notification sent!");
              }}
              className="mt-4 space-y-3"
            >
              <input
                required
                value={broadcast.title}
                onChange={(e) =>
                  setBroadcast((b) => ({ ...b, title: e.target.value }))
                }
                placeholder="Notification title (e.g. ⚡ Flash Sale: 20% OFF)"
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
              />
              <input
                required
                value={broadcast.body}
                onChange={(e) =>
                  setBroadcast((b) => ({ ...b, body: e.target.value }))
                }
                placeholder="Message body (e.g. Use code OMINO50 on orders ₹299+)"
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#6554D9] px-5 py-2.5 text-xs font-extrabold text-white"
              >
                Send Notification
              </button>
            </form>
          </section>
        ) : tab === "banners" ? (
          <section className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminFetch("/admin/banners", {
                  method: "POST",
                  body: JSON.stringify(newBanner),
                });
                setNewBanner({
                  title: "",
                  subtitle: "",
                  tint: "#1f4d3a",
                  emoji: "🧺",
                });
                notify("Banner added");
                loadOverview();
              }}
              className="grid gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 sm:grid-cols-5"
            >
              <input
                required
                value={newBanner.title}
                onChange={(e) =>
                  setNewBanner((b) => ({ ...b, title: e.target.value }))
                }
                placeholder="Banner title"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                value={newBanner.subtitle}
                onChange={(e) =>
                  setNewBanner((b) => ({ ...b, subtitle: e.target.value }))
                }
                placeholder="Subtitle"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                value={newBanner.tint}
                onChange={(e) =>
                  setNewBanner((b) => ({ ...b, tint: e.target.value }))
                }
                placeholder="Hex color"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                value={newBanner.emoji}
                onChange={(e) =>
                  setNewBanner((b) => ({ ...b, emoji: e.target.value }))
                }
                placeholder="Emoji"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white"
              >
                + Add Banner
              </button>
            </form>

            <div className="grid gap-3 md:grid-cols-3">
              {data?.banners.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-2xl p-4 text-white"
                  style={{ backgroundColor: b.tint }}
                >
                  <div>
                    <div className="text-sm font-extrabold">{b.title}</div>
                    <div className="text-xs text-white/80">{b.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{b.emoji}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/admin/banners/${b.id}`, {
                          method: "DELETE",
                        });
                        notify("Banner deleted");
                        loadOverview();
                      }}
                      className="rounded-lg bg-black/30 px-2 py-1 text-xs font-bold"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminFetch("/admin/service-areas", {
                  method: "POST",
                  body: JSON.stringify({
                    pincode: newArea.pincode.trim(),
                    city: newArea.city.trim(),
                    storeName: newArea.storeName.trim(),
                    etaMinutes: Number(newArea.etaMinutes),
                  }),
                });
                setNewArea({
                  pincode: "",
                  city: "Bengaluru",
                  storeName: "",
                  etaMinutes: "10",
                });
                notify("Service hub saved");
                loadOverview();
              }}
              className="grid gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 sm:grid-cols-5"
            >
              <input
                required
                maxLength={6}
                value={newArea.pincode}
                onChange={(e) =>
                  setNewArea((a) => ({
                    ...a,
                    pincode: e.target.value.replace(/\D/g, ""),
                  }))
                }
                placeholder="Pincode (560076)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                value={newArea.city}
                onChange={(e) =>
                  setNewArea((a) => ({ ...a, city: e.target.value }))
                }
                placeholder="City"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                value={newArea.storeName}
                onChange={(e) =>
                  setNewArea((a) => ({ ...a, storeName: e.target.value }))
                }
                placeholder="Dark Store Name"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                value={newArea.etaMinutes}
                onChange={(e) =>
                  setNewArea((a) => ({ ...a, etaMinutes: e.target.value }))
                }
                placeholder="ETA (mins)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white"
              >
                + Save Hub
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data?.serviceAreas.map((area) => (
                <div
                  key={area.id}
                  className="flex items-center justify-between rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="text-sm font-extrabold text-[#14181F]">
                      {area.pincode} · {area.city}
                    </div>
                    <div className="text-xs text-[#706D83]">
                      {area.storeName} · {area.etaMinutes} mins ETA
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminFetch(`/admin/service-areas/${area.id}`, {
                        method: "DELETE",
                      });
                      notify(`Removed ${area.pincode}`);
                      loadOverview();
                    }}
                    className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "coupons" && (
          <section className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminFetch("/admin/coupons", {
                  method: "POST",
                  body: JSON.stringify({
                    code: newCoupon.code.trim().toUpperCase(),
                    label: newCoupon.label.trim(),
                    description: newCoupon.description.trim(),
                    discountType: newCoupon.discountType,
                    discountValue:
                      newCoupon.discountType === "percent"
                        ? Number(newCoupon.discountValueRupees)
                        : Number(newCoupon.discountValueRupees) * 100,
                    maxDiscountPaise: Number(newCoupon.maxDiscountRupees) * 100,
                    minOrderPaise: Number(newCoupon.minOrderRupees) * 100,
                  }),
                });
                setNewCoupon({
                  code: "",
                  label: "",
                  description: "",
                  discountType: "flat",
                  discountValueRupees: "40",
                  maxDiscountRupees: "60",
                  minOrderRupees: "199",
                });
                notify("Promo coupon created");
                loadOverview();
              }}
              className="grid gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs sm:grid-cols-3 lg:grid-cols-7"
            >
              <input
                required
                value={newCoupon.code}
                onChange={(e) =>
                  setNewCoupon((c) => ({ ...c, code: e.target.value.toUpperCase() }))
                }
                placeholder="Code (e.g. SAVE40)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs uppercase"
              />
              <input
                required
                value={newCoupon.label}
                onChange={(e) =>
                  setNewCoupon((c) => ({ ...c, label: e.target.value }))
                }
                placeholder="Label (Flat ₹40 OFF)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                value={newCoupon.description}
                onChange={(e) =>
                  setNewCoupon((c) => ({ ...c, description: e.target.value }))
                }
                placeholder="Description"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <select
                value={newCoupon.discountType}
                onChange={(e) =>
                  setNewCoupon((c) => ({
                    ...c,
                    discountType: e.target.value as "flat" | "percent" | "free_delivery",
                  }))
                }
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              >
                <option value="flat">Flat ₹ Off</option>
                <option value="percent">% Off</option>
                <option value="free_delivery">Free Delivery</option>
              </select>
              <input
                required
                type="number"
                value={newCoupon.discountValueRupees}
                onChange={(e) =>
                  setNewCoupon((c) => ({
                    ...c,
                    discountValueRupees: e.target.value,
                  }))
                }
                placeholder={
                  newCoupon.discountType === "percent" ? "% Value" : "₹ Off"
                }
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                value={newCoupon.minOrderRupees}
                onChange={(e) =>
                  setNewCoupon((c) => ({ ...c, minOrderRupees: e.target.value }))
                }
                placeholder="Min Order (₹)"
                className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white"
              >
                + Add Coupon
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(data?.coupons ?? []).map((coupon) => (
                <div
                  key={coupon.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#EFEDFF] px-2 py-0.5 text-xs font-black text-[#6554D9]">
                        {coupon.code}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          coupon.isActive
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-100 text-zinc-500"
                        }`}
                      >
                        {coupon.isActive ? "Active" : "Paused"}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-extrabold text-[#14181F]">
                      {coupon.label}
                    </div>
                    <div className="text-xs text-[#706D83]">
                      {coupon.description} · Min {formatInr(coupon.minOrderPaise)}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/admin/coupons/${coupon.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ isActive: !coupon.isActive }),
                        });
                        notify(
                          `${coupon.code} ${coupon.isActive ? "paused" : "activated"}`,
                        );
                        loadOverview();
                      }}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-bold text-[#14181F]"
                    >
                      {coupon.isActive ? "Pause" : "Enable"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/admin/coupons/${coupon.id}`, {
                          method: "DELETE",
                        });
                        notify(`Deleted ${coupon.code}`);
                        loadOverview();
                      }}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "claims" && (
          <section className="space-y-3">
            {(data?.claims ?? []).length === 0 ? (
              <div className="rounded-2xl border border-[#E8E5F2] bg-white p-8 text-center text-sm text-[#706D83]">
                No support claims filed yet.
              </div>
            ) : (
              (data?.claims ?? []).map((claim) => (
                <div
                  key={claim.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#14181F]">
                        Order #{claim.orderId.slice(0, 8)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          claim.status === "approved"
                            ? "bg-emerald-100 text-emerald-700"
                            : claim.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {claim.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#706D83]">
                      Reason: {claim.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-[#14181F]">
                      {formatInr(claim.amountPaise)}
                    </span>
                    {claim.status === "open" && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/admin/claims/${claim.id}/resolve`, {
                              method: "POST",
                              body: JSON.stringify({ status: "approved" }),
                            });
                            notify("Claim approved & wallet refunded");
                            loadOverview();
                          }}
                          className="rounded-xl bg-[#6554D9] px-3 py-1.5 text-xs font-extrabold text-white"
                        >
                          Approve & Refund
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/admin/claims/${claim.id}/resolve`, {
                              method: "POST",
                              body: JSON.stringify({ status: "rejected" }),
                            });
                            notify("Claim rejected");
                            loadOverview();
                          }}
                          className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </main>

      {editModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setEditModal(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              await adminFetch(`/admin/products/${editModal.product.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                  pricePaise: Math.max(
                    100,
                    Math.round(Number(editModal.priceRupees) * 100),
                  ),
                  mrpPaise: Math.max(
                    100,
                    Math.round(Number(editModal.mrpRupees) * 100),
                  ),
                  stock: Math.max(0, Math.round(Number(editModal.stock))),
                  isBestseller: editModal.isBestseller,
                  isDeal: editModal.isDeal,
                  ...(editModal.imageDataUrl !== undefined
                    ? { imageDataUrl: editModal.imageDataUrl }
                    : {}),
                }),
              });
              notify(`Saved ${editModal.product.name}`);
              setEditModal(null);
              loadOverview();
            }}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#E8E5F2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl"
                  style={{ backgroundColor: editModal.product.tint }}
                >
                  {editModal.product.emoji}
                </span>
                <div>
                  <h2 className="text-base font-black text-[#14181F]">
                    {editModal.product.name}
                  </h2>
                  <p className="text-xs text-[#706D83]">
                    {editModal.product.brand} · {editModal.product.unit}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-zinc-500 hover:bg-zinc-100"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#706D83]">
                  MRP (₹)
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={editModal.mrpRupees}
                  onChange={(e) => {
                    const mrp = Number(e.target.value) || 0;
                    const price = Number(editModal.priceRupees) || 0;
                    const pct =
                      mrp > price && mrp > 0
                        ? Math.round(((mrp - price) / mrp) * 100)
                        : 0;
                    setEditModal((prev) =>
                      prev
                        ? {
                            ...prev,
                            mrpRupees: e.target.value,
                            discountPct: String(pct),
                          }
                        : prev,
                    );
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#706D83]">
                  Price (₹)
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={editModal.priceRupees}
                  onChange={(e) => {
                    const price = Number(e.target.value) || 0;
                    const mrp = Number(editModal.mrpRupees) || 0;
                    const pct =
                      mrp > price && mrp > 0
                        ? Math.round(((mrp - price) / mrp) * 100)
                        : 0;
                    setEditModal((prev) =>
                      prev
                        ? {
                            ...prev,
                            priceRupees: e.target.value,
                            discountPct: String(pct),
                          }
                        : prev,
                    );
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-bold text-[#6554D9]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#706D83]">
                  Discount (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={95}
                  value={editModal.discountPct}
                  onChange={(e) => {
                    const pct = Math.max(
                      0,
                      Math.min(95, Number(e.target.value) || 0),
                    );
                    const mrp = Number(editModal.mrpRupees) || 0;
                    const newPrice = Math.max(
                      1,
                      Math.round(mrp * (1 - pct / 100)),
                    );
                    setEditModal((prev) =>
                      prev
                        ? {
                            ...prev,
                            discountPct: e.target.value,
                            priceRupees: String(newPrice),
                          }
                        : prev,
                    );
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-bold text-amber-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#706D83]">
                Stock / Stack Quantity
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  required
                  type="number"
                  min={0}
                  value={editModal.stock}
                  onChange={(e) =>
                    setEditModal((prev) =>
                      prev ? { ...prev, stock: e.target.value } : prev,
                    )
                  }
                  className="w-28 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-bold"
                />
                {[0, 10, 25, 50].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() =>
                      setEditModal((prev) =>
                        prev ? { ...prev, stock: String(q) } : prev,
                      )
                    }
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-bold hover:bg-zinc-100"
                  >
                    {q === 0 ? "Out (0)" : `Set ${q}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-xs font-bold text-[#14181F]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={editModal.isBestseller}
                  onChange={(e) =>
                    setEditModal((prev) =>
                      prev
                        ? { ...prev, isBestseller: e.target.checked }
                        : prev,
                    )
                  }
                />
                Bestseller
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={editModal.isDeal}
                  onChange={(e) =>
                    setEditModal((prev) =>
                      prev ? { ...prev, isDeal: e.target.checked } : prev,
                    )
                  }
                />
                Hot Deal / Offer
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
              <label className="cursor-pointer rounded-lg border border-dashed border-[#6554D9] bg-[#EFEDFF] px-3 py-1.5 text-xs font-extrabold text-[#6554D9]">
                {editModal.imageDataUrl ? "Change Photo" : "Upload / Replace Photo"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await compressProductPhoto(file);
                      setEditModal((prev) =>
                        prev ? { ...prev, imageDataUrl: dataUrl } : prev,
                      );
                    } catch {
                      notify("Could not process photo");
                    }
                  }}
                  className="hidden"
                />
              </label>
              {editModal.imageDataUrl ? (
                <img
                  src={editModal.imageDataUrl}
                  alt="New preview"
                  className="h-10 w-10 rounded-lg border border-zinc-200 object-cover"
                />
              ) : (
                <span className="text-[11px] text-[#706D83]">
                  Optional: replaces default artwork
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminFetch(`/admin/products/${editModal.product.id}`, {
                      method: "DELETE",
                    });
                    notify(`Deleted ${editModal.product.name}`);
                    setEditModal(null);
                    loadOverview();
                  } catch (err) {
                    notify(
                      err instanceof Error ? err.message : "Cannot delete",
                    );
                  }
                }}
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-100"
              >
                Delete Item
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold text-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#6554D9] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#5141C5]"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {tab === "refunds" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs">
            <div>
              <h2 className="text-base font-extrabold text-[#14181F]">Payment &amp; refund ledger</h2>
              <p className="mt-1 text-xs text-[#706D83]">Wallet credits and Razorpay refunds are shown separately. Reconcile checks the refund status directly with Razorpay.</p>
            </div>
            <button type="button" onClick={() => void loadRefunds()} disabled={refundsLoading} className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{refundsLoading ? "Refreshing…" : "Refresh ledger"}</button>
          </div>
          <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E8E5F2] bg-white p-3">
            <input value={refundSearch} onChange={(e) => setRefundSearch(e.target.value)} placeholder="Search order, refund, payment, phone…" className="min-w-[220px] flex-1 rounded-xl border border-[#E8E5F2] px-3 py-2 text-xs outline-none focus:border-[#6554D9]" />
            <select value={refundStatusFilter} onChange={(e) => setRefundStatusFilter(e.target.value)} className="rounded-xl border border-[#E8E5F2] px-3 py-2 text-xs">
              <option value="all">All records</option><option value="paid">Eligible paid orders</option><option value="refund_requested">Refund request pending</option><option value="wallet_credited">Wallet credited</option><option value="pending">Refund pending</option><option value="processed">Refund processed</option><option value="failed">Refund failed</option>
            </select>
          </div>
          {refundsError && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{refundsError}</div>}
          {refundsLoading && refunds.length === 0 ? <div className="h-32 animate-pulse rounded-2xl bg-zinc-200" /> : (() => {
            const q = refundSearch.trim().toLowerCase();
            const visible = refunds.filter((row) => {
              const status = row.gatewayRefundStatus ?? (row.paymentStatus === "wallet_credited" ? "wallet_credited" : row.paymentStatus);
              const matchesStatus = refundStatusFilter === "all" || status === refundStatusFilter;
              const matchesQuery = !q || [row.id, row.orderId, row.gatewayRefundId, row.gatewayPaymentId, row.gatewayOrderId, row.customerName, row.customerPhone, row.refundReason, row.refundAdminName].some((value) => String(value ?? "").toLowerCase().includes(q));
              return matchesStatus && matchesQuery;
            });
            return visible.length === 0 ? <div className="rounded-2xl border border-[#E8E5F2] bg-white p-10 text-center text-sm text-[#706D83]">No matching payment or refund records.</div> : <div className="space-y-3">{visible.map((row) => {
              const walletCredit = row.paymentStatus === "wallet_credited";
              const status = walletCredit ? "Wallet credited" : (row.gatewayRefundStatus ?? row.paymentStatus).replaceAll("_", " ");
              const statusClass = walletCredit ? "bg-blue-50 text-blue-700" : row.gatewayRefundStatus === "processed" ? "bg-green-50 text-green-700" : row.gatewayRefundStatus === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700";
              return <article key={row.id} className="rounded-2xl border border-[#E8E5F2] bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><div className="text-xs font-extrabold text-[#6554D9]">{row.orderId ? `Order #${row.orderId.slice(0, 8)}` : "Payment intent"}</div><div className="mt-1 text-sm font-bold text-[#14181F]">{row.customerName || "OMINO customer"} · {row.customerPhone}</div><div className="mt-1 text-[11px] text-[#706D83]">Intent {row.id.slice(0, 12)} · {row.purpose}</div></div>
                  <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase ${statusClass}`}>{status}</span>
                </div>
                <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div><div className="text-[10px] font-bold uppercase text-[#7A8491]">Original payment</div><div className="mt-1 font-extrabold text-[#14181F]">{formatInr(row.amountPaise)}</div></div>
                  <div><div className="text-[10px] font-bold uppercase text-[#7A8491]">Razorpay refund</div><div className="mt-1 font-extrabold text-[#14181F]">{row.gatewayRefundAmountPaise == null ? "—" : formatInr(row.gatewayRefundAmountPaise)}</div></div>
                  <div><div className="text-[10px] font-bold uppercase text-[#7A8491]">Refund ID</div><div className="mt-1 break-all font-semibold text-[#14181F]">{row.gatewayRefundId ?? "Not created"}</div></div>
                  <div><div className="text-[10px] font-bold uppercase text-[#7A8491]">Payment ID</div><div className="mt-1 break-all font-semibold text-[#14181F]">{row.gatewayPaymentId ?? "—"}</div></div>
                </div>
                <div className="mt-4 rounded-xl bg-[#F8FAFC] p-3 text-xs"><div className="font-extrabold text-[#14181F]">Refund audit</div><div className="mt-1 text-[#706D83]">Reason: {row.refundReason || "No audit record yet"} · Initiated by: {row.refundAdminName || (row.refundAdminId ? "Admin account" : "Legacy admin key / unknown")}</div><div className="mt-1 text-[10px] text-[#7A8491]">Requested: {row.refundAuditCreatedAt ? new Date(row.refundAuditCreatedAt).toLocaleString() : "—"} · Audit status: {row.refundAuditStatus || "—"}</div></div>
                {(row.paymentStatus === "paid" || row.paymentStatus === "refund_requested") && !row.gatewayRefundId && <div className="mt-3"><label className="mb-1 block text-[10px] font-extrabold uppercase text-[#706D83]">Reason for refund (required)</label><textarea value={refundReasons[row.id] ?? ""} onChange={(e) => setRefundReasons((prev) => ({ ...prev, [row.id]: e.target.value }))} maxLength={500} rows={2} placeholder="Explain why this order is being refunded…" className="w-full rounded-xl border border-[#E8E5F2] px-3 py-2 text-xs outline-none focus:border-[#6554D9]" /></div>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E5F2] pt-3"><div className="text-[10px] text-[#7A8491]">{walletCredit ? `Wallet credited ${row.walletCreditedAt ? new Date(row.walletCreditedAt).toLocaleString() : "—"}` : `Last provider update ${row.gatewayRefundUpdatedAt ? new Date(row.gatewayRefundUpdatedAt).toLocaleString() : "—"}`}</div>{(row.paymentStatus === "paid" || row.paymentStatus === "refund_requested") && !row.gatewayRefundId && <button type="button" disabled={reconcilingRefund === row.id} onClick={async () => { const retry = row.paymentStatus === "refund_requested"; const confirmed = window.confirm(`${retry ? "Retry the same pending refund request" : "Issue a FULL Razorpay refund"} of ${formatInr(row.amountPaise)} to ${row.customerName || row.customerPhone}? This sends a real refund request to Razorpay.`); if (!confirmed) return; const reason = (refundReasons[row.id] ?? "").trim(); if (reason.length < 5) { notify("Enter a refund reason (at least 5 characters)"); return; } setReconcilingRefund(row.id); try { const result = await adminFetch<{ refund: { id: string; status: string } }>(`/admin/payments/intents/${encodeURIComponent(row.id)}/refund`, { method: "POST", body: JSON.stringify({ reason }) }); notify(`Razorpay refund ${result.refund.id}: ${result.refund.status}`); await loadRefunds(); } catch (err) { notify(err instanceof Error ? err.message : "Refund request failed"); await loadRefunds(); } finally { setReconcilingRefund(null); } }} className="rounded-lg bg-red-600 px-3 py-2 text-[11px] font-extrabold text-white disabled:opacity-50">{reconcilingRefund === row.id ? "Submitting refund…" : row.paymentStatus === "refund_requested" ? "Retry same refund request" : "Issue full refund"}</button>}{row.gatewayRefundId && <button type="button" disabled={reconcilingRefund === row.gatewayRefundId} onClick={async () => { setReconcilingRefund(row.gatewayRefundId); try { const result = await adminFetch<{ refund: { status: string } }>(`/admin/payments/refunds/${encodeURIComponent(row.gatewayRefundId!)}/reconcile`, { method: "POST" }); notify(`Razorpay refund status: ${result.refund.status}`); await loadRefunds(); } catch (err) { notify(err instanceof Error ? err.message : "Refund reconciliation failed"); } finally { setReconcilingRefund(null); } }} className="rounded-lg border border-[#6554D9] px-3 py-2 text-[11px] font-extrabold text-[#6554D9] disabled:opacity-50">{reconcilingRefund === row.gatewayRefundId ? "Checking Razorpay…" : "Reconcile with Razorpay"}</button>}</div>
              </article>;
            })}</div>;
          })()}
        </section>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#14181F] px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
