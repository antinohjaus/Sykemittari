import { useEffect, useState } from 'react';
import { RotateCcw, Volume2, X } from 'lucide-react';
import {
  calculateBoundsFromMaxHr,
  DEFAULT_SETTINGS,
  getZoneRange,
  HeartRateSettings,
  ZONE_META,
  ZoneBounds,
  ZoneId,
} from '../types/heartRate';
import { audioAlert } from '../utils/audioAlert';

interface SettingsModalProps {
  isOpen: boolean;
  settings: HeartRateSettings;
  isSimulating: boolean;
  onToggleSimulation: (enabled: boolean) => void;
  onSave: (next: HeartRateSettings) => void;
  onClose: () => void;
}

const ZONE_IDS: ZoneId[] = [1, 2, 3, 4, 5];

export function SettingsModal({
  isOpen,
  settings,
  isSimulating,
  onToggleSimulation,
  onSave,
  onClose,
}: SettingsModalProps) {
  const [maxHr, setMaxHr] = useState(settings.maxHr);
  const [bounds, setBounds] = useState<ZoneBounds>(settings.bounds);
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [alertIntervalSec, setAlertIntervalSec] = useState(settings.alertIntervalSec);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMaxHr(settings.maxHr);
      setBounds(settings.bounds);
      setSoundEnabled(settings.soundEnabled);
      setAlertIntervalSec(settings.alertIntervalSec);
      setValidationError(null);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const validateBounds = (b: ZoneBounds): string | null => {
    if (
      !Number.isFinite(b.z1Max) ||
      !Number.isFinite(b.z2Max) ||
      !Number.isFinite(b.z3Max) ||
      !Number.isFinite(b.z4Max) ||
      !Number.isFinite(b.z5Max)
    ) {
      return 'Syötä kelvollinen sykelukema jokaiselle alueelle.';
    }
    if (b.z1Max < 60) {
      return 'Alueen 1 ylärajan tulee olla vähintään 60 BPM.';
    }
    if (!(b.z1Max < b.z2Max && b.z2Max < b.z3Max && b.z3Max < b.z4Max && b.z4Max < b.z5Max)) {
      return 'Jokaisen alueen ylärajan tulee olla suurempi kuin edellisen alueen yläraja.';
    }
    if (b.z5Max > 240) {
      return 'Alueen 5 yläraja voi olla enintään 240 BPM.';
    }
    return null;
  };

  const handleRecalculateFromMax = () => {
    const safeMax = Math.max(120, Math.min(230, Math.round(maxHr || 190)));
    setMaxHr(safeMax);
    const computed = calculateBoundsFromMaxHr(safeMax);
    setBounds(computed);
    setValidationError(null);
  };

  const handleBoundChange = (zone: ZoneId, valueStr: string) => {
    const num = parseInt(valueStr, 10);
    const val = Number.isNaN(num) ? 0 : num;
    const key = `z${zone}Max` as keyof ZoneBounds;
    const nextBounds = { ...bounds, [key]: val };
    setBounds(nextBounds);
    if (zone === 5 && val >= 120 && val <= 230) {
      setMaxHr(val);
    }
    setValidationError(validateBounds(nextBounds));
  };

  const handleReset = () => {
    setMaxHr(DEFAULT_SETTINGS.maxHr);
    setBounds(DEFAULT_SETTINGS.bounds);
    setSoundEnabled(DEFAULT_SETTINGS.soundEnabled);
    setAlertIntervalSec(DEFAULT_SETTINGS.alertIntervalSec);
    setValidationError(null);
  };

  const handleSave = () => {
    const err = validateBounds(bounds);
    if (err) {
      setValidationError(err);
      return;
    }
    audioAlert.unlock();
    onSave({
      maxHr: bounds.z5Max,
      bounds,
      soundEnabled,
      alertIntervalSec,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col bg-[#0A0A0A] border-2 border-zinc-700 rounded-t-3xl sm:rounded-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 shrink-0">
          <h2 id="settings-title" className="text-xl font-bold tracking-tight text-white">
            Sykealueiden asetukset
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 active:scale-95 transition"
            aria-label="Sulje asetukset"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Max HR Quick Calculator */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <label htmlFor="max-hr-input" className="text-sm font-bold text-zinc-200">
                Maksimisyke (BPM)
              </label>
              <span className="text-xs text-zinc-400">Laskee 5 alueen rajat (60–100 %)</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMaxHr((prev) => Math.max(120, prev - 1))}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-zinc-900 border border-zinc-700 text-xl font-bold hover:bg-zinc-800 active:scale-95 transition"
                aria-label="Vähennä maksimisykettä"
              >
                −
              </button>
              <input
                id="max-hr-input"
                type="number"
                inputMode="numeric"
                min={120}
                max={230}
                value={maxHr || ''}
                onChange={(e) => setMaxHr(parseInt(e.target.value, 10) || 0)}
                className="w-24 min-h-[48px] text-center text-2xl font-bold tabular-nums bg-black border-2 border-zinc-700 rounded-xl text-white focus:border-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setMaxHr((prev) => Math.min(230, prev + 1))}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-zinc-900 border border-zinc-700 text-xl font-bold hover:bg-zinc-800 active:scale-95 transition"
                aria-label="Lisää maksimisykettä"
              >
                +
              </button>
              <button
                type="button"
                onClick={handleRecalculateFromMax}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-white text-black font-bold text-sm hover:bg-zinc-200 active:scale-[0.98] transition whitespace-nowrap"
              >
                Laske rajat
              </button>
            </div>
          </section>

          <hr className="border-zinc-800" />

          {/* 5 Zones Direct Edit */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-bold text-zinc-200">Sykealueiden ylärajat (BPM)</h3>
              <span className="text-xs text-zinc-400">Muokkaa suoraan tarvittaessa</span>
            </div>

            <div className="space-y-2.5">
              {ZONE_IDS.map((zId) => {
                const meta = ZONE_META[zId];
                const key = `z${zId}Max` as keyof ZoneBounds;
                const upperVal = bounds[key];
                const range = getZoneRange(zId, bounds);
                const rangeText =
                  zId === 1 ? `< ${upperVal + 1} bpm` : `${range.min}–${upperVal} bpm`;

                return (
                  <div
                    key={zId}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black border border-zinc-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-4 h-10 rounded-md shrink-0"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {meta.shortLabel} · {meta.name}
                        </div>
                        <div className="text-xs font-medium text-zinc-400 tabular-nums">
                          Alue: {rangeText}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label htmlFor={`zone-${zId}-max`} className="text-xs text-zinc-400">
                        Yläraja
                      </label>
                      <input
                        id={`zone-${zId}-max`}
                        type="number"
                        inputMode="numeric"
                        min={60}
                        max={240}
                        value={upperVal || ''}
                        onChange={(e) => handleBoundChange(zId, e.target.value)}
                        className="w-20 min-h-[44px] text-center text-lg font-bold tabular-nums bg-zinc-950 border-2 border-zinc-700 rounded-xl text-white focus:outline-none"
                        style={{ borderColor: meta.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {validationError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-950/70 border border-red-500 text-red-200 text-sm font-semibold"
              >
                {validationError}
              </div>
            )}
          </section>

          <hr className="border-zinc-800" />

          {/* Audio Alerts */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-zinc-200">Tavoitealueen äänimerkit</h3>

            <div className="flex items-center justify-between p-3 rounded-xl bg-black border border-zinc-800">
              <div>
                <div className="text-sm font-semibold text-white">Äänimerkki käytössä</div>
                <div className="text-xs text-zinc-400">
                  Soittaa merkkiäänen kun syke karkaa tavoitealueelta
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioAlert.unlock();
                  setSoundEnabled((prev) => !prev);
                }}
                className={`min-h-[44px] px-4 rounded-xl font-bold text-sm border transition whitespace-nowrap ${
                  soundEnabled
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                }`}
              >
                {soundEnabled ? 'Päällä' : 'Pois'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-black border border-zinc-800">
              <span className="text-sm font-semibold text-white">Hälytysväli</span>
              <div className="flex items-center gap-1.5">
                {[2, 4, 8, 15].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setAlertIntervalSec(sec)}
                    className={`min-h-[40px] px-3 rounded-lg text-sm font-bold tabular-nums transition ${
                      alertIntervalSec === sec
                        ? 'bg-white text-black'
                        : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  audioAlert.unlock();
                  audioAlert.playTooLow();
                }}
                className="min-h-[44px] flex items-center justify-center gap-2 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-semibold text-zinc-100 hover:bg-zinc-800 active:scale-[0.98] transition"
              >
                <Volume2 className="w-4 h-4" />
                Testaa: Liian matala
              </button>
              <button
                type="button"
                onClick={() => {
                  audioAlert.unlock();
                  audioAlert.playTooHigh();
                }}
                className="min-h-[44px] flex items-center justify-center gap-2 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-semibold text-zinc-100 hover:bg-zinc-800 active:scale-[0.98] transition"
              >
                <Volume2 className="w-4 h-4" />
                Testaa: Liian korkea
              </button>
            </div>
          </section>

          <hr className="border-zinc-800" />

          {/* Indoor Testing Simulator */}
          <section className="flex items-center justify-between p-3 rounded-xl bg-black border border-zinc-800">
            <div>
              <div className="text-sm font-semibold text-white">Testitila (simuloi sykettä)</div>
              <div className="text-xs text-zinc-400">
                Kokeile värejä ja hälytyksiä ilman Bluetooth-anturia
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                audioAlert.unlock();
                onToggleSimulation(!isSimulating);
              }}
              className={`min-h-[44px] px-4 rounded-xl font-bold text-sm border transition whitespace-nowrap ${
                isSimulating
                  ? 'bg-[#00E676] text-black border-[#00E676]'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-700'
              }`}
            >
              {isSimulating ? 'Käynnissä' : 'Käynnistä'}
            </button>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-zinc-800 bg-[#0A0A0A] flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[52px] px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold text-sm flex items-center gap-2 hover:bg-zinc-800 active:scale-[0.98] transition whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Oletukset
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={Boolean(validationError)}
            className="flex-1 min-h-[52px] px-5 rounded-xl bg-white text-black font-extrabold text-base hover:bg-zinc-200 disabled:opacity-40 active:scale-[0.98] transition whitespace-nowrap"
          >
            Tallenna asetukset
          </button>
        </div>
      </div>
    </div>
  );
}
