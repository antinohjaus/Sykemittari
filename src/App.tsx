import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bluetooth,
  BluetoothConnected,
  Check,
  Minus,
  Plus,
  Settings,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SettingsModal } from './components/SettingsModal';
import { useBluetoothHR } from './hooks/useBluetoothHR';
import { useWakeLock } from './hooks/useWakeLock';
import {
  evaluateTargetZone,
  getActiveZone,
  getZoneProgressPercent,
  getZoneRange,
  HeartRateSettings,
  loadSettings,
  loadTargetZone,
  saveSettings,
  saveTargetZone,
  TargetZone,
  ZONE_META,
  ZoneId,
} from './types/heartRate';
import { audioAlert } from './utils/audioAlert';

const ZONE_IDS: ZoneId[] = [1, 2, 3, 4, 5];

export default function App() {
  const [settings, setSettings] = useState<HeartRateSettings>(() => loadSettings());
  const [targetZone, setTargetZone] = useState<TargetZone>(() => loadTargetZone());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Optional indoor test mode (off by default; real Web Bluetooth is primary)
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulatedBpm, setSimulatedBpm] = useState(134);

  const bluetooth = useBluetoothHR();
  const wakeLock = useWakeLock(true);

  const effectiveBpm: number | null = isSimulating ? simulatedBpm : bluetooth.bpm;
  const hasReading = effectiveBpm !== null;

  const activeZone: ZoneId | null = useMemo(() => {
    if (effectiveBpm === null) return null;
    return getActiveZone(effectiveBpm, settings.bounds);
  }, [effectiveBpm, settings.bounds]);

  const activeMeta = activeZone ? ZONE_META[activeZone] : null;
  const activeRange = activeZone ? getZoneRange(activeZone, settings.bounds) : null;
  const progressPct =
    effectiveBpm !== null && activeZone !== null
      ? getZoneProgressPercent(effectiveBpm, activeZone, settings.bounds)
      : 0;

  const targetStatus = useMemo(
    () => evaluateTargetZone(effectiveBpm, targetZone, settings.bounds),
    [effectiveBpm, targetZone, settings.bounds]
  );

  // Audio alert loop when outside target zone
  const lastAlertTimeRef = useRef<number>(0);
  const prevAlertStateRef = useRef<'none' | 'in_zone' | 'too_low' | 'too_high'>('none');

  useEffect(() => {
    const state = targetStatus.state;
    if (!settings.soundEnabled || (state !== 'too_low' && state !== 'too_high')) {
      prevAlertStateRef.current = state;
      return;
    }

    const triggerAlert = () => {
      const now = Date.now();
      const minSpacingMs = 1500;
      if (now - lastAlertTimeRef.current < minSpacingMs) return;
      lastAlertTimeRef.current = now;
      if (state === 'too_low') {
        audioAlert.playTooLow();
      } else {
        audioAlert.playTooHigh();
      }
    };

    // Immediate cue on state entry
    if (prevAlertStateRef.current !== state) {
      triggerAlert();
    }
    prevAlertStateRef.current = state;

    const intervalMs = Math.max(2, settings.alertIntervalSec) * 1000;
    const id = window.setInterval(triggerAlert, intervalMs);
    return () => window.clearInterval(id);
  }, [targetStatus.state, settings.soundEnabled, settings.alertIntervalSec]);

  const handleSaveSettings = (next: HeartRateSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleToggleSound = () => {
    audioAlert.unlock();
    const nextSound = !settings.soundEnabled;
    const next = { ...settings, soundEnabled: nextSound };
    setSettings(next);
    saveSettings(next);
    if (nextSound) {
      audioAlert.playConfirm();
    }
  };

  const stepTargetZone = (delta: -1 | 1) => {
    audioAlert.unlock();
    setTargetZone((prev) => {
      const current = prev === null ? 0 : prev;
      const nextNum = Math.max(0, Math.min(5, current + delta));
      const nextTarget: TargetZone = nextNum === 0 ? null : (nextNum as ZoneId);
      saveTargetZone(nextTarget);
      return nextTarget;
    });
  };

  const handleBluetoothAction = async () => {
    audioAlert.unlock();
    void wakeLock.requestWakeLock();
    if (isSimulating) {
      setIsSimulating(false);
    }
    if (bluetooth.status === 'connected') {
      bluetooth.disconnect();
    } else if (bluetooth.status === 'disconnected') {
      await bluetooth.connect();
    }
  };

  const frameColor = activeMeta ? activeMeta.color : '#27272A';

  const connectionLabel = isSimulating
    ? 'TESTITILA'
    : bluetooth.status === 'connected'
      ? bluetooth.deviceName || 'SYKEANTURI'
      : bluetooth.status === 'connecting'
        ? 'YHDISTETÄÄN...'
        : 'EI YHTEYTTÄ';

  const targetRangeLabel =
    targetZone !== null
      ? getZoneRange(targetZone, settings.bounds)
      : null;

  return (
    <div
      className="min-h-[100dvh] w-full bg-black text-white flex flex-col justify-between transition-colors duration-150"
      style={{
        borderWidth: '6px',
        borderStyle: 'solid',
        borderColor: frameColor,
      }}
    >
      {/* Top Accent Bar + Compact Header */}
      <header className="w-full shrink-0">
        {/* High-contrast solid zone header bar */}
        <div
          className="w-full h-2.5 transition-colors duration-150"
          style={{ backgroundColor: frameColor }}
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-800/90">
          {/* Status metadata (unboxed text) */}
          <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm font-bold tracking-wide">
            <span
              className="truncate"
              style={{ color: activeMeta ? activeMeta.color : '#A1A1AA' }}
            >
              {connectionLabel}
            </span>
            {wakeLock.isSupported && (
              <>
                <span className="text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span
                  className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-zinc-400"
                  title="Näyttö pidetään päällä ajon aikana"
                >
                  <Sun className="w-3.5 h-3.5 text-zinc-300" />
                  <span>{wakeLock.isActive ? 'Näyttö päällä' : 'Näyttö'}</span>
                </span>
              </>
            )}
          </div>

          {/* Utility Buttons (Audio + Settings) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              className={`min-h-[48px] min-w-[48px] px-3 flex items-center justify-center gap-1.5 rounded-xl border-2 font-bold text-sm transition active:scale-95 ${
                settings.soundEnabled
                  ? 'bg-zinc-900 border-zinc-600 text-white hover:bg-zinc-800'
                  : 'bg-black border-zinc-800 text-zinc-500 hover:text-zinc-300'
              }`}
              aria-label={settings.soundEnabled ? 'Mykistä äänimerkit' : 'Ota äänimerkit käyttöön'}
              aria-pressed={settings.soundEnabled}
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
              <span className="hidden sm:inline whitespace-nowrap">
                {settings.soundEnabled ? 'Ääni' : 'Mykkä'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioAlert.unlock();
                setIsSettingsOpen(true);
              }}
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-zinc-900 border-2 border-zinc-600 text-white hover:bg-zinc-800 active:scale-95 transition"
              aria-label="Avaa sykealueiden asetukset"
            >
              <Settings className="w-6 h-6" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Cycling Telemetry Stage */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-3 flex flex-col items-center justify-center gap-4 sm:gap-6">
        {/* Error / Sensor Contact Notice */}
        {bluetooth.error && (
          <div
            role="alert"
            className="w-full max-w-xl p-3.5 rounded-xl bg-red-950/80 border-2 border-red-500 text-red-100 text-sm font-bold flex items-center justify-between gap-3"
          >
            <span>{bluetooth.error}</span>
            <button
              type="button"
              onClick={bluetooth.clearError}
              className="min-h-[36px] px-3 rounded-lg bg-red-900 text-white text-xs font-bold shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {bluetooth.status === 'connected' && bluetooth.contactDetected === false && (
          <div className="w-full max-w-xl px-4 py-2 rounded-xl bg-amber-950/80 border-2 border-amber-400 text-amber-200 text-center text-sm font-bold">
            Anturin ihokontakti heikko — tarkista sykevyö
          </div>
        )}

        {/* Active Zone Title Above BPM */}
        <div className="w-full text-center space-y-1">
          {activeMeta ? (
            <div
              className="inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-3 px-5 py-2 rounded-2xl"
              style={{
                backgroundColor: activeMeta.color,
                color: activeMeta.textOnAccent,
              }}
            >
              <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none">
                {activeMeta.shortLabel}
              </span>
              <span className="hidden sm:inline font-extrabold text-2xl leading-none" aria-hidden="true">
                –
              </span>
              <span className="text-base sm:text-2xl font-extrabold tracking-wide leading-tight">
                {activeMeta.name}
              </span>
            </div>
          ) : (
            <div className="inline-flex flex-col items-center gap-1">
              <span className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-zinc-300">
                {bluetooth.status === 'connected'
                  ? 'ODOTETAAN SYKELUKEMAA...'
                  : 'VALMIS AJOON'}
              </span>
              <span className="text-sm font-medium text-zinc-500">
                {bluetooth.isSupported
                  ? 'Yhdistä Bluetooth-sykeanturi alla olevasta painikkeesta'
                  : 'Selaimesi ei tue Web Bluetoothia — avaa Chromella (Android/Desktop) tai Bluefyllä (iOS)'}
              </span>
            </div>
          )}
        </div>

        {/* Target Zone Directional Alert (When Out of Range or In Zone) */}
        {targetZone !== null && hasReading && targetStatus.state !== 'none' && (
          <div className="w-full max-w-xl">
            {targetStatus.state === 'too_low' && (
              <div
                role="status"
                className="w-full px-5 py-3 rounded-2xl bg-[#00B4FF] text-black flex items-center justify-center gap-3 shadow-lg"
              >
                <ArrowUp className="w-10 h-10 sm:w-12 sm:h-12 stroke-[3.5] shrink-0" />
                <div className="text-left">
                  <div className="font-display text-2xl sm:text-3xl font-extrabold leading-none tracking-tight">
                    NOSTA SYKETTÄ (+{targetStatus.diff} BPM)
                  </div>
                  <div className="text-xs sm:text-sm font-bold opacity-90">
                    Tavoite: Alue {targetZone} ({targetStatus.range.min}–{targetStatus.range.max} BPM)
                  </div>
                </div>
              </div>
            )}

            {targetStatus.state === 'too_high' && (
              <div
                role="status"
                className="w-full px-5 py-3 rounded-2xl bg-[#FF453A] text-black flex items-center justify-center gap-3 shadow-lg"
              >
                <ArrowDown className="w-10 h-10 sm:w-12 sm:h-12 stroke-[3.5] shrink-0" />
                <div className="text-left">
                  <div className="font-display text-2xl sm:text-3xl font-extrabold leading-none tracking-tight">
                    LASKE SYKETTÄ (−{targetStatus.diff} BPM)
                  </div>
                  <div className="text-xs sm:text-sm font-bold opacity-90">
                    Tavoite: Alue {targetZone} ({targetStatus.range.min}–{targetStatus.range.max} BPM)
                  </div>
                </div>
              </div>
            )}

            {targetStatus.state === 'in_zone' && (
              <div className="w-full px-4 py-2 rounded-xl border-2 border-zinc-700 bg-zinc-950 text-zinc-100 flex items-center justify-center gap-2 text-sm sm:text-base font-bold">
                <Check className="w-5 h-5 text-[#00E676] stroke-[3]" />
                <span>
                  Tavoitealueella: Alue {targetZone} ({targetStatus.range.min}–
                  {targetStatus.range.max} BPM)
                </span>
              </div>
            )}
          </div>
        )}

        {/* Giant Daylight-Readable BPM Number */}
        <div className="flex flex-col items-center justify-center select-none my-1">
          <div className="flex items-baseline justify-center gap-2 sm:gap-4">
            <span
              className="font-display font-extrabold tabular-nums leading-[0.82] tracking-tight transition-colors duration-150"
              style={{
                fontSize: 'clamp(7.5rem, 32vw, 15.5rem)',
                color: activeMeta ? activeMeta.color : '#52525B',
              }}
            >
              {effectiveBpm !== null ? effectiveBpm : '--'}
            </span>
            <span className="font-display text-3xl sm:text-5xl font-bold text-zinc-400 tracking-wider">
              BPM
            </span>
          </div>
        </div>

        {/* Horizontal Zone Progress Gauge + 5-Zone Context Strip */}
        <section className="w-full max-w-xl space-y-3" aria-label="Sykealueen etenemispalkki">
          {/* Active Zone Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm sm:text-base font-bold tabular-nums text-zinc-300">
              <span>{activeRange ? `${activeRange.min} BPM` : '—'}</span>
              <span className="text-xs sm:text-sm font-bold text-zinc-400">
                {activeZone ? `Sijainti alueella ${activeZone}` : 'Ei aktiivista aluetta'}
              </span>
              <span>{activeRange ? `${activeRange.max} BPM` : '—'}</span>
            </div>

            <div className="relative w-full h-7 sm:h-8 bg-zinc-950 border-2 border-zinc-700 rounded-xl overflow-hidden">
              {/* Filled Progress */}
              <div
                className="h-full transition-all duration-200 ease-out"
                style={{
                  width: `${hasReading ? progressPct : 0}%`,
                  backgroundColor: activeMeta ? activeMeta.color : '#3F3F46',
                }}
              />
              {/* Crisp White Position Needle */}
              {hasReading && (
                <div
                  className="absolute top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] transition-all duration-200 ease-out"
                  style={{ left: `calc(${progressPct}% - 3px)` }}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          {/* 5-Zone Segmented Context Strip */}
          <div className="grid grid-cols-5 gap-1.5">
            {ZONE_IDS.map((zId) => {
              const meta = ZONE_META[zId];
              const isCurrent = activeZone === zId;
              const isTarget = targetZone === zId;
              const zRange = getZoneRange(zId, settings.bounds);

              return (
                <div
                  key={zId}
                  className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border-2 transition-all duration-150 ${
                    isCurrent ? 'scale-[1.03]' : 'opacity-45'
                  }`}
                  style={{
                    backgroundColor: isCurrent ? meta.color : '#09090B',
                    borderColor: isTarget ? '#FFFFFF' : meta.color,
                    color: isCurrent ? '#000000' : '#FFFFFF',
                  }}
                >
                  <span className="font-display text-sm sm:text-base font-extrabold leading-none">
                    Z{zId}
                    {isTarget ? ' ★' : ''}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums leading-tight mt-0.5">
                    {zId === 1 ? `≤${zRange.max}` : `${zRange.min}–${zRange.max}`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Indoor Simulator Controls (only shown when toggled on in Settings) */}
        {isSimulating && (
          <div className="w-full max-w-xl p-3.5 rounded-2xl bg-zinc-950 border-2 border-[#00E676] space-y-2">
            <div className="flex items-center justify-between text-sm font-bold">
              <span className="text-[#00E676]">Testitila: Simuloi sykettä</span>
              <div className="flex items-center gap-3">
                <span className="tabular-nums text-white">{simulatedBpm} BPM</span>
                <button
                  type="button"
                  onClick={() => setIsSimulating(false)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 text-xs text-zinc-200 hover:bg-zinc-700"
                >
                  Sulje
                </button>
              </div>
            </div>
            <input
              type="range"
              min={70}
              max={settings.bounds.z5Max + 5}
              value={simulatedBpm}
              onChange={(e) => setSimulatedBpm(Number(e.target.value))}
              className="w-full h-8 accent-[#00E676] cursor-pointer"
              aria-label="Simuloitu syke BPM"
            />
          </div>
        )}
      </main>

      {/* Bottom Handlebar Control Deck (Glove & Thumb Optimized) */}
      <footer className="w-full max-w-5xl mx-auto px-4 pb-4 pt-2 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Target Zone Lock (- / Label / +) */}
          <div
            className="flex items-center justify-between gap-2 p-1.5 rounded-2xl bg-zinc-950 border-2 border-zinc-700"
            role="group"
            aria-label="Tavoitealueen valinta"
          >
            <button
              type="button"
              onClick={() => stepTargetZone(-1)}
              disabled={targetZone === null}
              className="min-h-[60px] min-w-[68px] flex items-center justify-center rounded-xl bg-zinc-900 border border-zinc-700 text-white hover:bg-zinc-800 disabled:opacity-30 active:scale-95 transition"
              aria-label="Pienennä tavoitealuetta"
            >
              <Minus className="w-8 h-8 stroke-[3]" />
            </button>

            <div className="flex-1 text-center px-2 min-w-0">
              <div className="text-xs font-bold text-zinc-400">Tavoitealue</div>
              <div
                className="text-lg sm:text-xl font-extrabold truncate"
                style={{
                  color: targetZone ? ZONE_META[targetZone].color : '#FFFFFF',
                }}
              >
                {targetZone ? `Alue ${targetZone}` : 'Ei tavoitetta'}
              </div>
              {targetRangeLabel && (
                <div className="text-xs font-bold tabular-nums text-zinc-300">
                  {targetZone === 1
                    ? `≤ ${targetRangeLabel.max} BPM`
                    : `${targetRangeLabel.min}–${targetRangeLabel.max} BPM`}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => stepTargetZone(1)}
              disabled={targetZone === 5}
              className="min-h-[60px] min-w-[68px] flex items-center justify-center rounded-xl bg-zinc-900 border border-zinc-700 text-white hover:bg-zinc-800 disabled:opacity-30 active:scale-95 transition"
              aria-label="Suurenna tavoitealuetta"
            >
              <Plus className="w-8 h-8 stroke-[3]" />
            </button>
          </div>

          {/* Large Bluetooth Connect / Disconnect Button */}
          <button
            type="button"
            onClick={() => void handleBluetoothAction()}
            disabled={bluetooth.status === 'connecting'}
            className={`min-h-[76px] w-full px-6 rounded-2xl font-extrabold text-lg sm:text-xl flex items-center justify-center gap-3 border-2 transition active:scale-[0.98] ${
              bluetooth.status === 'connected'
                ? 'bg-zinc-950 border-zinc-600 text-white hover:bg-zinc-900'
                : bluetooth.status === 'connecting'
                  ? 'bg-zinc-800 border-zinc-600 text-zinc-300 cursor-wait'
                  : 'bg-white border-white text-black hover:bg-zinc-200'
            }`}
          >
            {bluetooth.status === 'connected' ? (
              <>
                <BluetoothConnected className="w-7 h-7 shrink-0 text-[#00B4FF]" />
                <span className="truncate">
                  Katkaise yhteys ({bluetooth.deviceName || 'Anturi'})
                </span>
              </>
            ) : bluetooth.status === 'connecting' ? (
              <>
                <Bluetooth className="w-7 h-7 shrink-0 animate-pulse" />
                <span>Yhdistetään sykeanturiin...</span>
              </>
            ) : (
              <>
                <Bluetooth className="w-7 h-7 shrink-0" />
                <span>Yhdistä sykeanturi (Bluetooth)</span>
              </>
            )}
          </button>
        </div>
      </footer>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        isSimulating={isSimulating}
        onToggleSimulation={setIsSimulating}
        onSave={handleSaveSettings}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}
