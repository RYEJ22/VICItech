"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Activity, Cpu, Radio, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PixelArtArtwork } from "@/components/ui/PixelArtArtwork";
import { PixelCoreVideo } from "@/components/ui/PixelCoreVideo";
import { PixelGearDivider } from "@/components/ui/PixelGearDivider";
import { LiveCableConnector } from "@/components/ui/LiveCableConnector";
import { PixelGearAccent } from "@/components/ui/PixelGearAccent";
import { PixelGearIcon } from "@/components/ui/PixelGearIcon";
import SpotlightCard from "./SpotlightCard";

const IoTQCConsumer = dynamic(() => import("./IoTQCConsumer"), {
  loading: () => (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat engine telemetri IoT QC"
      className="space-y-4 rounded-[2px] border-2 border-default bg-surface p-6"
    >
      <div className="skeleton-metallic h-6 w-48 rounded-[2px]" />
      <div className="skeleton-metallic h-11 w-full rounded-[2px]" />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="skeleton-metallic h-24 rounded-[2px]" />
        <div className="skeleton-metallic h-24 rounded-[2px]" />
        <div className="skeleton-metallic h-24 rounded-[2px]" />
      </div>
    </div>
  ),
});

export default function QCPanelDashboard() {
  const { t, isEnglish } = useLanguage();
  const qc = t.routes.qcPanel;
  const [clock, setClock] = useState("00:00:00");
  const [initialSerial, setInitialSerial] = useState("");
  const [telemetrySource, setTelemetrySource] = useState("idle");

  const localizedStats = [
    { label: qc.statEngineLabel, value: qc.statEngineValue, icon: Cpu },
    { label: qc.statStorageLabel, value: qc.statStorageValue, icon: ShieldCheck },
    { label: qc.statModeLabel, value: qc.statModeValue, icon: Radio },
  ];

  useEffect(() => {
    const updateClock = () =>
      setClock(new Date().toLocaleTimeString(isEnglish ? "en-US" : "id-ID", { hour12: false }));
    updateClock();
    const intervalId = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(intervalId);
  }, [isEnglish]);

  useEffect(() => {
    const order = new URLSearchParams(window.location.search).get("order");
    if (order) {
      setInitialSerial(order);
    }
  }, []);

  const sourceMeta =
    telemetrySource === "esp32"
      ? {
          badgeClass: "vt-badge-live",
          badgeLabel: "Live ESP32",
          description: isEnglish
            ? "Displaying live temperature, fan RPM, and voltage telemetry directly from the ESP32 smart bench sensor."
            : "Menampilkan pembacaan suhu, kipas, dan voltase langsung dari sensor smart bench ESP32.",
          footerLabel: "Live ESP32",
          statusLabel: isEnglish ? "Active (Physical Sensor)" : "Aktif (Sensor Fisik)",
        }
      : telemetrySource === "admin_simulation"
        ? {
            badgeClass: "vt-badge-simulated",
            badgeLabel: "Simulated / Demo",
            description: isEnglish
              ? "Current data comes from a controlled admin simulation profile (Demo) and is explicitly separated from physical ESP32 sensors."
              : "Data yang tampil saat ini berasal dari profil uji simulasi admin (Demo) dan dipisahkan secara eksplisit dari sensor fisik ESP32.",
            footerLabel: "Simulated / Demo",
            statusLabel: isEnglish ? "Controlled Simulation / Demo" : "Simulasi / Demo Terkontrol",
          }
        : {
            badgeClass: "vt-badge-sample",
            badgeLabel: qc.waitingBadge,
            description: isEnglish
              ? "Select an account order, enter a serial/order ID, or toggle Simulated Preview to inspect telemetry."
              : "Pilih pesanan akun, masukkan nomor seri/pesanan, atau aktifkan Pratinjau Simulasi untuk melihat format telemetri.",
            footerLabel: qc.waitingBadge,
            statusLabel: qc.waitingBadge,
          };

  return (
    <main className="qc-dashboard min-h-[calc(100vh-4rem)] w-full max-w-full min-w-0 overflow-x-clip bg-canvas px-4 pb-24 pt-8 text-primary transition-colors sm:px-6 sm:pb-24 sm:pt-10 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="mt-1 grid h-12 w-12 shrink-0 place-items-center rounded-[2px] border-2 border-[var(--border-pixel)] bg-accent-primary text-white shadow-[3px_3px_0px_var(--border-pixel)]">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-primary">
                {qc.eyebrow}
              </p>
              <h1 className="mt-2 font-sans text-3xl font-extrabold tracking-tight text-primary [text-wrap:balance] sm:text-4xl">
                {qc.title}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-secondary">
                {qc.desc}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PixelGearAccent
              count={3}
              size="md"
              active={telemetrySource === "esp32" || telemetrySource === "admin_simulation"}
              variant="badge"
              label={
                telemetrySource === "esp32"
                  ? "SYNC DRIVE"
                  : telemetrySource === "admin_simulation"
                    ? "DEMO DRIVE"
                    : "IDLE DRIVE"
              }
            />
            <span data-badge-essential="true" className={sourceMeta.badgeClass}>
              <PixelGearIcon
                spinning={telemetrySource === "esp32" || telemetrySource === "admin_simulation"}
                size={12}
              />
              <span>{sourceMeta.badgeLabel}</span>
            </span>
          </div>
        </header>

        <PixelGearDivider
          active
          label={isEnglish ? "HYBRID IOT QC DRIVE" : "PENGGERAK HYBRID IOT QC"}
          badgeLabel={sourceMeta.badgeLabel}
          badgeVariant={
            telemetrySource === "esp32"
              ? "live"
              : telemetrySource === "admin_simulation"
                ? "simulated"
                : "sample"
          }
          className="mb-6"
        />

        <section className="mb-4 grid gap-3 sm:grid-cols-3" aria-label={isEnglish ? "Workspace status" : "Status ruang kerja"}>
          {localizedStats.map(({ label, value, icon: Icon }) => (
            <SpotlightCard key={label} className="flex items-center justify-between p-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-secondary">{label}</p>
                <p className="mt-2 text-sm font-semibold tracking-wide text-primary">{value}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-[2px] border border-default bg-accent-subtle text-accent-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </SpotlightCard>
          ))}
        </section>

        <LiveCableConnector
          active={telemetrySource === "esp32"}
          pulseOnHover
          label={
            telemetrySource === "esp32"
              ? "LIVE ESP32 · ELECTRIC BUS ACTIVE"
              : isEnglish
                ? "HOVER CABLE OR CONNECT ESP32 FOR SURGE"
                : "ARAHKAN KURSOR ATAU HUBUNGKAN ESP32"
          }
          className="mb-6 px-1"
        />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0">
            <section id="qc-panel-tracking" aria-label={isEnglish ? "Order tracking" : "Pelacakan pesanan"} className="[&_h2]:font-sans">
              <IoTQCConsumer
                initialSerial={initialSerial}
                onTelemetrySourceChange={setTelemetrySource}
              />
            </section>
          </div>

          <aside className="min-w-0 space-y-4">
            <div className="vt-card rounded-xl border border-default bg-surface p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="vt-pixel-tag text-secondary">
                  {isEnglish ? "Telemetry Clock" : "Waktu Telemetri"}
                </p>
                <span className="vt-pixel-led vt-pixel-led-pulse bg-accent-primary" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold tabular-nums tracking-tight text-primary">
                {clock}
              </p>
              <p className="mt-1 text-[11px] text-secondary">
                {isEnglish ? "Synced to your local device time" : "Sinkron waktu perangkat Anda"}
              </p>
            </div>
            <SpotlightCard className="p-5">
              <div className="flex items-center gap-2 text-accent-cta">
                <Radio className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                <h2 className="tracking-tight text-xs font-bold">
                  {isEnglish ? "Active Data Source" : "Sumber Data Aktif"}
                </h2>
              </div>
              <div className="mt-2">
                <span data-badge-essential="true" className={sourceMeta.badgeClass}>
                  <PixelGearIcon
                    spinning={telemetrySource === "esp32" || telemetrySource === "admin_simulation"}
                    size={12}
                  />
                  <span>{sourceMeta.badgeLabel}</span>
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-secondary">
                {sourceMeta.description}
              </p>
            </SpotlightCard>
            <PixelCoreVideo
              lightVideoSrc="/images/pixel/vicitech-core-light.mp4"
              darkVideoSrc="/images/pixel/vicitech-core-dark.mp4"
              lightPosterSrc="/images/pixel/vicitech-core-light.png"
              darkPosterSrc="/images/pixel/vicitech-core-dark.png"
              width={640}
              height={360}
              alt={
                isEnglish
                  ? "ViciTech Core Mechanism gears transmitting power surge to ESP32 sensor"
                  : "Mekanisme gir ViciTech Core mengalirkan pulsa listrik ke modul sensor ESP32"
              }
              caption="CORE MECHANISM · ESP32"
              badgeLabel={sourceMeta.badgeLabel}
              badgeVariant={
                telemetrySource === "esp32"
                  ? "live"
                  : telemetrySource === "admin_simulation"
                    ? "simulated"
                    : "sample"
              }
            />
            <PixelArtArtwork
              src="/images/pixel/status-qc-passed.png"
              width={480}
              height={360}
              alt={
                isEnglish
                  ? "ViciTech Hybrid IoT QC bench monitor displaying QC Passed verification seal"
                  : "Monitor bench Hybrid IoT QC ViciTech menampilkan segel verifikasi Lulus QC"
              }
              caption="15-POINT BENCH QC"
              badgeLabel="QC Passed"
              badgeVariant="live"
            />
            <div className="vt-card rounded-xl border border-default bg-surface px-4 py-3 text-xs leading-6 text-secondary">
              <p><span className="font-medium text-primary">Status</span> · {sourceMeta.statusLabel}</p>
              <p><span className="font-medium text-primary">{isEnglish ? "Source" : "Sumber"}</span> · {sourceMeta.footerLabel}</p>
              <p><span className="font-medium text-primary">{isEnglish ? "Clock" : "Jam"}</span> · {isEnglish ? "Local" : "Lokal"}</p>
            </div>
          </aside>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-default pt-4 text-xs text-secondary">
          <span>{isEnglish ? "ViciTech · IoT QC Diagnostic Panel" : "ViciTech · Panel Diagnostik IoT QC"}</span>
          <span>{isEnglish ? `Telemetry mode: ${sourceMeta.footerLabel}` : `Mode telemetri: ${sourceMeta.footerLabel}`}</span>
        </footer>
      </div>
    </main>
  );
}
