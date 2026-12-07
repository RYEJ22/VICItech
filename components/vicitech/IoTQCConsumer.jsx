"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  Gauge,
  HardDrive,
  Info,
  Laptop,
  PackageCheck,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Thermometer,
  Timer,
  Wifi,
  Wrench,
  XCircle,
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
import {
  classifyQcOrderBucket,
  detectQcDeviceProfile,
  isQcRecordCancelled,
} from "@/lib/services/qc-device-context";
import { PixelArtArtwork } from "@/components/ui/PixelArtArtwork";
import { formatTelemetryMetric, formatTemperature } from "@/lib/user-settings";

const SERIAL_PATTERN = /^VICI-[A-Z]{3}-\d{4}-\d{4}$/;
const ORDER_PATTERN = /^VT-[A-Z]{2,4}-\d{4}-\d{3,8}$/;
const DEFAULT_VISIBLE_ORDERS = 4;

function getProgress(record) {
  if (!record || typeof record !== "object") return 0;
  if (isQcRecordCancelled(record)) return 0;
  if (["Dikirim", "Shipped", "Delivered", "Completed", "Selesai"].includes(record.shipping_status)) return 100;
  if (record.stress_test_status === "Complete" || record.status === "Pass") return 82;
  if (record.stress_test_status === "Running" || record.status === "In Progress") {
    return Math.min(75, 35 + (Number(record.burnin_hours || 0) / 4) * 40);
  }
  return 18;
}

function translateStressStatus(rawStatus, isEnglish = false) {
  if (!rawStatus) return isEnglish ? "Awaiting Assembly" : "Menunggu Perakitan";
  const normalized = String(rawStatus).trim();
  const lower = normalized.toLowerCase();
  if (lower === "complete" || lower === "pass" || lower === "lulus") return isEnglish ? "Passed" : "Lulus";
  if (lower === "running" || lower === "in progress") return isEnglish ? "Stress Testing" : "Sedang Uji Beban";
  if (lower === "failed" || lower === "fail") return isEnglish ? "Test Failed" : "Gagal Uji";
  if (lower === "cancelled" || lower === "canceled" || lower === "dibatalkan") {
    return isEnglish ? "Cancelled" : "Dibatalkan";
  }
  if (lower === "expired" || lower === "kedaluwarsa") return isEnglish ? "Expired" : "Kedaluwarsa";
  if (lower === "pending" || lower === "pending_qc" || lower === "iot stress-test pending") {
    return isEnglish ? "Pending QC" : "Menunggu Uji QC";
  }
  if (lower === "in_qc") return isEnglish ? "In QC" : "Sedang Diuji QC";
  if (lower === "qc_passed") return isEnglish ? "QC Passed" : "Lulus QC";
  if (lower === "processing") return isEnglish ? "Processing" : "Diproses";
  if (lower === "pending_payment") return isEnglish ? "Pending Payment" : "Menunggu Pembayaran";
  if (lower === "ready to ship" || lower === "ready_to_ship") return isEnglish ? "Ready to Ship" : "Siap Kirim";
  if (lower === "shipped" || lower === "dikirim") return isEnglish ? "Shipped" : "Terkirim";
  if (lower === "completed" || lower === "selesai") return isEnglish ? "Completed" : "Selesai";
  return normalized.replace(/_/g, " ");
}

function prefersReducedMotionNow() {
  if (typeof window === "undefined") return true;
  if (document.documentElement.getAttribute("data-reduced-motion") === "true") return true;
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

const QC_15_POINT_GROUPS = [
  {
    code: "01",
    title: "Termal & Stabilitas Daya (5 Titik)",
    summary: "Uji suhu idle/burn-in CPU & GPU, kurva kipas, rail voltase 12V/5V/3.3V, serta kestabilan beban 4 jam.",
    items: [
      "Suhu idle & burn-in beban penuh CPU",
      "Suhu puncak GPU & stabilitas clock",
      "Profil kurva RPM kipas & akustik",
      "Stabilitas rail voltase PSU 12V / 5V / 3.3V",
      "Uji kestabilan daya berkelanjutan 4 jam",
    ],
  },
  {
    code: "02",
    title: "Integritas Hardware & Port (5 Titik)",
    summary: "Pemindaian SMART SSD/NVMe, uji RAM dual-channel, port I/O, kalibrasi input/layar, dan pasta termal baru.",
    items: [
      "Kesehatan SMART SSD / NVMe & bad sector",
      "Uji memori RAM dual-channel bebas error",
      "Fungsi seluruh port USB, HDMI/DP & LAN/Wi-Fi",
      "Kalibrasi layar / analog kontroler (jika ada)",
      "Inspeksi fisik bodi & aplikasi thermal paste",
    ],
  },
  {
    code: "03",
    title: "Sanitasi & Sertifikasi (5 Titik)",
    summary: "Sanitasi NIST SP 800-88, update BIOS/firmware resmi, OS bersih, serial VICI-XXX, dan segel garansi.",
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
    code: "01",
    title: "Thermal & Power Stability (5 Points)",
    summary: "CPU/GPU burn-in ceilings, fan acoustics, 12V/5V/3.3V rail stability, and continuous 4-hour load test.",
    items: [
      "CPU idle & full-load thermal burn-in temps",
      "GPU peak thermal ceiling & clock stability",
      "Fan RPM curve & acoustic noise profiling",
      "PSU 12V / 5V / 3.3V voltage rail stability",
      "Continuous 4-hour sustained power stability test",
    ],
  },
  {
    code: "02",
    title: "Hardware & Port Integrity (5 Points)",
    summary: "NVMe SMART scan, dual-channel RAM test, I/O port verification, display/input check, and fresh paste.",
    items: [
      "SSD / NVMe SMART health & bad-sector check",
      "Dual-channel RAM error-free memory verification",
      "Full USB, HDMI/DP & LAN/Wi-Fi port checks",
      "Display / analog controller calibration (if applicable)",
      "Chassis inspection & fresh thermal paste application",
    ],
  },
  {
    code: "03",
    title: "Sanitization & Certification (5 Points)",
    summary: "NIST SP 800-88 wipe, verified BIOS/UEFI firmware, clean OS setup, VICI-XXX serial, and warranty seal.",
    items: [
      "Permanent NIST SP 800-88 data sanitization",
      "Official BIOS/UEFI & latest firmware verification",
      "License verification & clean OS deployment",
      "Unique VICI-XXX serial certificate issuance",
      "Anti-static packaging & ViciCare warranty seal",
    ],
  },
];

function buildChecklistForCategory({
  category,
  telemetry,
  milestoneIndex,
  burninHours,
  temperatureUnit,
  isCancelled,
  isEnglish,
}) {
  const done = !isCancelled && milestoneIndex >= 2;
  const inProgress = !isCancelled && milestoneIndex === 1;

  if (category === "mobile_tablet") {
    return [
      {
        id: "battery",
        icon: BatteryCharging,
        title: isEnglish ? "Battery & Charge Cycle" : "Kesehatan Baterai & Pengisian",
        metric: isEnglish ? "Cell wear & fast-charge negotiation" : "Kesehatan sel baterai & fast-charge",
        done,
        inProgress,
      },
      {
        id: "thermal",
        icon: Thermometer,
        title: isEnglish ? "SoC Thermal & Throttling" : "Suhu SoC & Throttling",
        metric: isEnglish ? "Sustained app load temp check" : "Cek kestabilan suhu beban aplikasi",
        done,
        inProgress,
      },
      {
        id: "ports",
        icon: Smartphone,
        title: isEnglish ? "Display, Touch & Ports" : "Layar, Sentuh & Port I/O",
        metric: isEnglish ? "Multi-touch, USB-C & wireless check" : "Uji multi-sentuh, USB-C & nirkabel",
        done,
        inProgress,
      },
      {
        id: "wipe",
        icon: HardDrive,
        title: isEnglish ? "Storage & Clean Reset" : "Storage & Sanitasi Data",
        metric: isEnglish ? "Flash health & NIST factory wipe" : "Kesehatan flash & reset pabrik NIST",
        done,
        inProgress,
      },
    ];
  }

  if (category === "peripheral_accessory") {
    return [
      {
        id: "power",
        icon: BatteryCharging,
        title: isEnglish ? "Power & Connectivity" : "Kelistrikan & Konektivitas",
        metric: isEnglish ? "Cable/wireless pairing & voltage draw" : "Uji kabel/nirkabel & stabilitas daya",
        done,
        inProgress,
      },
      {
        id: "input",
        icon: Activity,
        title: isEnglish ? "Switch, Sensor & Signal Test" : "Uji Switch, Sensor & Sinyal",
        metric: isEnglish ? "Zero-chatter & response calibration" : "Kalibrasi respons & bebas error input",
        done,
        inProgress,
      },
      {
        id: "physical",
        icon: PackageCheck,
        title: isEnglish ? "Physical & Cosmetic Grade" : "Inspeksi Fisik & Kelengkapan",
        metric: isEnglish ? "Chassis, ports & hinge inspection" : "Cek fisik bodi, port & aksesoris",
        done,
        inProgress,
      },
      {
        id: "seal",
        icon: ShieldCheck,
        title: isEnglish ? "Firmware & Warranty Seal" : "Firmware & Segel ViciCare",
        metric: isEnglish ? "Anti-static pack & QC seal issuance" : "Kemasan anti-statis & segel garansi",
        done,
        inProgress,
      },
    ];
  }

  return [
    {
      id: "thermal",
      icon: Thermometer,
      title: isEnglish ? "Thermal Ceiling" : "Batas Suhu & Termal",
      metric:
        telemetry?.cpu_temp_c != null
          ? `CPU ${formatTemperature(telemetry.cpu_temp_c, temperatureUnit, 1)} · GPU ${formatTemperature(telemetry.gpu_temp_c, temperatureUnit, 1)}`
          : isEnglish
            ? "Target < 85 °C under load"
            : "Target < 85 °C beban penuh",
      done: !isCancelled && (milestoneIndex >= 2 || (telemetry?.cpu_temp_c != null && Number(telemetry.cpu_temp_c) < 88)),
      inProgress,
    },
    {
      id: "stress",
      icon: Timer,
      title: isEnglish ? "Stress Test Stability" : "Stabilitas Stress Test",
      metric: `${burninHours}/4 ${isEnglish ? "hrs" : "jam"} · ${telemetry?.voltage_stability == null ? "12V/5V" : `${telemetry.voltage_stability}%`}`,
      done,
      inProgress,
    },
    {
      id: "storage",
      icon: HardDrive,
      title: isEnglish ? "Storage SMART Health" : "Kesehatan Storage SMART",
      metric: isEnglish ? "NVMe/SSD wear & bad-sector scan" : "Cek SMART NVMe/SSD & bad-sector",
      done,
      inProgress,
    },
    {
      id: "power",
      icon: BatteryCharging,
      title: isEnglish ? "Power & Rail Stability" : "Stabilitas Daya & Rail PSU",
      metric: isEnglish ? "12V/5V/3.3V ripple & battery check" : "Rail PSU 12V/5V & kesehatan daya",
      done,
      inProgress,
    },
  ];
}

function Stat({ icon: Icon, label, value, detail, color = "text-accent-primary", barColor = "bg-accent-primary", level, muted = false }) {
  const gaugeLevel = Number.isFinite(level) ? Math.max(0, Math.min(100, level)) : null;
  return (
    <div className={`vt-card rounded-xl border border-default bg-surface p-3.5 shadow-sm transition-colors duration-200 sm:p-4 ${muted ? "opacity-80" : ""}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-secondary">
        <span className="truncate">{label}</span>
        <Icon className={`h-4 w-4 shrink-0 ${color}`} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="mt-2.5 truncate font-mono text-xl font-bold tabular-nums text-primary sm:text-2xl">{value}</p>
      {gaugeLevel !== null && (
        <div
          className="mt-2.5 h-1.5 overflow-hidden rounded-full border border-default/60 bg-subtle"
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
      <p className="mt-1.5 text-[11px] leading-snug text-secondary">{detail}</p>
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
  const [orderFilter, setOrderFilter] = useState("active");
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [activeOrderKey, setActiveOrderKey] = useState("");
  const [isPreviewingSample, setIsPreviewingSample] = useState(false);
  const [qcStandardExpanded, setQcStandardExpanded] = useState(false);
  const [savedPresets, setSavedPresets] = useState([]);
  const [selectedPresetId, setSelectedPresetId] = useState("custom");
  const [serviceGoal, setServiceGoal] = useState("bench_qc");
  const [customSpecInput, setCustomSpecInput] = useState("");
  const [briefCopied, setBriefCopied] = useState(false);

  const previousSnapshotRef = useRef(null);
  const autoFallbackAppliedRef = useRef(false);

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

  const orderSummary = useMemo(() => {
    const counts = { active: 0, completed: 0, cancelled: 0, all: orders.length };
    const categorized = orders.map((order) => {
      const bucket = classifyQcOrderBucket(order);
      counts[bucket] += 1;
      return { order, bucket };
    });
    const filtered = orderFilter === "all"
      ? categorized
      : categorized.filter((entry) => entry.bucket === orderFilter);
    return { counts, filtered };
  }, [orders, orderFilter]);

  useEffect(() => {
    if (ordersLoading || autoFallbackAppliedRef.current) return;
    if (orders.length > 0) {
      autoFallbackAppliedRef.current = true;
      if (orderSummary.counts.active === 0) {
        setOrderFilter("all");
      }
    }
  }, [orders.length, ordersLoading, orderSummary.counts.active]);

  const scrollToUnitTracking = useCallback(() => {
    if (typeof document === "undefined") return;
    window.requestAnimationFrame(() => {
      const el = document.getElementById("qc-unit-tracking-anchor");
      if (el) {
        el.scrollIntoView({
          behavior: prefersReducedMotionNow() ? "auto" : "smooth",
          block: "start",
        });
      }
    });
  }, []);

  const toggleSamplePreview = useCallback(() => {
    setError("");
    if (isPreviewingSample) {
      const prev = previousSnapshotRef.current;
      previousSnapshotRef.current = null;
      setIsPreviewingSample(false);
      if (prev) {
        setQuery(prev.query);
        setRecord(prev.record);
        setTelemetry(prev.telemetry);
        setStatus(prev.status);
        setError(prev.error);
        setActiveOrderKey(prev.activeOrderKey);
      } else {
        setQuery("");
        setRecord(null);
        setTelemetry(null);
        setStatus("idle");
        setActiveOrderKey("");
      }
      return;
    }

    previousSnapshotRef.current = {
      query,
      record,
      telemetry,
      status,
      error,
      activeOrderKey,
    };
    setIsPreviewingSample(true);
    setActiveOrderKey("");
    setQuery(SIMULATED_DEMO_QC_RECORD.serial_number);
    setRecord(SIMULATED_DEMO_QC_RECORD);
    setTelemetry(SIMULATED_DEMO_QC_TELEMETRY);
    setStatus("ready");
    scrollToUnitTracking();
  }, [activeOrderKey, error, isPreviewingSample, query, record, scrollToUnitTracking, status, telemetry]);

  const handleCopyServiceBrief = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(serviceBrief);
        setBriefCopied(true);
        return;
      }
    } catch {
      // Fall through to execCommand fallback
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = serviceBrief;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      setBriefCopied(Boolean(copied));
    } catch {
      setBriefCopied(false);
    }
  };

  useEffect(() => {
    if (!onTelemetrySourceChange) return;
    if (telemetry?.source === "esp32") {
      onTelemetrySourceChange("esp32");
    } else if (telemetry?.source === "admin_simulation" || isPreviewingSample) {
      onTelemetrySourceChange("admin_simulation");
    } else {
      onTelemetrySourceChange("idle");
    }
  }, [isPreviewingSample, onTelemetrySourceChange, telemetry?.source]);

  const refreshOrders = useCallback(async (nextUserId) => {
    setUserId(nextUserId || "");
    setOrdersError("");
    autoFallbackAppliedRef.current = false;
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

  const lookup = useCallback(async (value, fallbackOrder = null) => {
    const normalized = String(value ?? "").trim().toUpperCase();
    previousSnapshotRef.current = null;
    setIsPreviewingSample(false);
    setQuery(normalized);

    if (!SERIAL_PATTERN.test(normalized) && !ORDER_PATTERN.test(normalized)) {
      if (fallbackOrder) {
        const isCancelled = isQcRecordCancelled(fallbackOrder);
        setError("");
        setTelemetry(null);
        setRecord({
          order_id: fallbackOrder.order_number || "",
          serial_number: fallbackOrder.serial_number || "",
          device_name: fallbackOrder.product_name,
          status: fallbackOrder.status || (isEnglish ? "Awaiting IoT QC" : "Menunggu Uji IoT QC"),
          payment_status: fallbackOrder.payment_status || null,
          stress_test_status: isCancelled ? "Cancelled" : "Pending",
          shipping_status: fallbackOrder.status || (isEnglish ? "In Assembly" : "Dalam Perakitan"),
          burnin_hours: 0,
          created_at: fallbackOrder.created_at || null,
          source: "order",
        });
        setStatus("ready");
        return;
      }
      setError(
        isEnglish
          ? "Enter a valid ViciTech serial or order number (e.g. VT-PO-2026-0412 or VICI-SRV-2026-9042)."
          : "Masukkan nomor seri ViciTech atau nomor pesanan yang valid (contoh: VT-PO-2026-0412 atau VICI-SRV-2026-9042).",
      );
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

      const ownedOrder =
        fallbackOrder ||
        orders.find((order) => (
          order?.order_number?.toUpperCase() === normalized ||
          order?.serial_number?.toUpperCase() === normalized
        ));
      if (ownedOrder) {
        const isCancelled = isQcRecordCancelled(ownedOrder);
        setRecord({
          order_id: ownedOrder.order_number,
          serial_number: ownedOrder.serial_number || "",
          device_name: ownedOrder.product_name,
          status: ownedOrder.status || (isEnglish ? "Awaiting IoT QC" : "Menunggu Uji IoT QC"),
          payment_status: ownedOrder.payment_status || null,
          stress_test_status: isCancelled ? "Cancelled" : "Pending",
          shipping_status: ownedOrder.status || (isEnglish ? "In Assembly" : "Dalam Perakitan"),
          burnin_hours: 0,
          created_at: ownedOrder.created_at || null,
          source: "order",
        });
        setStatus("ready");
        return;
      }

      setRecord(null);
      setStatus("notfound");
    } catch (lookupError) {
      console.error("[ViciTech] Public QC tracking lookup failed:", lookupError);
      setError(
        lookupError.message ||
          (isEnglish ? "QC tracking record could not be loaded." : "Data pelacakan QC tidak dapat dimuat."),
      );
      setRecord(null);
      setStatus("error");
    }
  }, [isEnglish, orders]);

  const selectAccountOrder = useCallback(
    async (order) => {
      if (!order) return;
      const trackingCode = String(order.order_number || order.serial_number || "").trim().toUpperCase();
      setActiveOrderKey(String(order.id || trackingCode));
      await lookup(trackingCode, order);
      scrollToUnitTracking();
    },
    [lookup, scrollToUnitTracking],
  );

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
          setError(
            isEnglish
              ? "Live telemetry stream disconnected. Last reading remains visible; reload to retry."
              : "Aliran telemetri langsung sedang terputus. Status terakhir tetap ditampilkan; muat ulang untuk mencoba kembali.",
          );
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
          setError(`${isEnglish ? "Failed to load telemetry" : "Gagal memuat telemetri"}: ${telemetryError.message}`);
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
        if (active) setError(telemetryError.message || (isEnglish ? "Failed to load telemetry." : "Gagal memuat telemetri."));
      });

    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [isEnglish, record?.serial_number, record?.source]);

  const isCancelledOrder = isQcRecordCancelled(record);
  const progress = getProgress(record);
  const milestoneIndex = isCancelledOrder ? -1 : resolveQcMilestoneIndex(record);
  const isLiveEsp32 = telemetry?.source === "esp32";
  const isSimulatedDemo = isPreviewingSample || telemetry?.source === "admin_simulation" || record?.source === "admin_simulation";
  const testLabel = translateStressStatus(record?.stress_test_status || record?.status, isEnglish);
  const burninHours = Number(telemetry?.burnin_hours ?? record?.burnin_hours ?? 0);
  const qcPointGroups = isEnglish ? QC_15_POINT_GROUPS_EN : QC_15_POINT_GROUPS;
  const deviceProfile = useMemo(() => detectQcDeviceProfile(record?.device_name), [record?.device_name]);

  const qcHighlights = useMemo(
    () =>
      buildChecklistForCategory({
        category: deviceProfile.category,
        telemetry,
        milestoneIndex,
        burninHours,
        temperatureUnit: userSettings.temperatureUnit,
        isCancelled: isCancelledOrder,
        isEnglish,
      }),
    [burninHours, deviceProfile.category, isCancelledOrder, isEnglish, milestoneIndex, telemetry, userSettings.temperatureUnit],
  );

  const verifiedHighlightsCount = qcHighlights.filter((h) => h.done).length;

  const sourceBadge = isLiveEsp32 ? (
    <span data-badge-essential="true" className="vt-badge-live">Live ESP32</span>
  ) : isSimulatedDemo ? (
    <span data-badge-essential="true" className="vt-badge-simulated">Simulated / Demo</span>
  ) : isCancelledOrder ? (
    <span data-badge-essential="true" className="inline-flex items-center gap-1.5 rounded border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
      {isEnglish ? "Order Cancelled" : "Pesanan Dibatalkan"}
    </span>
  ) : (
    <span data-badge-essential="true" className="vt-badge-sample">
      {isEnglish ? "Awaiting Telemetry" : "Menunggu Telemetri"}
    </span>
  );

  const sensorDetailFallback = isCancelledOrder
    ? isEnglish
      ? "Order cancelled · QC skipped"
      : "Pesanan dibatalkan · QC dilewati"
    : !deviceProfile.supportsThermalBurnIn
      ? isEnglish
        ? "PC/laptop thermal metric only"
        : "Khusus metrik termal PC/laptop"
      : isEnglish
        ? "Awaiting ESP32 sensor"
        : "Menunggu sensor ESP32";

  const sensorActiveDetail = isLiveEsp32
    ? isEnglish
      ? "ESP32 live sensor"
      : "Sensor ESP32 langsung"
    : isEnglish
      ? "Simulated preview value"
      : "Nilai pratinjau simulasi";

  const visibleOrders = showAllOrders
    ? orderSummary.filtered
    : orderSummary.filtered.slice(0, DEFAULT_VISIBLE_ORDERS);

  const filterTabs = [
    { id: "active", label: isEnglish ? "Active" : "Aktif", count: orderSummary.counts.active },
    { id: "completed", label: isEnglish ? "Completed" : "Selesai", count: orderSummary.counts.completed },
    { id: "cancelled", label: isEnglish ? "Cancelled" : "Dibatalkan", count: orderSummary.counts.cancelled },
    { id: "all", label: isEnglish ? "All" : "Semua", count: orderSummary.counts.all },
  ];

  const DeviceIcon =
    deviceProfile.category === "mobile_tablet"
      ? Smartphone
      : deviceProfile.category === "peripheral_accessory"
        ? PackageCheck
        : Laptop;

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
              ? "Track order progress and sensor readings for your device. This panel is read-only and strictly separates physical ESP32 sensors from simulated previews."
              : "Lacak progres pesanan serta pembacaan sensor perangkat Anda. Tampilan ini bersifat baca-saja dan memisahkan sensor fisik ESP32 dari pratinjau simulasi."}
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
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="tracking-tight text-sm font-bold text-primary">
                {isEnglish ? "Your Account Orders" : "Pesanan Akun Anda"}
              </h3>
              {!ordersLoading && (
                <span className="rounded-full border border-default bg-canvas px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-secondary">
                  {orders.length}
                </span>
              )}
            </div>
            {!ordersLoading && orders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isEnglish ? "Filter account orders" : "Filter pesanan akun"}>
                {filterTabs.map((tab) => {
                  const isActiveTab = orderFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={isActiveTab}
                      onClick={() => {
                        setOrderFilter(tab.id);
                        setShowAllOrders(false);
                      }}
                      className={`vt-motion-press inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-9 ${
                        isActiveTab
                          ? "border-accent-primary bg-accent-subtle text-accent-cta"
                          : "border-default bg-canvas text-secondary hover:border-accent-primary/40 hover:text-primary"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-85">{tab.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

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
          ) : orderSummary.filtered.length > 0 ? (
            <>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {visibleOrders.map(({ order, bucket }) => {
                  const code = String(order.order_number || order.serial_number || "").trim().toUpperCase();
                  const isSelected =
                    !isPreviewingSample &&
                    status === "ready" &&
                    ((activeOrderKey && activeOrderKey === String(order.id || code)) ||
                      (code && (record?.order_id?.toUpperCase() === code || record?.serial_number?.toUpperCase() === code)));
                  const bucketBadgeClass =
                    bucket === "cancelled"
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : bucket === "completed"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-accent-primary/35 bg-accent-subtle text-accent-cta";
                  const bucketText =
                    bucket === "cancelled"
                      ? isEnglish ? "Cancelled" : "Dibatalkan"
                      : bucket === "completed"
                        ? isEnglish ? "Completed" : "Selesai"
                        : isEnglish ? "Active" : "Aktif";

                  return (
                    <li key={order.id}>
                      <button
                        type="button"
                        onClick={() => void selectAccountOrder(order)}
                        aria-pressed={Boolean(isSelected)}
                        className={`vt-motion-press min-h-11 w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 ${
                          isSelected
                            ? "border-accent-primary bg-accent-subtle shadow-sm"
                            : "border-default bg-canvas hover:border-accent-primary/50 hover:bg-subtle"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs font-semibold text-status-live">
                            {order.order_number || (isEnglish ? "Pending Order ID" : "Menunggu ID Pesanan")}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isSelected && (
                              <span className="rounded bg-accent-cta px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                                {isEnglish ? "Tracking" : "Dipantau"}
                              </span>
                            )}
                            <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${bucketBadgeClass}`}>
                              {bucketText}
                            </span>
                          </div>
                        </div>
                        <span className="mt-1 block truncate text-sm font-medium text-primary">{order.product_name}</span>
                        <span className="mt-0.5 block truncate text-xs text-secondary">
                          {translateStressStatus(order.status, isEnglish)}
                          {order.serial_number ? ` · ${order.serial_number}` : ""}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {orderSummary.filtered.length > DEFAULT_VISIBLE_ORDERS && (
                <div className="mt-3 flex justify-center sm:justify-start">
                  <button
                    type="button"
                    onClick={() => setShowAllOrders((prev) => !prev)}
                    className="vt-motion-press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-3.5 py-2 text-xs font-semibold text-primary hover:border-accent-primary/45 hover:bg-subtle"
                  >
                    {showAllOrders ? (
                      <>
                        <ChevronUp className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                        <span>{isEnglish ? "Show fewer orders" : "Tampilkan lebih ringkas"}</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                        <span>
                          {isEnglish
                            ? `Show all ${orderSummary.filtered.length} orders`
                            : `Lihat semua ${orderSummary.filtered.length} pesanan`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          ) : orders.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-canvas px-3.5 py-3 text-xs text-secondary">
              <span>
                {isEnglish
                  ? "No orders match this status filter."
                  : "Tidak ada pesanan pada filter status ini."}
              </span>
              <button
                type="button"
                onClick={() => setOrderFilter("all")}
                className="vt-motion-press inline-flex min-h-11 items-center rounded-lg border border-default bg-surface px-3 py-1.5 font-semibold text-accent-cta hover:border-accent-primary/45"
              >
                {isEnglish ? "Show all orders" : "Lihat semua pesanan"}
              </button>
            </div>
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
          void lookup(query);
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
            aria-pressed={isPreviewingSample}
            onClick={toggleSamplePreview}
            className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:text-sm ${
              isPreviewingSample
                ? "border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "border-default bg-canvas text-primary hover:border-accent-primary/45 hover:bg-subtle"
            }`}
          >
            {isPreviewingSample ? (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                <span>{isEnglish ? "Exit Sample Preview" : "Tutup Pratinjau Sampel"}</span>
              </>
            ) : (
              <>
                <Eye className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                <span>{isEnglish ? "Preview Sample Telemetry" : "Pratinjau Telemetri Sampel"}</span>
              </>
            )}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-status-danger">{error}</p>}
      </form>

      {status === "idle" && (
        <section
          aria-label={isEnglish ? "Serial lookup guidance" : "Panduan pelacakan unit"}
          className="rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-default bg-canvas text-accent-cta">
                <Radio className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="font-sans text-sm font-bold text-primary sm:text-base">
                  {isEnglish ? "Ready for Unit & Telemetry Lookup" : "Siap Melacak Unit & Telemetri"}
                </h3>
                <p className="mt-1 max-w-[65ch] text-xs leading-relaxed text-secondary sm:text-sm">
                  {isEnglish
                    ? "Select an order above, enter a VT-PO or VICI-SRV code, or open a clearly labeled simulated preview to inspect how live 15-point ESP32 bench reports appear."
                    : "Pilih pesanan di atas, masukkan kode VT-PO / VICI-SRV, atau aktifkan pratinjau simulasi untuk melihat contoh laporan telemetri bench ESP32 15-titik."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleSamplePreview}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{isEnglish ? "Preview Sample (Simulated)" : "Pratinjau Sampel (Simulasi)"}</span>
            </button>
          </div>
        </section>
      )}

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
                setActiveOrderKey("");
                setIsPreviewingSample(false);
                setStatus("idle");
              }}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-4 py-2 text-xs font-semibold text-primary hover:bg-subtle sm:text-sm"
            >
              <RotateCcw className="h-4 w-4 text-accent-cta" aria-hidden="true" />
              <span>{isEnglish ? "Reset Search" : "Reset Pencarian"}</span>
            </button>
            <button
              type="button"
              onClick={toggleSamplePreview}
              className="vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-cta px-4 py-2 text-xs font-semibold text-white hover:bg-accent-cta-hover sm:text-sm"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{isEnglish ? "Preview Sample Telemetry" : "Pratinjau Telemetri Sampel"}</span>
            </button>
          </div>
        </section>
      )}

      {status === "ready" && record && typeof record === "object" && (
        <section
          id="qc-unit-tracking-anchor"
          aria-label={isEnglish ? "Device tracking status" : "Status pelacakan perangkat"}
          className="mt-6 scroll-mt-24 space-y-4"
        >
          {isSimulatedDemo && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-3 text-xs text-sky-900 dark:text-sky-200">
              <div className="flex min-w-0 items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                <p className="min-w-0 leading-relaxed">
                  <strong className="font-semibold">
                    {isEnglish ? "Simulated Telemetry Preview:" : "Pratinjau Telemetri Simulasi:"}
                  </strong>{" "}
                  {isEnglish
                    ? "Displaying controlled sample Bench QC metrics so you can inspect the format. This is not a physical ESP32 reading for your order."
                    : "Menampilkan contoh data uji Bench QC simulasi agar Anda dapat melihat format laporan. Ini bukan pembacaan sensor fisik pesanan Anda."}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleSamplePreview}
                className="vt-motion-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-sky-500/35 bg-surface px-3 py-1.5 font-semibold text-primary hover:bg-subtle"
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEnglish ? "Exit Preview" : "Keluar Pratinjau"}</span>
              </button>
            </div>
          )}

          {isCancelledOrder && !isSimulatedDemo && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-900 dark:text-rose-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong className="font-semibold">
                  {isEnglish ? "Order Cancelled — QC Not Executed:" : "Pesanan Dibatalkan — Uji QC Tidak Dijalankan:"}
                </strong>{" "}
                {isEnglish
                  ? "This order is cancelled or expired, so bench stress-testing and ESP32 sensor telemetry were not started."
                  : "Pesanan ini berstatus dibatalkan atau kedaluwarsa, sehingga pengujian bench dan telemetri sensor ESP32 tidak dijalankan."}
              </p>
            </div>
          )}

          <div className="vt-card rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="inline-flex max-w-full items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-accent-primary">
                  <span className="vt-pixel-led vt-pixel-led-pulse bg-accent-primary" aria-hidden="true" />
                  <span className="break-all">{record.order_id || (isEnglish ? "Unit Tracking" : "Pelacakan Unit")}</span>
                </p>
                <h2 className="tracking-tight mt-1 break-words font-sans text-xl font-bold text-primary">
                  {record.device_name || (isEnglish ? "ViciTech Custom Rig" : "Unit Rakitan ViciTech")}
                </h2>
                <p className="mt-1 break-all font-mono text-sm text-secondary">
                  {record.serial_number || (isEnglish ? "QC serial number pending" : "Nomor seri QC sedang disiapkan")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded border border-default bg-canvas px-2.5 py-1 text-[11px] font-medium text-primary">
                  <DeviceIcon className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                  <span>{isEnglish ? deviceProfile.labelEn : deviceProfile.labelId}</span>
                </span>
                {sourceBadge}
                <span className="vt-pixel-tag inline-flex items-center rounded border border-default bg-subtle px-2.5 py-1 text-primary">
                  {translateStressStatus(record.shipping_status, isEnglish) || testLabel}
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-default bg-canvas px-3 py-2 text-xs leading-relaxed text-secondary">
              <Info className="mr-1.5 inline h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
              <span>{isEnglish ? deviceProfile.relevanceNoteEn : deviceProfile.relevanceNoteId}</span>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex justify-between text-xs text-secondary">
                <span>
                  {isCancelledOrder
                    ? isEnglish
                      ? "Order stopped before bench intake"
                      : "Pesanan berhenti sebelum antrean bench"
                    : isEnglish
                      ? "Assembly & burn-in progress"
                      : "Progres perakitan dan uji burn-in"}
                </span>
                <span className="font-mono tabular-nums font-bold text-primary">{Math.round(progress)}%</span>
              </div>
              <div
                className="vt-pixel-bar h-2.5 overflow-hidden rounded-[3px] border border-default/60 bg-subtle"
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={isEnglish ? "Assembly and burn-in progress" : "Progres perakitan dan uji burn-in"}
              >
                <div
                  className={`h-full w-full origin-left rounded-[2px] transition-transform duration-300 motion-reduce:transition-none ${
                    isCancelledOrder ? "bg-rose-500/60" : "bg-accent-primary"
                  }`}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-secondary">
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
              {isCancelledOrder && !isSimulatedDemo ? (
                <span className="inline-flex items-center rounded border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  {isEnglish ? "Cancelled" : "Dibatalkan"}
                </span>
              ) : (
                <span className={isLiveEsp32 ? "vt-badge-live" : isSimulatedDemo ? "vt-badge-simulated" : "vt-badge-sample"}>
                  {isLiveEsp32
                    ? "Live ESP32"
                    : isSimulatedDemo
                      ? "Simulated / Demo"
                      : isEnglish
                        ? "Live Order Sync"
                        : "Sinkron Pesanan Live"}
                </span>
              )}
            </div>
            <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {QC_MILESTONES.map((step, idx) => {
                const done = !isCancelledOrder && (idx < milestoneIndex || (idx === 3 && milestoneIndex === 3));
                const current = !isCancelledOrder && idx === milestoneIndex && milestoneIndex < 3;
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
                        {isCancelledOrder
                          ? isEnglish
                            ? "Stopped"
                            : "Berhenti"
                          : done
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
              value={
                telemetry?.cpu_temp_c != null
                  ? formatTemperature(telemetry.cpu_temp_c, userSettings.temperatureUnit, 1)
                  : !deviceProfile.supportsThermalBurnIn
                    ? "N/A"
                    : "—"
              }
              detail={telemetry?.cpu_temp_c != null ? sensorActiveDetail : sensorDetailFallback}
              color="text-accent-primary"
              barColor="bg-accent-primary"
              level={telemetry?.cpu_temp_c == null ? null : (Number(telemetry.cpu_temp_c) / 120) * 100}
              muted={isCancelledOrder || (!deviceProfile.supportsThermalBurnIn && telemetry?.cpu_temp_c == null)}
            />
            <Stat
              icon={Thermometer}
              label={isEnglish ? "GPU Temp" : "Suhu GPU"}
              value={
                telemetry?.gpu_temp_c != null
                  ? formatTemperature(telemetry.gpu_temp_c, userSettings.temperatureUnit, 1)
                  : !deviceProfile.supportsThermalBurnIn
                    ? "N/A"
                    : "—"
              }
              detail={telemetry?.gpu_temp_c != null ? sensorActiveDetail : sensorDetailFallback}
              color="text-amber-600 dark:text-amber-400"
              barColor="bg-amber-500"
              level={telemetry?.gpu_temp_c == null ? null : (Number(telemetry.gpu_temp_c) / 120) * 100}
              muted={isCancelledOrder || (!deviceProfile.supportsThermalBurnIn && telemetry?.gpu_temp_c == null)}
            />
            <Stat
              icon={Gauge}
              label={isEnglish ? "Fan Speed" : "Kecepatan Kipas"}
              value={
                telemetry?.fan_rpm != null
                  ? formatTelemetryMetric(telemetry.fan_rpm, {
                      compact: userSettings.compactNumbers,
                      unit: "RPM",
                      language: userSettings.language,
                    })
                  : !deviceProfile.supportsThermalBurnIn
                    ? "N/A"
                    : "—"
              }
              detail={telemetry?.fan_rpm != null ? sensorActiveDetail : sensorDetailFallback}
              color="text-sky-600 dark:text-sky-400"
              barColor="bg-sky-500"
              level={telemetry?.fan_rpm == null ? null : (Number(telemetry.fan_rpm) / 2500) * 100}
              muted={isCancelledOrder || (!deviceProfile.supportsThermalBurnIn && telemetry?.fan_rpm == null)}
            />
            <Stat
              icon={Activity}
              label={isEnglish ? "Voltage Stability" : "Stabilitas Voltase"}
              value={
                telemetry?.voltage_stability != null
                  ? `${telemetry.voltage_stability}%`
                  : !deviceProfile.supportsThermalBurnIn
                    ? "N/A"
                    : "—"
              }
              detail={telemetry?.voltage_stability != null ? sensorActiveDetail : sensorDetailFallback}
              color="text-emerald-600 dark:text-emerald-400"
              barColor="bg-emerald-500"
              level={telemetry?.voltage_stability == null ? null : Number(telemetry.voltage_stability)}
              muted={isCancelledOrder || (!deviceProfile.supportsThermalBurnIn && telemetry?.voltage_stability == null)}
            />
            <Stat
              icon={Timer}
              label={!deviceProfile.supportsThermalBurnIn ? (isEnglish ? "QC Track" : "Jalur QC") : (isEnglish ? "Stress Test" : "Status Uji Beban")}
              value={
                !deviceProfile.supportsThermalBurnIn && !isCancelledOrder && !telemetry
                  ? isEnglish
                    ? "Functional QC"
                    : "QC Fungsional"
                  : translateStressStatus(telemetry?.stress_test_status, isEnglish) || testLabel
              }
              detail={
                isCancelledOrder
                  ? isEnglish
                    ? "Cancelled before QC"
                    : "Batal sebelum QC"
                  : !deviceProfile.supportsThermalBurnIn
                    ? isEnglish
                      ? "Category functional check"
                      : "Cek fungsi kategori unit"
                    : isEnglish
                      ? `${burninHours} / 4 hrs burn-in`
                      : `${burninHours} / 4 jam burn-in`
              }
              color="text-accent-primary"
              muted={isCancelledOrder}
            />
          </div>

          {/* Scannable QC Checklist Highlights */}
          <div className="rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-sans text-sm font-bold text-primary sm:text-base">
                {isEnglish ? "Key Inspection Checklist" : "Ringkasan Ceklis Inspeksi Utama"}
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-secondary">
                {isCancelledOrder
                  ? isEnglish
                    ? "QC skipped (Order cancelled)"
                    : "QC dilewati (Pesanan dibatalkan)"
                  : verifiedHighlightsCount === 0
                    ? isEnglish
                      ? `0 / ${qcHighlights.length} verified · Awaiting intake`
                      : `0 / ${qcHighlights.length} terverifikasi · Menunggu antrean`
                    : `${verifiedHighlightsCount} / ${qcHighlights.length} ${isEnglish ? "verified" : "terverifikasi"}`}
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
                        isCancelledOrder
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          : item.done
                            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : item.inProgress
                              ? "border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              : "border-default bg-subtle text-secondary"
                      }`}
                    >
                      {isCancelledOrder
                        ? isEnglish
                          ? "Skipped"
                          : "Dilewati"
                        : item.done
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-surface p-4 text-xs leading-relaxed text-secondary shadow-sm">
            <div className="min-w-0 flex-1">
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
                : isCancelledOrder
                  ? isEnglish
                    ? "Order cancelled before bench intake. No telemetry stream was recorded."
                    : "Pesanan dibatalkan sebelum antrean bench. Tidak ada aliran telemetri yang tercatat."
                  : isEnglish
                    ? "Awaiting telemetry payload. No fabricated sensor readings are shown as live data."
                    : "Menunggu kiriman payload telemetri. Tidak ada pembacaan sensor palsu yang ditampilkan sebagai data langsung."}{" "}
              {isEnglish
                ? "Test controls are restricted to authorized QC administrators."
                : "Kontrol pengujian dibatasi khusus untuk administrator QC resmi."}
            </div>
            {!telemetry && !isCancelledOrder && !isPreviewingSample && (
              <button
                type="button"
                onClick={toggleSamplePreview}
                className="vt-motion-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-default bg-canvas px-3 py-1.5 font-semibold text-primary hover:border-accent-primary/45 hover:bg-subtle"
              >
                <Eye className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
                <span>{isEnglish ? "Preview Sample Telemetry" : "Pratinjau Telemetri Sampel"}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Protokol Inspeksi 15 Titik Hybrid IoT QC */}
      <section aria-labelledby="qc-15-points-heading" className="rounded-xl border border-default bg-surface p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3">
          <div className="min-w-0">
            <h3 id="qc-15-points-heading" className="font-sans text-base font-bold text-primary sm:text-lg">
              {isEnglish
                ? "15-Point Hybrid IoT QC Inspection Standard"
                : "Standar Inspeksi 15 Titik Hybrid IoT QC"}
            </h3>
            <p className="mt-0.5 text-xs text-secondary">
              {isEnglish
                ? "Every PC/laptop build passes 3 verification groups before its digital serial certificate is issued."
                : "Setiap unit rakitan melewati 3 kelompok verifikasi sebelum terbit sertifikat serial digital."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="vt-badge-simulated">
              {isEnglish ? "Reference Protocol · ESP32 v2.5" : "Protokol Referensi · ESP32 v2.5"}
            </span>
            <button
              type="button"
              aria-expanded={qcStandardExpanded}
              onClick={() => setQcStandardExpanded((prev) => !prev)}
              className="vt-motion-press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-3 py-1.5 text-xs font-semibold text-primary hover:border-accent-primary/45 hover:bg-subtle"
            >
              {qcStandardExpanded ? (
                <>
                  <ChevronUp className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                  <span>{isEnglish ? "Compact summary" : "Ringkas daftar"}</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                  <span>{isEnglish ? "Show all 15 points" : "Lihat detail 15 titik"}</span>
                </>
              )}
            </button>
          </div>
        </div>
        <span aria-hidden="true" className="vt-pixel-divider" />
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
          <PixelArtArtwork
            src="/images/pixel/status-qc-passed.png"
            width={480}
            height={360}
            alt={
              isEnglish
                ? "Pixel-art diagnostic terminal showing 15-point IoT QC Passed telemetry check"
                : "Ilustrasi terminal diagnostik uji 15 titik IoT QC Lulus"
            }
            caption={isEnglish ? "BENCH TELEMETRY · 15-POINT QC" : "TELEMETRI BENCH · QC 15 TITIK"}
            badgeLabel="QC Passed"
            badgeVariant="live"
          />
          <PixelArtArtwork
            src="/images/pixel/status-nist-wipe.png"
            width={480}
            height={360}
            alt={
              isEnglish
                ? "Pixel-art NVMe SSD undergoing NIST SP 800-88 permanent cryptographic wipe verification"
                : "Ilustrasi SSD NVMe lolos verifikasi sanitasi data permanen NIST SP 800-88"
            }
            caption="SANITIZATION · NIST SP 800-88"
            badgeLabel={isEnglish ? "Data Wipe Verified" : "Wipe Terverifikasi"}
            badgeVariant="simulated"
          />
        </div>
        <div className="mt-3.5 grid gap-3 md:grid-cols-3">
          {qcPointGroups.map((group) => (
            <div key={group.code} className="rounded-xl border border-default bg-canvas p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-accent-cta">{group.code}</span>
                <span className="rounded-full border border-default bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-secondary">
                  {isEnglish ? "5 pts" : "5 titik"}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-bold text-primary">{group.title}</p>
              {qcStandardExpanded ? (
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-secondary">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-live" strokeWidth={1.75} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-secondary">{group.summary}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Request Service / QC with Saved Toolkit Preset (Zero Retyping) */}
      <section
        aria-labelledby="qc-preset-service-heading"
        className="rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-default pb-3.5">
          <div className="min-w-0">
            <h3 id="qc-preset-service-heading" className="flex items-center gap-2 font-sans text-base font-bold text-primary sm:text-lg">
              <Wrench className="h-4 w-4 shrink-0 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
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
            className="vt-motion-press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-3.5 py-2 text-xs font-semibold text-primary hover:border-accent-primary/40 hover:bg-subtle"
          >
            <Sliders className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
            <span>{isEnglish ? "Open Toolkit Builder" : "Buka Toolkit Builder"}</span>
          </Link>
        </div>

        <div className="mt-4 space-y-3.5">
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
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3" role="radiogroup" aria-label={isEnglish ? "QC service goal" : "Tujuan layanan QC"}>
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
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                {isEnglish ? "Pre-Filled Consultation Brief" : "Pratinjau Pengajuan Terisi Otomatis"}
              </p>
              <span role="status" aria-live="polite" className="font-mono text-[11px] font-semibold text-status-live">
                {briefCopied
                  ? isEnglish
                    ? "Copied to clipboard"
                    : "Tersalin ke papan klip"
                  : ""}
              </span>
            </div>
            <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-primary">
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
