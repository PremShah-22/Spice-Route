import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  List,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { StructuredIngredient } from '../types/culinary';
import {
  buildYouTubeSearchUrl,
  formatTimerSeconds,
  parseStepTimers,
  scaleQuantity,
} from '../utils/culinaryMath';

interface CookModeModalProps {
  title: string;
  origin: string;
  steps: string[];
  ingredients: StructuredIngredient[];
  baseServings: number;
  servings: number;
  onClose: () => void;
}

export default function CookModeModal({
  title,
  origin,
  steps,
  ingredients,
  baseServings,
  servings,
  onClose,
}: CookModeModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [timerRemaining, setTimerRemaining] = useState<number | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerLabel, setTimerLabel] = useState<string>('');
  const [timerDone, setTimerDone] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const safeIndex = Math.min(Math.max(0, stepIndex), Math.max(0, steps.length - 1));
  const activeStep = steps[safeIndex] ?? '';
  const detectedTimers = useMemo(() => parseStepTimers(activeStep), [activeStep]);
  const progressPct = steps.length > 0 ? Math.round(((safeIndex + 1) / steps.length) * 100) : 0;
  const youtubeUrl = useMemo(() => buildYouTubeSearchUrl(title, origin), [title, origin]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  // Optional Screen Wake Lock when supported (hands-free kitchen comfort)
  useEffect(() => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    nav.wakeLock
      ?.request('screen')
      .then((lock) => {
        wakeLockRef.current = lock;
      })
      .catch(() => {
        // Wake lock unsupported or denied — safe to ignore
      });

    return () => {
      stopSpeech();
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, []);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning || timerRemaining === null) return;
    if (timerRemaining <= 0) {
      setTimerRunning(false);
      setTimerDone(true);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const alertUtter = new SpeechSynthesisUtterance(
          `${timerLabel || 'Kitchen'} timer finished for ${title}.`
        );
        window.speechSynthesis.speak(alertUtter);
      }
      return;
    }
    const id = window.setInterval(() => {
      setTimerRemaining((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerRemaining, timerLabel, title]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopSpeech();
        onClose();
      } else if (e.key === 'ArrowRight') {
        stopSpeech();
        setStepIndex((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        stopSpeech();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, steps.length]);

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(`Step ${safeIndex + 1}. ${activeStep}`);
    utter.rate = 0.96;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const startTimer = (seconds: number, label: string) => {
    setTimerDone(false);
    setTimerLabel(label);
    setTimerRemaining(seconds);
    setTimerRunning(true);
  };

  const goStep = (next: number) => {
    stopSpeech();
    setStepIndex(Math.min(Math.max(0, next), Math.max(0, steps.length - 1)));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cook Mode for ${title}`}
      className="fixed inset-0 z-[60] flex flex-col bg-[#110F0E] text-[#F4EFE6]"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-[#2A241F]">
        <div className="min-w-0">
          <p className="font-mono text-[11px] tracking-[0.14em] text-[#E8834F]">
            COOK MODE · STEP {safeIndex + 1} OF {steps.length}
          </p>
          <h2 className="font-display text-lg sm:text-2xl truncate">{title}</h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#241F1B] hover:bg-[#312A24] border border-[#3A312B] text-xs font-medium transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#E8834F]" />
            YouTube
          </a>
          <button
            type="button"
            onClick={() => setShowIngredients((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showIngredients
                ? 'bg-[#C85A26] border-[#C85A26] text-white'
                : 'bg-[#241F1B] border-[#3A312B] hover:bg-[#312A24]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ingredients</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            aria-label="Exit cook mode"
            className="p-2 rounded-lg bg-[#241F1B] border border-[#3A312B] hover:bg-[#312A24] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Progress Bar */}
      <div className="h-1 w-full bg-[#241F1B]">
        <div
          className="h-full bg-[#C85A26] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto flex flex-col lg:flex-row">
        <div className="flex-1 flex flex-col justify-center max-w-4xl mx-auto w-full px-6 sm:px-10 py-10 space-y-8">
          <div className="space-y-4">
            <span className="inline-block font-mono text-xs text-[#E8834F] tabular-nums">
              Step {String(safeIndex + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
            </span>
            <p className="font-display text-2xl sm:text-4xl leading-snug text-[#F4EFE6]">
              {activeStep}
            </p>
          </div>

          {/* Voice + Smart Step Timers */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleToggleSpeech}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isSpeaking
                  ? 'bg-[#C85A26] text-white'
                  : 'bg-[#241F1B] border border-[#3A312B] hover:border-[#C85A26]'
              }`}
            >
              {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              {isSpeaking ? 'Stop Reading' : 'Read Aloud'}
            </button>

            {detectedTimers.map((t) => (
              <button
                key={t.seconds}
                type="button"
                onClick={() => startTimer(t.seconds, t.label)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2C241E] border border-[#C85A26]/60 text-[#F4EFE6] text-xs font-medium hover:bg-[#C85A26] transition-colors cursor-pointer"
              >
                <Timer className="w-3.5 h-3.5 text-[#E8834F]" />
                Start {t.label} timer
              </button>
            ))}

            <div className="flex items-center gap-1.5">
              {[
                { label: '+1m', secs: 60 },
                { label: '+5m', secs: 300 },
                { label: '+10m', secs: 600 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    startTimer(
                      timerRemaining !== null && !timerDone
                        ? timerRemaining + preset.secs
                        : preset.secs,
                      preset.label
                    )
                  }
                  className="px-3 py-2.5 rounded-lg border border-dashed border-[#493E35] text-xs font-mono text-[#CFC5B8] hover:border-[#E8834F] hover:text-white transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Countdown Display */}
          {timerRemaining !== null && (
            <div
              className={`flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl border ${
                timerDone
                  ? 'bg-[#C85A26]/20 border-[#E8834F]'
                  : 'bg-[#1B1714] border-[#342C26]'
              }`}
            >
              <div className="flex items-center gap-4">
                <Timer className={`w-6 h-6 ${timerDone ? 'text-[#E8834F]' : 'text-[#A99C8E]'}`} />
                <div>
                  <p className="text-[11px] font-mono text-[#A99C8E]">
                    {timerDone ? 'TIMER COMPLETE' : `COUNTDOWN · ${timerLabel}`}
                  </p>
                  <p className="font-mono text-3xl sm:text-4xl font-medium tabular-nums">
                    {formatTimerSeconds(timerRemaining)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!timerDone && (
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C85A26] text-white text-xs font-medium cursor-pointer"
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timerRunning ? 'Pause' : 'Resume'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerRemaining(null);
                    setTimerDone(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#241F1B] border border-[#3A312B] text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Ingredients Sheet */}
        {showIngredients && (
          <aside className="lg:w-80 border-t lg:border-t-0 lg:border-l border-[#2A241F] bg-[#161311] p-6 overflow-y-auto space-y-4">
            <div>
              <h3 className="font-display text-xl">Ingredients</h3>
              <p className="text-xs text-[#A99C8E] font-mono tabular-nums">
                Scaled for {servings} {servings === 1 ? 'portion' : 'portions'}
              </p>
            </div>
            <ul className="divide-y divide-[#26211D] text-sm">
              {ingredients.map((ing, idx) => (
                <li key={`${ing.name}-${idx}`} className="py-2.5 flex justify-between gap-3">
                  <span className="text-[#E1D9CE]">{ing.name}</span>
                  <span className="font-mono text-xs tabular-nums text-[#E8834F] shrink-0">
                    {scaleQuantity(ing.amount, baseServings, servings)} {ing.unit}
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      {/* Bottom Step Controls */}
      <footer className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-t border-[#2A241F] bg-[#161311]">
        <button
          type="button"
          onClick={() => goStep(safeIndex - 1)}
          disabled={safeIndex === 0}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#241F1B] border border-[#3A312B] text-sm font-medium disabled:opacity-35 hover:border-[#C85A26] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>

        <span className="hidden sm:inline font-mono text-xs text-[#9C8F82]">
          Use ← / → arrow keys to move hands-free
        </span>

        {safeIndex < steps.length - 1 ? (
          <button
            type="button"
            onClick={() => goStep(safeIndex + 1)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C85A26] hover:bg-[#B24D1D] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Next Step
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#5E7A52] hover:bg-[#4F6844] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Finish Cooking
          </button>
        )}
      </footer>
    </div>
  );
}
