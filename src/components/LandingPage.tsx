import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Box, Code2, LogIn, Volume2, VolumeX } from 'lucide-react';
import { STARTER_PROJECTS } from '../arduino/starterProjects';
import {
  Hero3DCanvas,
  type IntroHudProgress,
  type LiveCircuitTelemetry,
} from './landing3d/Hero3DCanvas';
import { StudioSoundEngine } from './landing3d/soundEngine';

interface LandingPageProps {
  authBusy: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onEnterGuestMode: (starterId?: string) => void;
  onOpenCircuitLab: () => void;
}

const SCROLL_ACTS = [
  { id: 'act-arrival', code: '01', label: 'Arrival', targetRatio: 0.0 },
  { id: 'act-architecture', code: '02', label: 'Top View', targetRatio: 0.21 },
  { id: 'act-wiring', code: '03', label: 'Wiring', targetRatio: 0.51 },
  { id: 'act-breadboard', code: '04', label: 'Breadboard', targetRatio: 0.81 },
  { id: 'act-launch', code: '05', label: 'Studio', targetRatio: 1.0 },
] as const;

const WIRE_CHANNELS = [
  { pin: 'D13', color: '#E53935', role: 'Red LED · Digital Out' },
  { pin: 'D11', color: '#F59E0B', role: 'Amber LED · PWM' },
  { pin: 'D9', color: '#16A34A', role: 'Emerald LED · PWM' },
  { pin: '5V / GND', color: '#262D38', role: 'Power Rails' },
] as const;

const STAGE_READOUTS: Record<number, { title: string; spec: string }> = {
  1: { title: 'Arduino UNO R4 WiFi · RA4M1', spec: '48 MHz ARM · USB-C · 12×8 Matrix' },
  2: { title: '5-Channel Jumper Harness', spec: 'D13 · D11 · D9 · 5V · GND' },
  3: { title: '30-Column Breadboard · 220Ω', spec: '3× 5mm LEDs · Live Net Solver' },
  4: { title: 'Complete Live Test Bench', spec: 'UNO R4 → Harness → Breadboard' },
};

const BLINK_SNIPPET = [
  'pinMode(13, OUTPUT);',
  'digitalWrite(13, HIGH);',
  'delay(500);',
  'digitalWrite(13, LOW);',
] as const;

function LiveBlinkCodeStrip({
  active,
  reducedMotion,
  telemetryRef,
}: {
  active: boolean;
  reducedMotion: boolean;
  telemetryRef: React.MutableRefObject<LiveCircuitTelemetry>;
}) {
  const [ledHigh, setLedHigh] = useState(true);

  useEffect(() => {
    if (!active || reducedMotion) return;
    let rafId = 0;
    let prev = telemetryRef.current.unoLedOn;
    setLedHigh(prev);

    const poll = () => {
      const next = telemetryRef.current.unoLedOn;
      if (next !== prev) {
        prev = next;
        setLedHigh(next);
      }
      rafId = window.requestAnimationFrame(poll);
    };
    rafId = window.requestAnimationFrame(poll);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, reducedMotion, telemetryRef]);

  const activeLineIdx = ledHigh ? 1 : 3;

  return (
    <div className="mt-3.5 pt-3 border-t border-[#111622]/16">
      <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.04em] text-[#364052] tabular-nums">
        <span>Live Uno Pin 13 Output</span>
        <span className={ledHigh ? 'font-semibold text-[#B45309]' : 'text-[#4B5565]'}>
          L LED · {ledHigh ? 'HIGH 5.0V' : 'LOW 0.0V'}
        </span>
      </div>

      <div className="mt-1.5 font-mono text-[11.5px] leading-[1.45] tabular-nums">
        {BLINK_SNIPPET.map((line, idx) => {
          const isCurrent = idx === activeLineIdx;
          return (
            <div
              key={line}
              className={`flex items-center gap-2.5 transition-colors duration-150 ${
                isCurrent ? 'text-[#111622] font-semibold' : 'text-[#3B4454]/72'
              }`}
            >
              <span className="w-4 text-[10px] text-[#4A5568]/70 select-none">
                0{idx + 1}
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 transition-opacity duration-150 ${
                  isCurrent ? 'bg-[#D97706] opacity-100' : 'bg-[#111622]/25 opacity-0'
                }`}
                aria-hidden="true"
              />
              <code>{line}</code>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildScopePoints(
  timeSec: number,
  phaseOffset: number,
  baselineY: number,
  amplitude: number,
): string {
  const samples = 44;
  const width = 340;
  let pts = '';
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const x = u * width;
    // Match Hero3DCanvas 3-LED wave exactly: 0.25 + 0.75 * pow(0.5 + 0.5 * sin(t * 2.4 - offset), 1.6)
    const sampleT = timeSec - (1 - u) * 2.6;
    const wave = Math.pow(0.5 + 0.5 * Math.sin(sampleT * 2.4 - phaseOffset), 1.6);
    const y = baselineY - wave * amplitude;
    pts += `${x.toFixed(1)},${y.toFixed(1)} `;
  }
  return pts.trim();
}

function LiveScopeMicroStrip({
  active,
  reducedMotion,
  telemetryRef,
}: {
  active: boolean;
  reducedMotion: boolean;
  telemetryRef: React.MutableRefObject<LiveCircuitTelemetry>;
}) {
  const redRef = useRef<SVGPolylineElement | null>(null);
  const amberRef = useRef<SVGPolylineElement | null>(null);
  const emeraldRef = useRef<SVGPolylineElement | null>(null);

  useEffect(() => {
    const drawFrame = (tSec: number) => {
      if (redRef.current) {
        redRef.current.setAttribute('points', buildScopePoints(tSec, 0, 15, 11));
      }
      if (amberRef.current) {
        amberRef.current.setAttribute('points', buildScopePoints(tSec, 2.094, 32, 11));
      }
      if (emeraldRef.current) {
        emeraldRef.current.setAttribute('points', buildScopePoints(tSec, 4.188, 49, 11));
      }
    };

    drawFrame(telemetryRef.current.timeSec || 8.0);
    if (!active || reducedMotion) return;

    let rafId = 0;
    const loop = () => {
      drawFrame(telemetryRef.current.timeSec);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, reducedMotion, telemetryRef]);

  return (
    <div className="mt-3.5 pt-3 border-t border-[#111622]/16">
      <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.04em] text-[#364052] tabular-nums">
        <span>Synced 3-Channel Waveform</span>
        <div className="flex items-center gap-3">
          <span className="text-[#B91C1C] font-semibold">D13</span>
          <span className="text-[#B45309] font-semibold">D11</span>
          <span className="text-[#15803D] font-semibold">D9</span>
        </div>
      </div>

      <svg
        viewBox="0 0 340 54"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="mt-1.5 w-full h-[44px] block overflow-visible"
      >
        <line x1="0" y1="15" x2="340" y2="15" stroke="rgba(17,22,34,0.14)" strokeWidth="1" />
        <line x1="0" y1="32" x2="340" y2="32" stroke="rgba(17,22,34,0.14)" strokeWidth="1" />
        <line x1="0" y1="49" x2="340" y2="49" stroke="rgba(17,22,34,0.14)" strokeWidth="1" />
        <polyline
          ref={redRef}
          fill="none"
          stroke="#DC2626"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          ref={amberRef}
          fill="none"
          stroke="#D97706"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          ref={emeraldRef}
          fill="none"
          stroke="#15803D"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/**
 * Computes a clean in-place crossfade envelope synced to a 3D scroll dwell stop:
 *   - fadeInStart .. holdStart : opacity 0 -> 1, subtle vertical settle 12px -> 0
 *   - holdStart   .. holdEnd   : locked at opacity 1, translateY 0 (stationary with 3D stop)
 *   - holdEnd     .. fadeOutEnd: opacity 1 -> 0, subtle exit 0 -> -12px
 */
function computeChapterState(
  scroll: number,
  fadeInStart: number,
  holdStart: number,
  holdEnd: number,
  fadeOutEnd: number | null,
  reducedMotion: boolean,
): { opacity: number; yPx: number; interactive: boolean } {
  if (scroll < fadeInStart) {
    return { opacity: 0, yPx: reducedMotion ? 0 : 12, interactive: false };
  }
  if (scroll < holdStart) {
    const k = easeOutCubic((scroll - fadeInStart) / Math.max(0.0001, holdStart - fadeInStart));
    return { opacity: k, yPx: reducedMotion ? 0 : (1 - k) * 12, interactive: k > 0.45 };
  }
  if (fadeOutEnd === null || scroll <= holdEnd) {
    return { opacity: 1, yPx: 0, interactive: true };
  }
  if (scroll < fadeOutEnd) {
    const k = easeOutCubic((scroll - holdEnd) / Math.max(0.0001, fadeOutEnd - holdEnd));
    const op = 1 - k;
    return { opacity: op, yPx: reducedMotion ? 0 : -k * 12, interactive: op > 0.45 };
  }
  return { opacity: 0, yPx: reducedMotion ? 0 : -12, interactive: false };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function LandingPage({
  authBusy,
  onSignInWithGoogle,
  onEnterGuestMode,
  onOpenCircuitLab,
}: LandingPageProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const scrollProgressRef = useRef(0);
  const soundEngineRef = useRef<StudioSoundEngine | null>(null);
  const liveCircuitRef = useRef<LiveCircuitTelemetry>({
    red: 0.5,
    amber: 0.5,
    emerald: 0.5,
    unoLedOn: true,
    timeSec: 8,
  });

  const [soundOn, setSoundOn] = useState(false);
  const [scrollRatio, setScrollRatio] = useState(0);
  const [hudProgress, setHudProgress] = useState<IntroHudProgress>({
    titleOpacity: prefersReducedMotion ? 1 : 0,
    secondaryHudOpacity: prefersReducedMotion ? 1 : 0,
    activeAct: 0,
  });

  // Initialize procedural Web Audio studio engine once
  useEffect(() => {
    const engine = new StudioSoundEngine();
    soundEngineRef.current = engine;
    return () => {
      engine.dispose();
      soundEngineRef.current = null;
    };
  }, []);

  // Track 0.0 - 1.0 scroll progress across the 790vh choreography runway
  useEffect(() => {
    const updateScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const raw = clamp01(window.scrollY / maxScroll);
      scrollProgressRef.current = raw;
      setScrollRatio((prev) => (Math.abs(prev - raw) >= 0.001 ? raw : prev));
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll);
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      soundEngineRef.current?.setEnabled(next);
      return next;
    });
  }, []);

  const handleHudProgressChange = useCallback((next: IntroHudProgress) => {
    setHudProgress(next);
  }, []);

  const scrollToRatio = useCallback(
    (ratio: number) => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: Math.round(maxScroll * ratio),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    },
    [prefersReducedMotion],
  );

  const scrollPercent = Math.round(scrollRatio * 100);
  const heroHudFade = clamp01(1 - scrollRatio / 0.09);
  const stageReadoutFade = clamp01((scrollRatio - 0.08) / 0.06);
  const finaleHudCtaFade = clamp01((0.93 - scrollRatio) / 0.05);
  const activeActMeta = SCROLL_ACTS[hudProgress.activeAct] ?? SCROLL_ACTS[0];
  const stageReadout = STAGE_READOUTS[hudProgress.activeAct] ?? STAGE_READOUTS[1];

  // Safe-zone in-place crossfade states synced 1:1 to the 3D dwell plateaus in Hero3DCanvas
  const ch1 = computeChapterState(scrollRatio, 0.085, 0.145, 0.275, 0.335, prefersReducedMotion);
  const ch2 = computeChapterState(scrollRatio, 0.355, 0.420, 0.565, 0.625, prefersReducedMotion);
  const ch3 = computeChapterState(scrollRatio, 0.645, 0.710, 0.855, 0.900, prefersReducedMotion);
  const finale = computeChapterState(scrollRatio, 0.910, 0.965, 1.000, null, prefersReducedMotion);

  return (
    <div className="relative w-full min-h-[790vh] overflow-x-clip bg-[#B4BAC5] text-[#111622] selection:bg-[#111622]/15 selection:text-[#111622]">
      {/* Fixed Full-Viewport Continuous WebGL2 3D Stage */}
      <Hero3DCanvas
        scrollProgressRef={scrollProgressRef}
        soundEngineRef={soundEngineRef}
        liveCircuitRef={liveCircuitRef}
        prefersReducedMotion={prefersReducedMotion}
        onHudProgressChange={handleHudProgressChange}
      />

      {/* =====================================================================
          CLEAN 4-CORNER STUDIO HUD (NEVER OBSTRUCTED BY SCROLLING CONTENT)
         ===================================================================== */}
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8 lg:p-10">
        {/* TOP ROW: Wordmark (Left) & Opening Mission (Right, fades cleanly on scroll) */}
        <div className="flex items-start justify-between gap-8">
          <div
            className="pointer-events-auto transition-opacity duration-300"
            style={{ opacity: hudProgress.titleOpacity }}
          >
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                scrollToRatio(0);
              }}
              className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-sm"
            >
              <span
                className="block font-display text-2xl sm:text-3xl md:text-[34px] font-black tracking-[0.06em] text-white leading-none select-none"
                style={{
                  textShadow:
                    '0 0 18px rgba(255,255,255,0.65), 0 0 34px rgba(205,228,255,0.4)',
                }}
              >
                TINKERBLOCKS
              </span>
            </a>

            <div className="mt-2 font-mono text-[11px] leading-[1.45] tracking-[0.02em] text-[#2F3644]/85 select-none">
              TinkerBlocks Studio · Hardware Lab
            </div>
          </div>

          <div className="hidden sm:grid justify-items-end text-right">
            {/* Act 1 Opening Mission Copy (fades out on scroll) */}
            <div
              className="col-start-1 row-start-1 max-w-[300px] transition-opacity duration-500"
              style={{
                opacity: hudProgress.secondaryHudOpacity * heroHudFade,
              }}
            >
              <div className="font-mono text-[11px] tracking-[0.04em] text-[#353D4B] font-medium">
                Browser Hardware Studio
              </div>
              <p
                className="mt-2 text-[13px] leading-[1.55] text-white font-medium"
                style={{
                  textShadow: '0 1px 12px rgba(40, 48, 62, 0.28)',
                }}
              >
                Visual Arduino programming, continuous 3D breadboard simulation, and direct USB or
                Bluetooth flashing in one workspace.
              </p>
            </div>

            {/* Acts 2-5 Minimal Hardware Stage Spec Readout (balances top-left wordmark) */}
            <div
              className="col-start-1 row-start-1 transition-opacity duration-300 select-none"
              style={{
                opacity: hudProgress.secondaryHudOpacity * stageReadoutFade,
              }}
            >
              <div className="font-mono text-[12px] font-semibold tracking-[0.03em] text-[#111622]">
                {stageReadout.title}
              </div>
              <div className="mt-1 font-mono text-[11px] tracking-[0.04em] text-[#2F3746] tabular-nums">
                {stageReadout.spec}
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM ROW: Scroll Prompt + Sound Toggle (Left) | Quick Controls + Chapter Counter (Right) */}
        <div className="flex items-end justify-between gap-6">
          <div
            className="pointer-events-auto font-mono transition-opacity duration-500"
            style={{ opacity: hudProgress.secondaryHudOpacity }}
          >
            <div
              className="text-[11px] sm:text-xs leading-[1.5] text-white/95 transition-opacity duration-300"
              style={{ opacity: heroHudFade }}
            >
              Scroll down to
              <br />
              wire the board.
            </div>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundOn}
              className="mt-3 inline-flex items-center gap-2 text-[11px] sm:text-xs text-[#1E2532] hover:text-[#0B0F17] border-b border-[#141923]/25 hover:border-[#141923]/70 pb-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
            >
              {soundOn ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0 opacity-75" />
              )}
              <span className="whitespace-nowrap">Sound: {soundOn ? 'On' : 'Off'}</span>
            </button>
          </div>

          <div
            className="pointer-events-auto flex flex-col items-end gap-2 transition-opacity duration-500"
            style={{ opacity: hudProgress.secondaryHudOpacity }}
          >
            <div
              className="flex flex-wrap items-center justify-end gap-2 transition-opacity duration-300"
              style={{
                opacity: finaleHudCtaFade,
                pointerEvents: finaleHudCtaFade > 0.05 ? 'auto' : 'none',
              }}
            >
              <button
                type="button"
                onClick={onOpenCircuitLab}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141923]/8 hover:bg-[#141923]/14 border border-[#141923]/20 text-[#111622] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
              >
                <Box className="w-3.5 h-3.5" />
                <span>3D Circuit Lab</span>
              </button>

              <button
                type="button"
                onClick={() => onEnterGuestMode()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141923] hover:bg-[#1F2736] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Open Studio</span>
              </button>

              <button
                type="button"
                onClick={() => void onSignInWithGoogle()}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-[#1E2532] hover:text-[#0B0F17] disabled:opacity-60 text-xs font-medium underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.04em] text-[#2F3746] select-none tabular-nums">
              <span>{activeActMeta.code} / 05</span>
              <span aria-hidden="true">·</span>
              <span>{activeActMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#111622]">
                {String(scrollPercent).padStart(2, '0')}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          RIGHT-EDGE VERTICAL CHAPTER RAIL (CLICK TO GLIDE TO ANY 3D STOP)
         ===================================================================== */}
      <nav
        aria-label="Scroll chapters"
        className="hidden md:flex fixed right-5 lg:right-7 top-1/2 -translate-y-1/2 z-20 flex-col items-end gap-2.5 transition-opacity duration-500"
        style={{ opacity: hudProgress.secondaryHudOpacity }}
      >
        {SCROLL_ACTS.map((act, idx) => {
          const isActive = hudProgress.activeAct === idx;
          return (
            <button
              key={act.id}
              type="button"
              onClick={() => scrollToRatio(act.targetRatio)}
              aria-current={isActive ? 'step' : undefined}
              className="group flex items-center gap-2 py-1 px-1.5 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
            >
              <span
                className={`font-mono text-[10px] tracking-[0.06em] transition-opacity ${
                  isActive
                    ? 'text-[#111622] font-semibold opacity-100'
                    : 'text-[#3B4454] opacity-0 group-hover:opacity-100'
                }`}
              >
                {act.code} {act.label}
              </span>
              <span
                className={`block h-[2px] rounded-full transition-all duration-200 ${
                  isActive
                    ? 'w-6 bg-[#111622]'
                    : 'w-2.5 bg-[#3B4454]/45 group-hover:w-4 group-hover:bg-[#111622]/75'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* =====================================================================
          FIXED SAFE-ZONE EDITORIAL STAGE (ACTS 2-4 CROSSFADE CLEANLY IN PLACE)
          Strictly bounded between top-[116px]/sm:top-[128px] (clear of TINKERBLOCKS
          subtitle) and bottom-[82px] (clear of Sound / Quick Actions). Uses CSS Grid
          stacking + my-auto so content NEVER overflows above the top safe edge.
         ===================================================================== */}
      <div className="fixed inset-x-0 top-[116px] sm:top-[128px] bottom-[82px] z-10 pointer-events-none flex flex-col px-6 sm:px-10 lg:px-12 xl:px-16 overflow-hidden">
        <div className="my-auto grid w-full max-w-[440px] lg:max-w-[485px] xl:max-w-[535px] items-center">
          {/* Chapter 01 (Act 2): Top-Down Uno */}
          <article
            aria-hidden={ch1.opacity < 0.05}
            className={`col-start-1 row-start-1 ${ch1.interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
            style={{
              opacity: ch1.opacity,
              transform: `translate3d(0, ${ch1.yPx}px, 0)`,
              willChange: 'opacity, transform',
            }}
          >
            <div className="font-mono text-xs font-medium tracking-[0.04em] text-[#364052] tabular-nums">
              01. Visual Logic to Machine Code
            </div>

            <h2
              className="mt-2.5 font-display text-[28px] sm:text-[34px] lg:text-[38px] xl:text-[44px] font-bold tracking-[-0.025em] text-[#111622] leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Snap visual blocks. Inspect real Arduino C++ live.
            </h2>

            <p className="mt-3 text-[14px] sm:text-[15.5px] xl:text-[16.5px] text-[#242C3B] leading-[1.52] max-w-[44ch]">
              Every block compiles deterministically into readable Arduino C++ and flash-ready
              firmware inside your browser—ready to simulate on Arduino UNO R4 or upload straight to
              your board.
            </p>

            <dl className="mt-4 pt-3 border-t border-[#111622]/18 space-y-1.5 text-[12.5px] sm:text-[13px]">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-semibold text-[#111622]">Arduino UNO R4 WiFi &amp; Minima</dt>
                <dd className="font-mono text-[#323B4C] tabular-nums">RA4M1 · USB-C · 48 MHz</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-semibold text-[#111622]">ESP32 &amp; Wireless BLE</dt>
                <dd className="font-mono text-[#323B4C]">Web Serial &amp; Web Bluetooth</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-semibold text-[#111622]">Zero Desktop Install</dt>
                <dd className="font-mono text-[#323B4C]">Instant In-Browser Compiler</dd>
              </div>
            </dl>

            <LiveBlinkCodeStrip
              active={ch1.opacity > 0.05}
              reducedMotion={prefersReducedMotion}
              telemetryRef={liveCircuitRef}
            />
          </article>

          {/* Chapter 02 (Act 3): DuPont Wires Pin & Route Outward */}
          <article
            aria-hidden={ch2.opacity < 0.05}
            className={`col-start-1 row-start-1 ${ch2.interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
            style={{
              opacity: ch2.opacity,
              transform: `translate3d(0, ${ch2.yPx}px, 0)`,
              willChange: 'opacity, transform',
            }}
          >
            <div className="font-mono text-xs font-medium tracking-[0.04em] text-[#364052] tabular-nums">
              02. Pin-Accurate Jumper Routing
            </div>

            <h2
              className="mt-2.5 font-display text-[28px] sm:text-[34px] lg:text-[38px] xl:text-[44px] font-bold tracking-[-0.025em] text-[#111622] leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Pin every wire directly to real GPIO headers.
            </h2>

            <p className="mt-3 text-[14px] sm:text-[15.5px] xl:text-[16.5px] text-[#242C3B] leading-[1.52] max-w-[44ch]">
              Route color-coded DuPont jumper harnesses from digital, PWM, analog, and power rails
              with automatic obstacle avoidance and live pin-level voltage probes.
            </p>

            <div className="mt-5 pt-4 border-t border-[#111622]/18 space-y-2">
              {WIRE_CHANNELS.map((ch) => (
                <div
                  key={ch.pin}
                  className="flex items-center justify-between gap-4 text-[13px] sm:text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: ch.color }}
                      aria-hidden="true"
                    />
                    <span className="font-mono font-semibold text-[#111622] tabular-nums">
                      {ch.pin}
                    </span>
                  </div>
                  <span className="text-[#323B4C]">{ch.role}</span>
                </div>
              ))}
            </div>
          </article>

          {/* Chapter 03 (Act 4): Matte Breadboard + Resistors + 3 Glowing LEDs */}
          <article
            aria-hidden={ch3.opacity < 0.05}
            className={`col-start-1 row-start-1 ${ch3.interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
            style={{
              opacity: ch3.opacity,
              transform: `translate3d(0, ${ch3.yPx}px, 0)`,
              willChange: 'opacity, transform',
            }}
          >
            <div className="font-mono text-xs font-medium tracking-[0.04em] text-[#364052] tabular-nums">
              03. Interactive 3D Breadboard Lab
            </div>

            <h2
              className="mt-2.5 font-display text-[28px] sm:text-[34px] lg:text-[38px] xl:text-[44px] font-bold tracking-[-0.025em] text-[#111622] leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Watch current flow through resistors and LEDs live.
            </h2>

            <p className="mt-3 text-[14px] sm:text-[15.5px] xl:text-[16.5px] text-[#242C3B] leading-[1.52] max-w-[44ch]">
              Wire 15 interactive components across configurable breadboards. The real-time net
              solver catches shorts, missing resistors, and reversed polarity before you build on
              physical hardware.
            </p>

            <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] sm:text-xs text-[#323B4C] tabular-nums">
              <span>220Ω Current Limiting</span>
              <span aria-hidden="true">·</span>
              <span>Live Oscilloscope</span>
              <span aria-hidden="true">·</span>
              <span>2D SVG Schematics</span>
            </div>

            <LiveScopeMicroStrip
              active={ch3.opacity > 0.05}
              reducedMotion={prefersReducedMotion}
              telemetryRef={liveCircuitRef}
            />

            <div className="mt-4 pt-3.5 border-t border-[#111622]/18">
              <button
                type="button"
                tabIndex={ch3.interactive ? 0 : -1}
                onClick={onOpenCircuitLab}
                className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-[#141923] hover:bg-[#1F2736] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
              >
                <Box className="w-4 h-4" />
                <span>Launch 3D Circuit Lab</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>
        </div>
      </div>

      {/* =====================================================================
          FIXED FINALE LAUNCH STRIP (ACT 5 — BORDERLESS CTA + HORIZONTAL LINKS)
          Sits cleanly below the horizontal Uno -> Wires -> Breadboard panorama
          and above the bottom HUD bar—zero white boxes, zero bento cards.
         ===================================================================== */}
      <div
        aria-hidden={finale.opacity < 0.05}
        className={`fixed inset-x-0 bottom-16 sm:bottom-20 z-10 flex justify-center px-6 sm:px-10 lg:px-14 ${
          finale.interactive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          opacity: finale.opacity,
          transform: `translate3d(0, ${finale.yPx}px, 0)`,
          willChange: 'opacity, transform',
        }}
      >
        <div className="w-full max-w-6xl border-t border-[#111622]/20 pt-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs font-medium tracking-[0.04em] text-[#364052] tabular-nums">
                04. Ready to Build
              </div>
              <h2
                className="mt-1.5 font-display text-2xl sm:text-[32px] font-bold tracking-[-0.02em] text-[#111622] leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                Open the 3D workbench or load a starter sketch.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                tabIndex={finale.interactive ? 0 : -1}
                onClick={onOpenCircuitLab}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#141923] hover:bg-[#1F2736] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
              >
                <Box className="w-4 h-4" />
                <span>Open 3D Circuit Lab</span>
              </button>
              <button
                type="button"
                tabIndex={finale.interactive ? 0 : -1}
                onClick={() => onEnterGuestMode()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#141923]/8 hover:bg-[#141923]/14 border border-[#141923]/22 text-[#111622] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
              >
                <Code2 className="w-4 h-4" />
                <span>Start Coding Free</span>
              </button>
              <button
                type="button"
                tabIndex={finale.interactive ? 0 : -1}
                onClick={() => void onSignInWithGoogle()}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-[#1E2532] hover:text-[#0B0F17] disabled:opacity-60 text-sm font-medium underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923]"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            </div>
          </div>

          {/* Minimal Horizontal Starter Blueprint Links (Zero Bento Cards) */}
          <div className="mt-4 pt-3.5 border-t border-[#111622]/14 flex flex-wrap items-center gap-x-7 gap-y-2">
            <span className="font-mono text-xs text-[#364052] shrink-0">
              Quick Starters
            </span>
            {STARTER_PROJECTS.map((starter, idx) => (
              <button
                key={starter.id}
                type="button"
                tabIndex={finale.interactive ? 0 : -1}
                onClick={() => onEnterGuestMode(starter.id)}
                className="group inline-flex items-center gap-1.5 text-[13px] sm:text-sm font-medium text-[#111622] hover:text-[#000000] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141923] rounded-sm"
              >
                <span className="font-mono text-xs text-[#475060] tabular-nums">
                  0{idx + 1}
                </span>
                <span>{starter.name}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#364052] group-hover:text-[#111622] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* =====================================================================
          790VH TRANSPARENT SCROLL RUNWAY (DRIVES SMOOTH 3D STOPS & CROSSFADES)
         ===================================================================== */}
      <main id="top" aria-hidden="true" className="relative z-0 pointer-events-none">
        <div id="act-arrival" className="h-[100vh] w-full" />
        <div id="act-architecture" className="h-[190vh] w-full" />
        <div id="act-wiring" className="h-[200vh] w-full" />
        <div id="act-breadboard" className="h-[200vh] w-full" />
        <div id="act-launch" className="h-[100vh] w-full" />
      </main>
    </div>
  );
}
