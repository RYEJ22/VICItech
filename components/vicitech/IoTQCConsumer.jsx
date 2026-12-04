"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Gauge,
  HardDrive,
  LoaderCircle,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Thermometer,
  Timer,
  Wifi,
  Wrench,
} from "lucide-react";
import { openAiConsultation } from "@/lib/ai/open-ai-consultation";
import { getQcTrackingRecord, listMyOrders } from "@/lib/supabase";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { useUserSettings } from "@/hooks/useUserSettings";
import {
  QC_MILESTONES,
  SERVICE_GOAL_OPTIONS,
  SIMULATED_DEMO_QC_RECORD,
  SIMULATED_DEMO_QC_TELEMETRY,
  buildServiceConsultationBrief,
  loadAvailableServicePresets,
  resolveQcMilestoneIndex,
} from "@/lib/services/service-preset-brief";
import { formatTelemetryMetric, formatTemperature } from "@/lib/user-settings";

const SERIAL_PATTERN = /^VICI-[A-Z]{3}-\d{4}-\d{4}$/;
const ORDER_PATTERN = /^VT-PO-\d{4}-\d{4}$/;

function getProgress(record) {
  if (!record || typeof record !== "object") return 0;
  if (["Dikirim", "Shipped"].includes(record.shipping_status)) return 100;
  if (record.stress_test_status === "Complete" || record.status === "Pass") return 82;
  if (record.stress_test_status === "Running" || record.status === "In Progress") {
    return Math.min(75, 35 + (Number(record.burnin_hours || 0) / 4) * 40);
  }
  return 18;
}

function translateStressStatus(rawStatus, isEnglish = false) {
  switch (rawStatus) {
    case "Complete":
    case "Pass":
      return isEnglish ? "Passed" : "Lulus";
    case "Running":
    case "In Progress":
      return isEnglish ? "Stress Testing" : "Sedang Uji Beban";
    case "Failed":
    case "Fail":
      return isEnglish ? "Test Failed" : "Gagal Uji";
    case "Pending":
    case "IoT Stress-Test Pending":
      return isEnglish ? "Awaiting QC Test" : "Menunggu Uji QC";
    case "Ready to ship":
      return isEnglish ? "Ready to Ship" : "Siap Kirim";
    case "Shipped":
    case "Dikirim":
      return isEnglish ? "Shipped" : "Terkirim";
    default:
      return rawStatus || (isEnglish ? "Awaiting Assembly" : "Menunggu Perakitan");
  }
}

const QC_15_POINT_GROUPS = [
  {
    title: "Termal & Stabilitas Daya (5 Titik)",
    items: [
      "Suhu idle & burn-in beban penuh CPU",
      "Suhu puncak GPU & stabilitas clock",
      "Profil kurva RPM kipas & akustik",
      "Stabilitas rail voltase PSU 12V / 5V / 3.3V",
      "Uji kestabilan daya berkelanjutan 4 jam",
    ],
  },
  {
    title: "Integritas Hardware & Port (5 Titik)",
    items: [
      "Kesehatan SMART SSD / NVMe & bad sector",
      "Uji memori RAM dual-channel bebas error",
      "Fungsi seluruh port USB, HDMI/DP & LAN/Wi-Fi",
      "Kalibrasi layar / analog kontroler (jika ada)",
      "Inspeksi fisik bodi & aplikasi thermal paste",
    ],
  },
  {
    title: "Sanitasi & Sertifikasi (5 Titik)",
    items: [
      "Sanitasi data permanen standar NIST SP 800-88",
      "Verifikasi BIOS/UEFI & firmware resmi terbaru",
      "Pengecekan lisensi & instalasi OS bersih",
      "Penerbitan nomor seri unik VICI-XXX",
      "Pengemasan anti-statis & segel garansi ViciCare",
    ],
  },
];

const QC_15_POINT_GROUPS_EN = [
  {
    title: "Thermal & Power Stability (5 Points)",
    items: [
      "CPU idle & full-load thermal burn-in temps",
      "GPU peak thermal ceiling & clock stability",
      "Fan RPM curve & acoustic noise profiling",
      "PSU 12V / 5V / 3.3V voltage rail stability",
      "Continuous 4-hour sustained power stability test",
    ],
  },
  {
    title: "Hardware & Port Integrity (5 Points)",
    items: [
      "SSD / NVMe SMART health & bad-sector check",
      "Dual-channel RAM error-free memory verification",
      "Full USB, HDMI/DP & LAN/Wi-Fi port checks",
      "Display / analog controller calibration (if applicable)",
      "Chassis inspection & fresh thermal paste application",
    ],
  },
  {
    title: "Sanitization & Certification (5 Points)",
    items: [
      "Permanent NIST SP 800-88 data sanitization",
      "Official BIOS/UEFI & latest firmware verification",
      "License verification & clean OS deployment",
      "Unique VICI-XXX serial certificate issuance",
      "Anti-static packaging & ViciCare warranty seal",
    ],
  },
];

function Stat({ icon: Icon, label, value, detail, color = "text-accent-primary", barColor = "bg-accent-primary", level }) {
  const gaugeLevel = Number.isFinite(level) ? Math.max(0, Math.min(100, level)) : null;
  return (
    <div className="vt-obsidian-panel rounded-xl p-4 transition-colors duration-200">
      <div className="flex items-center justify-between text-xs font-medium text-[#A1A1AA]">
        <span>{label}</span>
        <Icon className={`h-4 w-4 ${color}`} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[#FAFAFA]">{value}</p>
      {gaugeLevel !== null && (
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(gaugeLevel)}
          aria-label={`Indikator ${label}`}
        >
          <div
            className={`h-full w-full origin-left rounded-full transition-transform duration-300 motion-reduce:transition-none ${barColor}`}
            style={{ transform: `scaleX(${gaugeLevel / 100})` }}
          />
        </div>
      )}
      <p className="mt-1.5 text-[11px] text-[#A1A1AA]">{detail}</p>
    </div>
  );
}

export default function IoTQCConsumer({ initialSerial, onTelemetrySourceChange }) {
  const { isEnglish } = useLanguage();
  const userSettings = useUserSettings();
  const [query, setQuery] = useState(typeof initialSerial === "string" ? initialSerial.trim().toUpperCase() : "");
  const [record, setRecord] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [userId, setUserId] = useState("");
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [savedPresets, setSavedPresets] = useState([]);
  const [selectedPresetId, setSelectedPresetId] = useState("custom");
  const [serviceGoal, setServiceGoal] = useState("bench_qc");
  const [customSpecInput, setCustomSpecInput] = useState("");
  const [briefCopied, setBriefCopied] = useState(false);

  useEffect(() => {
    let active = true;
    loadAvailableServicePresets()
      .then((list) => {
        if (!active) return;
        setSavedPresets(list);
        if (typeof window !== "undefined") {
          const urlPreset = new URLSearchParams(window.location.search).get("preset")?.trim();
          if (urlPreset && list.some((p) => p.id === urlPreset)) {
            setSelectedPresetId(urlPreset);
            return;
          }
        }
        if (list.length > 0) {
          setSelectedPresetId(list[0].id);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!briefCopied) return undefined;
    const t = window.setTimeout(() => setBriefCopied(false), 2400);
    return () => window.clearTimeout(t);
  }, [briefCopied]);

  const activePreset = useMemo(
    () => savedPresets.find((p) => p.id === selectedPresetId) || null,
    [savedPresets, selectedPresetId],
  );

  const serviceBrief = useMemo(
    () =>
      buildServiceConsultationBrief({
        preset: activePreset,
        customSpec: customSpecInput,
        goal: serviceGoal,
        isEnglish,
      }),
    [activePreset, customSpecInput, isEnglish, serviceGoal],
  );

  const handlePreviewDemoFlow = () => {
    setError("");
    setQuery(SIMULATED_DEMO_QC_RECORD.serial_number);
    setRecord(SIMULATED_DEMO_QC_RECORD);
    setTelemetry(SIMULATED_DEMO_QC_TELEMETRY);
    setStatus("ready");
  };

  const handleCopyServiceBrief = async () => {
    try {
      await navigator.clipboard.writeText(serviceBrief);
      setBriefCopied(true);
    } catch {
      setBriefCopied(false);
    }
  };

  useEffect(() => {
    if (!onTelemetrySourceChange) return;
    if (telemetry?.source === "esp32") {
      onTelemetrySourceChange("esp32");
    } else if (telemetry?.source === "admin_simulation") {
      onTelemetrySourceChange("admin_simulation");
    } else {
      onTelemetrySourceChange("idle");
    }
  }, [onTelemetrySourceChange, telemetry?.source]);

  const refreshOrders = useCallback(async (nextUserId) => {
    setUserId(nextUserId || "");
    setOrdersError("");
    if (!nextUserId) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    try {
      const result = await listMyOrders({ userId: nextUserId });
      setOrders(Array.isArray(result) ? result : []);
    } catch (loadError) {
      setOrdersError(loadError.message || "Gagal memuat daftar pesanan Anda.");
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let client;
    try {
      client = getSupabaseBrowserClient();
    } catch (clientError) {
      setOrdersError(clientError.message);
      setOrdersLoading(false);
      return undefined;
    }

    client.auth.getUser().then(({ data, error: userError }) => {
      if (!active) return;
      if (userError && !/session missing/i.test(userError.message || "")) {
        setOrdersError(`Sesi akun tidak dapat diperiksa: ${userError.message}`);
        setOrdersLoading(false);
        return;
      }
      refreshOrders(data?.user?.id || "");
    }).catch((userError) => {
      if (active) {
        setOrdersError(userError.message || "Sesi akun tidak dapat diperiksa.");
        setOrdersLoading(false);
      }
    });

    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (active) refreshOrders(session?.user?.id || "");
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [refreshOrders]);

  const lookup = useCallback(async (value) => {
    const normalized = String(value ?? "").trim().toUpperCase();
    setQuery(normalized);
    if (!SERIAL_PATTERN.test(normalized) && !ORDER_PATTERN.test(normalized)) {
      setError("Masukkan nomor seri ViciTech atau nomor pesanan yang valid (contoh: VT-PO-2026-0412 atau VICI-SRV-2026-9042).");
      setRecord(null);
      setTelemetry(null);
      setStatus("idle");
      return;
    }

    setError("");
    setTelemetry(null);
    setStatus("loading");
    try {
      const result = await getQcTrackingRecord(normalized);
      if (result && typeof result === "object") {
        setRecord(result);
        setStatus("ready");
        return;
      }

      const ownedOrder = orders.find((order) => (
        order?.order_number?.toUpperCase() === normalized ||
        order?.serial_number?.toUpperCase() === normalized
      ));
      if (ownedOrder) {
        setRecord({
          order_id: ownedOrder.order_number,
          serial_number: ownedOrder.serial_number || "",
          device_name: ownedOrder.product_name,
          status: ownedOrder.status || "Menunggu Uji IoT QC",
          stress_test_status: "Pending",
          shipping_status: ownedOrder.status || "Dalam Perakitan",
          burnin_hours: 0,
          source: "order",
        });
        setStatus("ready");
        return;
      }

      setRecord(null);
      setStatus("notfound");
    } catch (lookupError) {
      console.error("[ViciTech] Public QC tracking lookup failed:", lookupError);
      setError(lookupError.message || "Data pelacakan QC tidak dapat dimuat.");
      setRecord(null);
      setStatus("error");
    }
  }, [orders]);

  useEffect(() => {
    if (initialSerial) lookup(initialSerial);
  }, [initialSerial, lookup]);

  useEffect(() => {
    const serial = record?.serial_number;
    if (!serial || record?.source === "admin_simulation") return undefined;

    let active = true;
    let client;
    try {
      client = getSupabaseBrowserClient();
    } catch (subscriptionError) {
      setError(subscriptionError.message);
      return undefined;
    }

    const channel = client
      .channel(`customer-telemetry-${serial}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "telemetry_logs",
        filter: `serial_number=eq.${serial}`,
      }, ({ new: entry }) => {
        if (active && entry && entry.serial_number === serial) {
          setTelemetry(entry);
          setRecord((current) => current ? {
            ...current,
            burnin_hours: entry.burnin_hours,
            stress_test_status: entry.stress_test_status,
            status: entry.stress_test_status === "Failed" ? "Fail" : current.status,
          } : current);
        }
      })
      .subscribe((subscriptionStatus) => {
        if (subscriptionStatus === "CHANNEL_ERROR" || subscriptionStatus === "TIMED_OUT") {
          setError("Aliran telemetri langsung sedang terputus. Status terakhir tetap ditampilkan; muat ulang untuk mencoba kembali.");
        }
      });

    client
      .from("telemetry_logs")
      .select("id, serial_number, order_id, cpu_temp_c, gpu_temp_c, fan_rpm, voltage_stability, stability_score, stress_test_status, burnin_hours, source, created_at")
      .eq("serial_number", serial)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: telemetryError }) => {
        if (!active) return;
        if (telemetryError) {
          setError(`Gagal memuat telemetri: ${telemetryError.message}`);
          return;
        }
        if (data) {
          setTelemetry((current) => current || data);
          setRecord((current) => current ? {
            ...current,
            burnin_hours: data.burnin_hours,
            stress_test_status: data.stress_test_status,
            status: data.stress_test_status === "Failed" ? "Fail" : current.status,
          } : current);
        }
      })
      .catch((telemetryError) => {
        if (active) setError(telemetryError.message || "Gagal memuat telemetri.");
      });

    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [record?.serial_number]);

  const progress = getProgress(record);
  const milestoneIndex = resolveQcMilestoneIndex(record);
  const isLiveEsp32 = telemetry?.source === "esp32";
  const isSimulatedDemo = telemetry?.source === "admin_simulation" || record?.source === "admin_simulation";
  const testLabel = translateStressStatus(record?.stress_test_status || record?.status, isEnglish);
  const burninHours = Number(telemetry?.burnin_hours ?? record?.burnin_hours ?? 0);
  const qcPointGroups = isEnglish ? QC_15_POINT_GROUPS_EN : QC_15_POINT_GROUPS;

  const qcHighlights = [
    {
      id: "thermal",
      icon: Thermometer,
      title: isEnglish ? "Thermal Ceiling" : "Batas Suhu & Termal",
      metric:
        telemetry?.cpu_temp_c != null
          ? `CPU ${formatTemperature(telemetry.cpu_temp_c, userSettings.temperatureUnit, 1)} · GPU ${formatTemperature(telemetry.gpu_temp_c, userSettings.temperatureUnit, 1)}`
          : isEnglish
            ? "Target < 85 °C under load"
            : "Target < 85 °C beban penuh",
      done: milestoneIndex >= 2 || (telemetry?.cpu_temp_c != null && Number(telemetry.cpu_temp_c) < 88),
      inProgress: milestoneIndex === 1,
    },
    {
      id: "stress",
      icon: Timer,
      title: isEnglish ? "Stress Test Stability" : "Stabilitas Stress Test",
      metric: `${burninHours}/4 ${isEnglish ? "hrs" : "jam"} · ${telemetry?.voltage_stability == null ? "12V/5V" : `${telemetry.voltage_stability}%`}`,
      done: milestoneIndex >= 2,
      inProgress: milestoneIndex === 1,
    },
    {
      id: "storage",
      icon: HardDrive,
      title: isEnglish ? "Storage SMART Health" : "Kesehatan Storage SMART",
      metric: isEnglish ? "NVMe/SSD wear & bad-sector scan" : "Cek SMART NVMe/SSD & bad-sector",
      done: milestoneIndex >= 2,
      inProgress: milestoneIndex === 1,
    },
    {
      id: "power",
      icon: BatteryCharging,
      title: isEnglish ? "Power & Battery Health" : "Kesehatan Daya & Baterai",
      metric: isEnglish ? "PSU rail ripple & battery cycle" : "Rail PSU & kondisi sel baterai",
      done: milestoneIndex >= 2,
      inProgress: milestoneIndex === 1,
    },
  ];

  const sourceBadge = telemetry?.source === "esp32" ? (
    <span data-badge-essential="true" className="vt-badge-live">Live ESP32</span>
  ) : telemetry?.source === "admin_simulation" ? (
    <span data-badge-essential="true" className="vt-badge-simulated">Simulated / Demo</span>
  ) : (
    <span data-badge-essential="true" className="vt-badge-sample">
      {isEnglish ? "Awaiting Telemetry" : "Menunggu Telemetri"}
    </span>
  );

  return (
    <div className="min-w-0 space-y-5 text-primary">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-accent-cta">
            <ShieldCheck className="h-4 w-4 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{isEnglish ? "Customer Tracking" : "Pelacakan Pelanggan"}</span>
          </p>
          <h2 className="mt-2 font-sans text-2xl font-bold tracking-tight text-primary sm:text-3xl">
            {isEnglish ? "Assembly Status & IoT QC Telemetry" : "Status Perakitan & Telemetri IoT QC"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-secondary">
            {isEnglish
              ? "Track order progress and live sensor readings for your device. This view is read-only and explicitly separates physical ESP32 sensors from admin simulations."
              : "Lacak progres pesanan serta pembacaan sensor perangkat Anda. Tampilan ini bersifat baca-saja dan memisahkan data sensor ESP32 dari simulasi admin."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sourceBadge}
          <span className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface px-3 py-1.5 text-xs font-medium text-secondary">
            <Wifi className="h-3.5 w-3.5 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{isEnglish ? "Read-Only Status" : "Status Baca-Saja"}</span>
          </span>
        </div>
      </header>

      {userId && (
        <section className="rounded-xl border border-default bg-surface p-4 shadow-sm transition-colors duration-200 sm:p-5">
          <h3 className="tracking-tight text-sm font-bold text-primary">
            {isEnglish ? "Your Account Orders" : "Pesanan Akun Anda"}
          </h3>
          {ordersLoading ? (
            <div role="status" aria-label={isEnglish ? "Loading orders" : "Memuat daftar pesanan"} className="mt-3 grid gap-2 sm:grid-cols-2">
              {[0, 1].map((idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-default bg-canvas p-3">
                  <div className="skeleton-metallic h-3 w-28" />
                  <div className="skeleton-metallic h-4 w-44 max-w-full" />
                  <div className="skeleton-metallic h-3 w-20" />
                </div>
              ))}
            </div>
          ) : ordersError ? (
            <p role="alert" className="mt-3 text-sm text-status-danger">{ordersError}</p>
          ) : orders.length ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {orders.map((order) => (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => lookup(order.order_number || order.serial_number)}
                    className="vt-motion-press min-h-11 w-full rounded-lg border border-default bg-canvas p-3 text-left transition-colors hover:border-accent-primary/50 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
                  >
                    <span className="block font-mono text-xs font-semibold text-status-live">
                      {order.order_number || (isEnglish ? "Pending Order ID" : "Menunggu ID Pesanan")}
                    </span>
                    <span className="mt-1 block truncate text-sm font-medium text-primary">{order.product_name}</span>
                    <span className="mt-1 block text-xs text-secondary">{translateStressStatus(order.status, isEnglish)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-secondary">
              {isEnglish
                ? "No orders are linked to your account yet."
                : "Belum ada pesanan yang terhubung dengan akun Anda."}
            </p>
          )}
        </section>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          lookup(query);
        }}
        className="rounded-xl border border-default bg-surface p-4 shadow-sm transition-colors duration-200 sm:p-6"
      >
        <label htmlFor="qc-tracking-query" className="mb-2 block text-sm font-medium text-primary">
          {isEnglish ? "Unit Serial Number or Order ID" : "Nomor Seri Unit atau Nomor Pesanan"}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" strokeWidth={1.75} aria-hidden="true" />
            <input
              id="qc-tracking-query"
              value={query}
              onChange={(event) => setQuery(event.target.value.toUpperCase())}
              placeholder={
                isEnglish
                  ? "VT-PO-2026-0412 or VICI-SRV-2026-9042"
                  : "VT-PO-2026-0412 atau VICI-SRV-2026-9042"
              }
              autoComplete="off"
              className="vt-form-control box-border min-h-11 w-full min-w-0 rounded-lg border border-default bg-canvas py-2.5 pl-10 pr-3 font-mono text-sm text-primary outline-none transition-colors placeholder:text-secondary/65 focus:border-accent-primary focus:ring-2 focus:ring-accent-primary/20"
            />
          </div>
          <button
            type="submit"
            disabled={status === "loading"}
            className="vt-motion-press vt-btn-tactile min-h-11 rounded-lg bg-accent-cta px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-cta-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
          >
            {status === "loading"
              ? isEnglish
                ? "Checking…"
                : "Memeriksa…"
              : isEnglish
                ? "Track Device"
                : "Lacak Perangkat"}
          </button>
          <button
            type="button"
            onClick={handlePreviewDemoFlow}
            className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-default bg-canvas px-4 py-2.5 text-xs font-semibold text-primary transition-colors hover:border-accent-primary/45 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:text-sm"
          >
            <Sparkles className="h-4 w-4 text-accent-primary" aria-hidden="true" />
            <span>{isEnglish ? "Preview Demo QC" : "Pratinjau Demo QC"}</span>
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-status-danger">{error}</p>}
      </form>

      {status === "loading" && (
        <div role="status" aria-label={isEnglish ? "Loading IoT QC tracking status" : "Memuat status pelacakan IoT QC"} className="mt-5 space-y-4">
          <div className="space-y-3 rounded-xl border border-default bg-surface p-5 shadow-sm">
            <div className="skeleton-metallic h-4 w-36" />
            <div className="skeleton-metallic h-7 w-72 max-w-full" />
            <div className="skeleton-metallic h-3.5 w-48" />
            <div className="skeleton-metallic h-3 w-full rounded-full" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="skeleton-metallic h-28 rounded-xl border border-default" />
            ))}
          </div>
        </div>
      )}
      {status === "notfound" && (
        <section
          role="status"
          className="mt-5 rounded-xl border border-default bg-surface p-6 text-center shadow-card sm:p-8"
        >
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-default bg-canvas text-accent-cta">
            <Search className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="mt-3 font-sans text-lg font-bold text-primary">
            {isEnglish ? "No QC record found" : "Catatan IoT QC tidak ditemukan"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[54ch] text-sm text-secondary">
            {isEnglish
              ? `No order or IoT QC report matched "${query}". Check the code or preview our simulated Bench QC walkthrough.`
              : `Tidak ada pesanan atau laporan IoT QC untuk “${query}”. Periksa kembali nomor seri atau pratinjau alur Demo QC.`}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setRecord(null);
                setTelemetry(null);
                setError("");
                setStatus("idle");
              }}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-4 py-2 text-xs font-semibold text-primary hover:bg-subtle sm:text-sm"
            >
              <RotateCcw className="h-4 w-4 text-accent-cta" aria-hidden="true" />
              <span>{isEnglish ? "Reset Search" : "Reset Pencarian"}</span>
            </button>
            <button
              type="button"
              onClick={handlePreviewDemoFlow}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-cta px-4 py-2 text-xs font-semibold text-white hover:bg-accent-cta-hover sm:text-sm"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{isEnglish ? "Preview Demo QC" : "Pratinjau Demo QC"}</span>
            </button>
          </div>
        </section>
      )}

      {status === "ready" && record && typeof record === "object" && (
        <section aria-label={isEnglish ? "Device tracking status" : "Status pelacakan perangkat"} className="mt-6 space-y-5">
          <div className="vt-obsidian-panel rounded-xl p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="inline-flex max-w-full items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-accent-primary">
                  <span className="vt-pixel-led vt-pixel-led-pulse bg-accent-primary" aria-hidden="true" />
                  <span className="break-all">{record.order_id || (isEnglish ? "Unit Tracking" : "Pelacakan Unit")}</span>
                </p>
                <h2 className="tracking-tight mt-1 break-words font-sans text-xl font-bold text-[#FAFAFA]">
                  {record.device_name || (isEnglish ? "ViciTech Custom Rig" : "Unit Rakitan ViciTech")}
                </h2>
                <p className="mt-1 break-all font-mono text-sm text-[#A1A1AA]">
                  {record.serial_number || (isEnglish ? "QC serial number pending" : "Nomor seri QC sedang disiapkan")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {sourceBadge}
                <span className="vt-pixel-tag inline-flex items-center rounded border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[#FAFAFA]">
                  {translateStressStatus(record.shipping_status, isEnglish) || testLabel}
                </span>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-2 flex justify-between text-xs text-[#A1A1AA]">
                <span>{isEnglish ? "Assembly & burn-in progress" : "Progres perakitan dan uji burn-in"}</span>
                <span className="font-mono tabular-nums font-bold text-[#FAFAFA]">{Math.round(progress)}%</span>
              </div>
              <div
                className="vt-pixel-bar h-2.5 overflow-hidden rounded-[3px] bg-white/10"
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={isEnglish ? "Assembly and burn-in progress" : "Progres perakitan dan uji burn-in"}
              >
                <div
                  className="h-full w-full origin-left rounded-[2px] bg-accent-primary transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-[#A1A1AA]">
                <span>{isEnglish ? "Assembly" : "Perakitan"}</span>
                <span>{isEnglish ? "QC Stress Test" : "Uji Beban QC"}</span>
                <span>{isEnglish ? "Shipping" : "Pengiriman"}</span>
              </div>
            </div>
          </div>

          {/* 4-Step Transparent Service & QC Milestone Stepper */}
          <div className="rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-sans text-sm font-bold text-primary sm:text-base">
                {isEnglish ? "Service & QC Verification Milestones" : "Tahapan Verifikasi Servis & QC"}
              </h3>
              <span className={isLiveEsp32 ? "vt-badge-live" : isSimulatedDemo ? "vt-badge-simulated" : "vt-badge-sample"}>
                {isLiveEsp32
                  ? "Live ESP32"
                  : isSimulatedDemo
                    ? "Simulated / Demo"
                    : isEnglish
                      ? "Live Order Sync"
                      : "Sinkron Pesanan Live"}
              </span>
            </div>
            <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {QC_MILESTONES.map((step, idx) => {
                const done = idx < milestoneIndex || (idx === 3 && milestoneIndex === 3);
                const current = idx === milestoneIndex && milestoneIndex < 3;
                return (
                  <li
                    key={step.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      done
                        ? "border-emerald-500/35 bg-emerald-500/10"
                        : current
                          ? "border-accent-primary/50 bg-accent-subtle"
                          : "border-default bg-canvas opacity-75"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                          done
                            ? "bg-emerald-600 text-white"
                            : current
                              ? "bg-accent-cta text-white"
                              : "border border-default bg-surface text-secondary"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.stepNumber}
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase text-secondary">
                        {done
                          ? isEnglish
                            ? "Done"
                            : "Selesai"
                          : current
                            ? isEnglish
                              ? "Active"
                              : "Aktif"
                            : isEnglish
                              ? "Next"
                              : "Antrean"}
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-bold text-primary">
                      {isEnglish ? step.enLabel : step.idLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-secondary">
                      {isEnglish ? step.enNote : step.idNote}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Stat
              icon={Cpu}
              label={isEnglish ? "CPU Temp" : "Suhu CPU"}
              value={formatTemperature(telemetry?.cpu_temp_c, userSettings.temperatureUnit, 1)}
              detail={isEnglish ? "Latest sensor reading" : "Pembacaan sensor terbaru"}
              color="text-accent-primary"
              barColor="bg-accent-primary"
              level={telemetry?.cpu_temp_c == null ? null : (Number(telemetry.cpu_temp_c) / 120) * 100}
            />
            <Stat
              icon={Thermometer}
              label={isEnglish ? "GPU Temp" : "Suhu GPU"}
              value={formatTemperature(telemetry?.gpu_temp_c, userSettings.temperatureUnit, 1)}
              detail={isEnglish ? "Latest sensor reading" : "Pembacaan sensor terbaru"}
              color="text-amber-400"
              barColor="bg-amber-400"
              level={telemetry?.gpu_temp_c == null ? null : (Number(telemetry.gpu_temp_c) / 120) * 100}
            />
            <Stat
              icon={Gauge}
              label={isEnglish ? "Fan Speed" : "Kecepatan Kipas"}
              value={formatTelemetryMetric(telemetry?.fan_rpm, {
                compact: userSettings.compactNumbers,
                unit: "RPM",
                language: userSettings.language,
              })}
              detail={isEnglish ? "Latest sensor reading" : "Pembacaan sensor terbaru"}
              color="text-sky-400"
              barColor="bg-sky-400"
              level={telemetry?.fan_rpm == null ? null : (Number(telemetry.fan_rpm) / 2500) * 100}
            />
            <Stat
              icon={Activity}
              label={isEnglish ? "Voltage Stability" : "Stabilitas Voltase"}
              value={telemetry?.voltage_stability == null ? "—" : `${telemetry.voltage_stability}%`}
              detail={isEnglish ? "Latest sensor reading" : "Pembacaan sensor terbaru"}
              color="text-emerald-400"
              barColor="bg-emerald-400"
              level={telemetry?.voltage_stability == null ? null : Number(telemetry.voltage_stability)}
            />
            <Stat
              icon={Timer}
              label={isEnglish ? "Stress Test" : "Status Uji Beban"}
              value={translateStressStatus(telemetry?.stress_test_status, isEnglish) || testLabel}
              detail={isEnglish ? `${burninHours} / 4 hrs burn-in` : `${burninHours} / 4 jam burn-in`}
              color="text-accent-primary"
            />
          </div>

          {/* Scannable QC Checklist Highlights */}
          <div className="rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-sans text-sm font-bold text-primary sm:text-base">
                {isEnglish ? "Key Inspection Checklist" : "Ringkasan Ceklis Inspeksi Utama"}
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-secondary">
                {qcHighlights.filter((h) => h.done).length} / {qcHighlights.length}{" "}
                {isEnglish ? "verified" : "terverifikasi"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {qcHighlights.map((item) => {
                const ItemIcon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-default bg-canvas p-3"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-default bg-surface text-accent-cta">
                        <ItemIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-primary">{item.title}</p>
                        <p className="mt-0.5 break-words font-mono text-[11px] tabular-nums text-secondary">
                          {item.metric}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        item.done
                          ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : item.inProgress
                            ? "border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            : "border-default bg-subtle text-secondary"
                      }`}
                    >
                      {item.done
                        ? isEnglish
                          ? "Passed"
                          : "Lulus"
                        : item.inProgress
                          ? isEnglish
                            ? "Testing"
                            : "Diperiksa"
                          : isEnglish
                            ? "Queued"
                            : "Antrean"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-default bg-surface p-4 text-xs leading-relaxed text-secondary shadow-sm">
            <Radio className="mr-2 inline h-4 w-4 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
            {telemetry
              ? `${
                  telemetry.source === "admin_simulation"
                    ? isEnglish
                      ? "Admin simulation payload (Simulated / Demo, not a physical sensor)"
                      : "Payload simulasi admin (Simulated / Demo, bukan sensor fisik)"
                    : isEnglish
                      ? "Verified ESP32 sensor telemetry"
                      : "Telemetri sensor ESP32 terverifikasi"
                } · ${new Date(telemetry.created_at).toLocaleString(isEnglish ? "en-US" : "id-ID")}`
              : isEnglish
                ? "Awaiting telemetry payload. No fabricated sensor readings are shown as live data."
                : "Menunggu kiriman payload telemetri. Tidak ada pembacaan sensor palsu yang ditampilkan sebagai data langsung."}{" "}
            {isEnglish
              ? "Test controls are restricted to authorized QC administrators."
              : "Kontrol pengujian dibatasi khusus untuk administrator QC resmi."}
          </div>
        </section>
      )}

      {/* Protokol Inspeksi 15 Titik Hybrid IoT QC */}
      <section aria-labelledby="qc-15-points-heading" className="rounded-xl border border-default bg-surface p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5">
          <div className="min-w-0">
            <h3 id="qc-15-points-heading" className="font-sans text-base font-bold text-primary sm:text-lg">
              {isEnglish
                ? "15-Point Hybrid IoT QC Inspection Standard"
                : "Standar Inspeksi 15 Titik Hybrid IoT QC"}
            </h3>
            <p className="mt-0.5 text-xs text-secondary">
              {isEnglish
                ? "Every unit passes 3 verification groups before its digital serial certificate is issued."
                : "Setiap unit melewati 3 kelompok verifikasi sebelum terbit sertifikat serial digital."}
            </p>
          </div>
          <span className="vt-badge-simulated">
            {isEnglish ? "Reference Protocol · ESP32 v2.5" : "Protokol Referensi · ESP32 v2.5"}
          </span>
        </div>
        <span aria-hidden="true" className="vt-pixel-divider" />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {qcPointGroups.map((group) => (
            <div key={group.title} className="rounded-xl border border-default bg-canvas p-4">
              <p className="text-xs font-bold text-primary">{group.title}</p>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-secondary">
                {group.items.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-live" strokeWidth={1.75} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Request Service / QC with Saved Toolkit Preset (Zero Retyping) */}
      <section
        aria-labelledby="qc-preset-service-heading"
        className="rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-default pb-3.5">
          <div className="min-w-0">
            <h3 id="qc-preset-service-heading" className="flex items-center gap-2 font-sans text-base font-bold text-primary sm:text-lg">
              <Wrench className="h-4 w-4 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {isEnglish
                  ? "Request Service / Bench QC from Toolkit Preset"
                  : "Ajukan Servis / Bench QC dari Preset Toolkit"}
              </span>
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              {isEnglish
                ? "Auto-fill technician consultation or partner service booking with your saved Toolkit hardware specs."
                : "Isi otomatis pengajuan konsultasi teknis atau booking servis bengkel menggunakan spesifikasi rakitan Toolkit Anda."}
            </p>
          </div>
          <Link
            href="/builder"
            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-default bg-canvas px-3 py-1.5 text-xs font-semibold text-primary hover:border-accent-primary/40 hover:bg-subtle"
          >
            <Sliders className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
            <span>{isEnglish ? "Open Toolkit Builder" : "Buka Toolkit Builder"}</span>
          </Link>
        </div>

        <div className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="qc-service-preset" className="mb-1.5 block text-xs font-semibold text-primary">
                {isEnglish ? "Saved Toolkit Build / Spec Source" : "Pilih Preset Toolkit / Spesifikasi"}
              </label>
              <select
                id="qc-service-preset"
                value={selectedPresetId}
                onChange={(e) => setSelectedPresetId(e.target.value)}
                className="vt-form-control min-h-11 w-full rounded-lg border border-default bg-canvas px-3 py-2 text-xs text-primary sm:text-sm"
              >
                {savedPresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name} {preset.partsSummary ? `— ${preset.partsSummary}` : ""}
                  </option>
                ))}
                <option value="custom">
                  {isEnglish ? "Enter device specs manually…" : "Tulis spesifikasi perangkat manual…"}
                </option>
              </select>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-primary">
                {isEnglish ? "Service / Inspection Goal" : "Tujuan Layanan / Inspeksi"}
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3" role="radiogroup" aria-label="Tujuan layanan QC">
                {SERVICE_GOAL_OPTIONS.map((opt) => {
                  const active = serviceGoal === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setServiceGoal(opt.id)}
                      className={`vt-motion-press min-h-11 rounded-lg border px-2.5 py-2 text-[11px] font-semibold leading-tight transition-colors ${
                        active
                          ? "border-accent-primary bg-accent-subtle text-accent-cta"
                          : "border-default bg-canvas text-secondary hover:bg-subtle hover:text-primary"
                      }`}
                    >
                      {isEnglish ? opt.enLabel : opt.idLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {!activePreset && (
            <div>
              <label htmlFor="qc-custom-spec" className="mb-1.5 block text-xs font-semibold text-primary">
                {isEnglish ? "Device Model or Spec Summary" : "Model Perangkat atau Ringkasan Spek"}
              </label>
              <input
                id="qc-custom-spec"
                type="text"
                maxLength={240}
                value={customSpecInput}
                onChange={(e) => setCustomSpecInput(e.target.value)}
                placeholder={
                  isEnglish
                    ? "e.g. Ryzen 5 7600 + RTX 4060, 16 GB DDR5, thermal check"
                    : "Cth. Ryzen 5 7600 + RTX 4060, 16 GB DDR5, cek suhu & PSU"
                }
                className="vt-form-control min-h-11 w-full rounded-lg border border-default bg-canvas px-3 py-2 text-xs text-primary sm:text-sm"
              />
            </div>
          )}

          <div className="rounded-xl border border-default bg-canvas p-3">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
              {isEnglish ? "Pre-Filled Consultation Brief" : "Pratinjau Pengajuan Terisi Otomatis"}
            </p>
            <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-primary">
              {serviceBrief}
            </pre>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openAiConsultation(serviceBrief)}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-accent-cta px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent-cta-hover sm:flex-initial sm:text-sm"
            >
              <Bot className="h-4 w-4" aria-hidden="true" />
              <span>{isEnglish ? "Consult ViciTech Technician" : "Konsultasi Teknisi AI"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyServiceBrief()}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-default bg-canvas px-4 py-2.5 text-xs font-semibold text-primary hover:border-accent-primary/40 hover:bg-subtle sm:text-sm"
            >
              {briefCopied ? (
                <CheckCircle2 className="h-4 w-4 text-status-live" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 text-accent-cta" aria-hidden="true" />
              )}
              <span>
                {briefCopied
                  ? isEnglish
                    ? "Brief Copied"
                    : "Brief Tersalin"
                  : isEnglish
                    ? "Copy Brief"
                    : "Salin Brief"}
              </span>
            </button>

            <Link
              href={activePreset ? `/partners?preset=${encodeURIComponent(activePreset.id)}` : "/partners"}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-accent-primary/35 bg-accent-subtle px-4 py-2.5 text-xs font-semibold text-accent-cta hover:bg-accent-primary/15 sm:text-sm"
            >
              <span>{isEnglish ? "Book Verified Service Partner" : "Pilih Mitra Servis Resmi"}</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
