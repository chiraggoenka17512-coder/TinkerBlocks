import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Bluetooth, LogIn, Play, RotateCcw } from 'lucide-react';

type HeroPhase =
  | 'idle'
  | 'sweep'
  | 'snap'
  | 'signal'
  | 'ignite'
  | 'settle';

const SNAP_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 24,
  mass: 0.85,
};

const SETTLE_EASE = [0.16, 1, 0.3, 1] as const;
const SWEEP_EASE = [0.22, 1, 0.36, 1] as const;

const BUTTON_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 26,
};

interface FullBleedHeroStageProps {
  authBusy: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onEnterGuestMode: (starterId?: string) => void;
}

/**
 * Full-bleed (w-full min-h-[88vh]) dark engineering hero canvas (#061318):
 * - Phase 1 (0.0s – 1.8s): Hero text & buttons hidden (opacity: 0); authentic Blockly Zelos
 *   blocks sweep across the full width, magnetically snap at center stage with shockwave + seam flash,
 *   and fire glowing cyan/amber pulses along curved PCB traces into the Arduino Uno R3, igniting Pin 13 LED.
 * - Phase 2 (1.8s – 2.5s): Joined blocks + Arduino assembly glides smoothly to the right half while
 *   crisp white hero headline, subtitle, and CTAs reveal cleanly on the left side of the dark canvas.
 */
export function FullBleedHeroStage({
  authBusy,
  onSignInWithGoogle,
  onEnterGuestMode,
}: FullBleedHeroStageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<HeroPhase>(prefersReducedMotion ? 'settle' : 'idle');
  const [sequenceKey, setSequenceKey] = useState(0);
  const [ledLit, setLedLit] = useState(Boolean(prefersReducedMotion));
  const [isDesktop, setIsDesktop] = useState(true);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const playIntro = useCallback(() => {
    clearTimers();

    if (prefersReducedMotion) {
      setPhase('settle');
      setLedLit(true);
      return;
    }

    setLedLit(false);
    setPhase('idle');
    setSequenceKey((k) => k + 1);

    // Phase 1: 0.0s – 1.8s Animation Only | Phase 2: 1.8s – 2.5s Settle & Text Reveal
    timersRef.current.push(
      window.setTimeout(() => setPhase('sweep'), 40),
      window.setTimeout(() => setPhase('snap'), 680),
      window.setTimeout(() => setPhase('signal'), 1050),
      window.setTimeout(() => {
        setPhase('ignite');
        setLedLit(true);
      }, 1580),
      window.setTimeout(() => setPhase('settle'), 1820),
    );
  }, [clearTimers, prefersReducedMotion]);

  useEffect(() => {
    playIntro();
    return () => clearTimers();
  }, [playIntro]);

  // Blink Pin 13 LED at 0.5s cadence once ignited (matching Wait 0.5 seconds block)
  useEffect(() => {
    if ((phase !== 'ignite' && phase !== 'settle') || prefersReducedMotion) return;
    const interval = window.setInterval(() => {
      setLedLit((prev) => !prev);
    }, 500);
    return () => window.clearInterval(interval);
  }, [phase, prefersReducedMotion]);

  const isSweeping = phase === 'sweep';
  const isJoined =
    phase === 'snap' || phase === 'signal' || phase === 'ignite' || phase === 'settle';
  const isSignalActive = phase === 'signal' || phase === 'ignite' || phase === 'settle';
  const isIgnited = phase === 'ignite' || phase === 'settle';
  const isSettled = phase === 'settle';

  return (
    <section className="relative w-full min-h-[88vh] bg-[#061318] overflow-hidden flex flex-col justify-center border-b border-white/10">
      {/* Subtle Glowing Engineering Grid Background (No Boxed Container) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(34, 211, 238, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(34, 211, 238, 0.055) 1px, transparent 1px), linear-gradient(to right, rgba(34, 211, 238, 0.11) 1px, transparent 1px), linear-gradient(to bottom, rgba(34, 211, 238, 0.11) 1px, transparent 1px)',
          backgroundSize: '32px 32px, 32px 32px, 160px 160px, 160px 160px',
        }}
      />

      {/* Atmospheric Subtle Teal & Warm Amber Radial Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 62% 52%, rgba(0, 95, 107, 0.28) 0%, rgba(6, 19, 24, 0) 72%)',
        }}
      />

      {/* Subtle Top-Right "Replay Intro" Button */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-8 z-30">
        <motion.button
          type="button"
          onClick={playIntro}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.04, y: -1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          transition={BUTTON_SPRING}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-[#E2E8F0] hover:text-white text-xs font-semibold backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>Replay Intro</span>
        </motion.button>
      </div>

      {/* Main Unified Full-Bleed Canvas Container */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 lg:py-0 min-h-[88vh] flex flex-col-reverse lg:flex-row items-center justify-center lg:justify-between gap-8">
        {/* LEFT COLUMN (Hidden during Phase 1, reveals cleanly in Phase 2: 1.8s – 2.5s) */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          animate={
            isSettled
              ? { opacity: 1, y: 0 }
              : { opacity: 0, y: 20 }
          }
          transition={{ duration: 0.6, ease: SETTLE_EASE }}
          className={`relative z-20 w-full lg:w-[46%] space-y-5 ${
            isSettled ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            animate={isSettled ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.45, delay: isSettled ? 0.04 : 0, ease: SETTLE_EASE }}
            className="text-sm font-semibold text-[#22D3EE]"
          >
            Visual Arduino Studio for Students
          </motion.div>

          <motion.h1
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
            animate={isSettled ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
            transition={{ duration: 0.52, delay: isSettled ? 0.12 : 0, ease: SETTLE_EASE }}
            className="font-display font-bold text-white tracking-tight leading-[1.07]"
            style={{
              fontSize: 'clamp(2.25rem, 3.8vw, 3.45rem)',
              textWrap: 'balance',
            }}
          >
            Code real Arduinos with colorful blocks—right in your browser.
          </motion.h1>

          <motion.p
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            animate={isSettled ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.5, delay: isSettled ? 0.22 : 0, ease: SETTLE_EASE }}
            className="text-base sm:text-lg text-[#CBD5E1] leading-relaxed max-w-xl"
          >
            Snap tactile Blockly blocks together, test circuits on an interactive virtual Uno with
            real sound and sensors, and flash wirelessly over Bluetooth or USB.
          </motion.p>

          <motion.div
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            animate={isSettled ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.5, delay: isSettled ? 0.32 : 0, ease: SETTLE_EASE }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2"
          >
            <motion.button
              type="button"
              onClick={() => void onSignInWithGoogle()}
              disabled={authBusy}
              whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.02 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
              transition={BUTTON_SPRING}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm sm:text-base font-bold shadow-[0_14px_32px_-8px_rgba(249,115,22,0.65)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
            >
              <LogIn className="w-5 h-5" />
              <span>{authBusy ? 'Opening Google Sign-In...' : 'Sign in with Google'}</span>
            </motion.button>

            <motion.button
              type="button"
              onClick={() => onEnterGuestMode()}
              whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.02 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
              transition={BUTTON_SPRING}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/20 text-white text-sm sm:text-base font-semibold backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
            >
              <Play className="w-4 h-4 text-[#22D3EE] fill-current" />
              <span>Try Guest Sandbox</span>
            </motion.button>
          </motion.div>

          <motion.p
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={isSettled ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.45, delay: isSettled ? 0.42 : 0 }}
            className="text-xs text-[#94A3B8] max-w-md"
          >
            Sign in with Google to sync private sketches across school computers, or launch the
            Guest Sandbox immediately.
          </motion.p>
        </motion.div>

        {/* FULL-SCREEN ANIMATION LAYER (Centered in Phase 1 -> Glides smoothly right in Phase 2 on Desktop) */}
        <div className="w-full lg:absolute lg:inset-0 lg:pointer-events-none flex items-center justify-center">
          <svg
            key={sequenceKey}
            viewBox="0 0 1200 640"
            className="w-full max-w-7xl h-auto overflow-visible"
            role="img"
            aria-label="Choreographed Blockly Zelos blocks snapping together and powering an Arduino Uno Pin 13 LED"
          >
            <defs>
              {/* Authentic Blockly Zelos Shading & Bevel Gradients */}
              <linearGradient id="zelosAmberBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="22%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>

              <linearGradient id="zelosBlueBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0EA5E9" />
                <stop offset="22%" stopColor="#0284C7" />
                <stop offset="100%" stopColor="#0369A1" />
              </linearGradient>

              <linearGradient id="zelosOrangeBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FB923C" />
                <stop offset="22%" stopColor="#EA580C" />
                <stop offset="100%" stopColor="#C2410C" />
              </linearGradient>

              <linearGradient id="heroUnoPcb" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#008394" />
                <stop offset="100%" stopColor="#004C57" />
              </linearGradient>

              <linearGradient id="heroUsbMetal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F1F5F9" />
                <stop offset="50%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#64748B" />
              </linearGradient>

              <radialGradient id="heroPin13Glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FEF9C3" stopOpacity="1" />
                <stop offset="30%" stopColor="#FBBF24" stopOpacity="0.92" />
                <stop offset="65%" stopColor="#F97316" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
              </radialGradient>

              <filter id="zelosDropShadow" x="-20%" y="-20%" width="140%" height="150%">
                <feDropShadow dx="0" dy="12" stdDeviation="10" floodColor="#020617" floodOpacity="0.6" />
              </filter>

              <filter id="traceCyanGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              <filter id="traceAmberGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/*
              Master Assembly Group:
              - Phase 1 (0.0s – 1.8s): Centered around x=600 (x=0 offset)
              - Phase 2 (1.8s – 2.5s): On desktop, glides smoothly right (+255px) into the right half
            */}
            <motion.g
              initial={
                prefersReducedMotion
                  ? { x: isDesktop ? 255 : 0, y: 10, scale: isDesktop ? 0.92 : 1 }
                  : { x: 0, y: 0, scale: 1 }
              }
              animate={
                isSettled && isDesktop
                  ? { x: 255, y: 10, scale: 0.92 }
                  : { x: 0, y: 0, scale: 1 }
              }
              transition={{ duration: 0.72, ease: SETTLE_EASE }}
              style={{ transformOrigin: '600px 320px' }}
            >
              {/* ==================== CURVED PCB CIRCUIT TRACES ==================== */}
              {/* Centered layout: Joined Blocks sit at x=255..592, y=130..334; Uno sits at x=618..940, y=312..512 */}
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                {/* Base etched copper traces */}
                <path
                  d="M 590 218 C 676 218, 706 238, 728 272 L 728 326"
                  stroke="rgba(34, 211, 238, 0.16)"
                  strokeWidth="4"
                />
                <path
                  d="M 518 272 C 618 272, 668 286, 706 302 L 706 326"
                  stroke="rgba(249, 115, 22, 0.16)"
                  strokeWidth="3.2"
                />

                {/* Copper Solder Vias */}
                <circle cx="590" cy="218" r="4.5" fill="#0E7490" stroke="#22D3EE" strokeWidth="1.4" opacity="0.7" />
                <circle cx="518" cy="272" r="4" fill="#9A3412" stroke="#FB923C" strokeWidth="1.4" opacity="0.7" />
                <circle cx="728" cy="326" r="4.5" fill="#0E7490" stroke="#22D3EE" strokeWidth="1.4" opacity="0.7" />
              </g>

              {/* Glowing Cyan & Amber Signal Pulses */}
              {isSignalActive && (
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {/* Neon-Cyan Trace */}
                  <motion.path
                    d="M 590 218 C 676 218, 706 238, 728 272 L 728 326"
                    stroke="#22D3EE"
                    strokeWidth="4"
                    filter="url(#traceCyanGlow)"
                    initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: 0.95 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.48, ease: SWEEP_EASE }}
                  />
                  {!prefersReducedMotion && (
                    <motion.path
                      d="M 590 218 C 676 218, 706 238, 728 272 L 728 326"
                      stroke="#E0F2FE"
                      strokeWidth="5"
                      strokeDasharray="20 240"
                      filter="url(#traceCyanGlow)"
                      animate={{ strokeDashoffset: [260, 0] }}
                      transition={{ duration: 0.95, repeat: Infinity, ease: 'linear' }}
                    />
                  )}

                  {/* Amber Pulse Trace */}
                  <motion.path
                    d="M 518 272 C 618 272, 668 286, 706 302 L 706 326"
                    stroke="#F59E0B"
                    strokeWidth="3.2"
                    filter="url(#traceAmberGlow)"
                    initial={{ pathLength: prefersReducedMotion ? 1 : 0, opacity: 0.9 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.48, delay: 0.08, ease: SWEEP_EASE }}
                  />
                  {!prefersReducedMotion && (
                    <motion.path
                      d="M 518 272 C 618 272, 668 286, 706 302 L 706 326"
                      stroke="#FEF3C7"
                      strokeWidth="4.2"
                      strokeDasharray="18 220"
                      filter="url(#traceAmberGlow)"
                      animate={{ strokeDashoffset: [238, 0] }}
                      transition={{
                        duration: 0.95,
                        repeat: Infinity,
                        delay: 0.24,
                        ease: 'linear',
                      }}
                    />
                  )}
                </g>
              )}

              {/* ==================== VECTOR ARDUINO UNO R3 ==================== */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { x: 0, y: 0, opacity: 1, scale: 1 }
                    : { x: 260, y: 90, opacity: 0, scale: 0.88 }
                }
                animate={
                  phase === 'idle'
                    ? { x: 260, y: 90, opacity: 0, scale: 0.88 }
                    : { x: 0, y: 0, opacity: 1, scale: 1 }
                }
                transition={{ duration: 0.62, ease: SWEEP_EASE }}
                style={{ transformOrigin: '780px 410px' }}
              >
                {/* Board Shadow */}
                <rect
                  x="624"
                  y="320"
                  width="314"
                  height="194"
                  rx="14"
                  fill="#020617"
                  opacity="0.55"
                  filter="url(#zelosDropShadow)"
                />

                {/* Uno PCB Silhouette */}
                <path
                  d="M 630 312 L 920 312 L 938 330 L 938 494 L 920 512 L 630 512 Q 618 512 618 500 L 618 324 Q 618 312 630 312 Z"
                  fill="url(#heroUnoPcb)"
                  stroke="#0F766E"
                  strokeWidth="1.8"
                />

                {/* Internal PCB copper etching */}
                <path
                  d="M 728 334 L 728 364 L 804 364 M 748 344 L 748 380 M 830 468 L 880 468"
                  fill="none"
                  stroke="#2DD4BF"
                  strokeWidth="1.5"
                  opacity="0.35"
                />

                {/* Mounting Holes */}
                {[
                  [636, 328],
                  [918, 332],
                  [918, 492],
                  [642, 496],
                ].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r="6"
                    fill="#061318"
                    stroke="#94A3B8"
                    strokeWidth="1.6"
                  />
                ))}

                {/* USB-B Connector */}
                <rect
                  x="600"
                  y="336"
                  width="44"
                  height="46"
                  rx="4"
                  fill="url(#heroUsbMetal)"
                  stroke="#475569"
                  strokeWidth="1.5"
                />
                <rect x="606" y="344" width="15" height="30" rx="2" fill="#334155" opacity="0.3" />

                {/* Barrel Power Jack */}
                <rect
                  x="602"
                  y="450"
                  width="48"
                  height="36"
                  rx="4"
                  fill="#0F172A"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                <circle cx="614" cy="468" r="5" fill="#475569" />

                {/* Reset Switch */}
                <rect x="658" y="325" width="18" height="18" rx="3" fill="#E2E8F0" stroke="#64748B" />
                <circle cx="667" cy="334" r="5" fill="#F97316" />

                {/* Top Digital Pin Header (Pins 13..0) */}
                <rect x="706" y="318" width="184" height="17" rx="2.5" fill="#0F172A" />
                {Array.from({ length: 14 }).map((_, i) => {
                  const px = 714 + i * 12.4;
                  const isPin13 = i === 1;
                  return (
                    <rect
                      key={`hero-dpin-${i}`}
                      x={px}
                      y="322.5"
                      width="6.5"
                      height="8"
                      rx="1"
                      fill={isPin13 && (isSignalActive || ledLit) ? '#22D3EE' : '#CBD5E1'}
                    />
                  );
                })}
                <text
                  x="725"
                  y="347"
                  fill="#67E8F9"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  13
                </text>
                <text
                  x="741"
                  y="347"
                  fill="#99F6E4"
                  fontSize="7.2"
                  fontFamily="JetBrains Mono, monospace"
                  opacity="0.82"
                >
                  12 11 10 9 8 7 6
                </text>

                {/* Bottom Power & Analog Headers */}
                <rect x="706" y="489" width="80" height="17" rx="2.5" fill="#0F172A" />
                <rect x="798" y="489" width="92" height="17" rx="2.5" fill="#0F172A" />
                {Array.from({ length: 6 }).map((_, i) => (
                  <rect
                    key={`hero-pwr-${i}`}
                    x={713 + i * 12}
                    y="493.5"
                    width="6"
                    height="8"
                    rx="1"
                    fill="#CBD5E1"
                  />
                ))}
                {Array.from({ length: 6 }).map((_, i) => (
                  <rect
                    key={`hero-ana-${i}`}
                    x={807 + i * 13.8}
                    y="493.5"
                    width="6"
                    height="8"
                    rx="1"
                    fill="#CBD5E1"
                  />
                ))}
                <text
                  x="805"
                  y="482"
                  fill="#99F6E4"
                  fontSize="7.2"
                  fontFamily="JetBrains Mono, monospace"
                  opacity="0.82"
                >
                  A0 A1 A2 A3 A4 A5
                </text>

                {/* 16MHz Crystal */}
                <rect x="682" y="396" width="28" height="13" rx="6.5" fill="#E2E8F0" stroke="#64748B" />

                {/* Uno Silkscreen */}
                <text
                  x="764"
                  y="392"
                  fill="#FFFFFF"
                  fontSize="16"
                  fontFamily="Outfit, sans-serif"
                  fontWeight="700"
                  letterSpacing="1"
                >
                  ARDUINO UNO
                </text>
                <text
                  x="764"
                  y="406"
                  fill="#67E8F9"
                  fontSize="8"
                  fontFamily="JetBrains Mono, monospace"
                  opacity="0.9"
                >
                  R3 · ATMEGA328P
                </text>

                {/* ATmega328P DIP-28 Chip */}
                <g>
                  <rect
                    x="716"
                    y="428"
                    width="172"
                    height="40"
                    rx="4"
                    fill="#0F172A"
                    stroke="#334155"
                    strokeWidth="1.5"
                  />
                  <path d="M 716 442 A 6 6 0 0 1 716 454" fill="#1E293B" />
                  {Array.from({ length: 14 }).map((_, i) => (
                    <g key={`hero-dip-${i}`}>
                      <rect x={725 + i * 11.4} y="423" width="4.8" height="5" fill="#CBD5E1" />
                      <rect x={725 + i * 11.4} y="468" width="4.8" height="5" fill="#CBD5E1" />
                    </g>
                  ))}
                  <text
                    x="802"
                    y="452"
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    ATMEGA328P-PU
                  </text>
                </g>

                {/* Power ON LED */}
                <circle cx="898" cy="388" r="3.8" fill={isSignalActive ? '#10B981' : '#334155'} />
                <text x="907" y="391" fill="#CBD5E1" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
                  ON
                </text>

                {/* PIN 13 "L" LED WITH RADIAL GLOW */}
                <g>
                  <text
                    x="822"
                    y="368"
                    fill="#FFFFFF"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    L (PIN 13)
                  </text>
                  <motion.circle
                    cx="806"
                    cy="365"
                    r="38"
                    fill="url(#heroPin13Glow)"
                    animate={{
                      opacity: isIgnited && ledLit ? 1 : 0,
                      scale: isIgnited && ledLit ? 1.22 : 0.45,
                    }}
                    transition={{ duration: 0.14 }}
                    style={{ transformOrigin: '806px 365px' }}
                  />
                  <rect x="799" y="360" width="14" height="10" rx="2" fill="#1E293B" stroke="#475569" />
                  <motion.circle
                    cx="806"
                    cy="365"
                    r="5"
                    animate={{
                      fill: isIgnited && ledLit ? '#FBBF24' : '#475569',
                    }}
                    transition={{ duration: 0.1 }}
                  />
                  {isIgnited && ledLit && <circle cx="804.5" cy="363.5" r="1.8" fill="#FEF9C3" />}
                </g>

                {/* WIRELESS BLUETOOTH WAVES */}
                {isIgnited && (
                  <g transform="translate(908, 330)">
                    <path
                      d="M -2 -6 L 4 -2 L -3 3 M -2 6 L 4 2 L -3 -3 M -1 -6 L -1 6"
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {[0, 1, 2].map((waveIdx) => (
                      <motion.path
                        key={`hero-bt-${waveIdx}`}
                        d={`M ${11 + waveIdx * 11} ${-15 - waveIdx * 6} Q ${26 + waveIdx * 13} 0 ${11 + waveIdx * 11} ${15 + waveIdx * 6}`}
                        fill="none"
                        stroke={waveIdx === 1 ? '#F97316' : '#22D3EE'}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        animate={
                          prefersReducedMotion
                            ? { opacity: 0.65 }
                            : {
                                opacity: [0.15, 0.92, 0.15],
                                scale: [0.92, 1.08, 0.92],
                              }
                        }
                        transition={{
                          duration: 1.4,
                          repeat: Infinity,
                          delay: waveIdx * 0.24,
                          ease: 'easeInOut',
                        }}
                        style={{ transformOrigin: '0px 0px' }}
                      />
                    ))}
                  </g>
                )}
              </motion.g>

              {/* ==================== AUTHENTIC BLOCKLY ZELOS BLOCKS ==================== */}
              {/* 1. Forever (loop) Zelos C-Block (#F59E0B) — Sweeps from Far Left */}
              <motion.g
                filter="url(#zelosDropShadow)"
                initial={
                  prefersReducedMotion
                    ? { x: 0, y: 0, rotate: 0, opacity: 1 }
                    : { x: -460, y: -60, rotate: -14, opacity: 0, scale: 0.92 }
                }
                animate={
                  phase === 'idle'
                    ? { x: -460, y: -60, rotate: -14, opacity: 0, scale: 0.92 }
                    : isSweeping
                      ? { x: -46, y: -22, rotate: -5, opacity: 1, scale: 1 }
                      : { x: 0, y: 0, rotate: 0, opacity: 1, scale: 1 }
                }
                transition={isJoined ? SNAP_SPRING : { duration: 0.58, ease: SWEEP_EASE }}
                style={{ transformOrigin: '380px 235px' }}
              >
                {/* Zelos C-Block Outer Path with curved top cap, Zelos statement tabs & rounded inner mouth */}
                <path
                  d="
                    M 255 144
                    Q 255 132 267 132
                    L 492 132
                    Q 504 132 504 144
                    L 504 176
                    Q 504 186 494 186
                    L 334 186
                    C 330 186 329 193 324 193
                    L 304 193
                    C 299 193 298 186 294 186
                    L 285 186
                    Q 276 186 276 195
                    L 276 291
                    Q 276 300 285 300
                    L 294 300
                    C 298 300 299 307 304 307
                    L 324 307
                    C 329 307 330 300 334 300
                    L 422 300
                    Q 432 300 432 310
                    L 432 324
                    Q 432 334 422 334
                    L 265 334
                    Q 255 334 255 324
                    Z
                  "
                  fill="url(#zelosAmberBody)"
                  stroke="#B45309"
                  strokeWidth="1.8"
                />

                {/* Signature Zelos Top-Edge Highlight Bevel */}
                <path
                  d="M 267 134 L 492 134"
                  stroke="rgba(255, 255, 255, 0.52)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {/* Zelos Inner Notch & Spine Dark Shadow */}
                <path
                  d="M 334 188 L 492 188 M 294 188 C 298 188 299 195 304 195 L 324 195 C 329 195 330 188 334 188 M 278 196 L 278 290"
                  fill="none"
                  stroke="rgba(120, 53, 15, 0.38)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />

                <text
                  x="274"
                  y="164"
                  fill="#FFFFFF"
                  fontSize="15.5"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="700"
                >
                  Forever (loop)
                </text>
              </motion.g>

              {/* 2. Turn LED on Pin 13 HIGH (#0284C7) — Sweeps from High Top */}
              <motion.g
                filter="url(#zelosDropShadow)"
                initial={
                  prefersReducedMotion
                    ? { x: 0, y: 0, rotate: 0, opacity: 1 }
                    : { x: 60, y: -320, rotate: 11, opacity: 0, scale: 0.92 }
                }
                animate={
                  phase === 'idle'
                    ? { x: 60, y: -320, rotate: 11, opacity: 0, scale: 0.92 }
                    : isSweeping
                      ? { x: 48, y: -44, rotate: 5, opacity: 1, scale: 1 }
                      : { x: 0, y: 0, rotate: 0, opacity: 1, scale: 1 }
                }
                transition={
                  isJoined
                    ? { ...SNAP_SPRING, delay: 0.03 }
                    : { duration: 0.58, delay: 0.05, ease: SWEEP_EASE }
                }
                style={{ transformOrigin: '435px 215px' }}
              >
                {/* Zelos Statement Block with Curved Top Notch + Bottom Male Tab */}
                <path
                  d="
                    M 276 195
                    Q 276 186 285 186
                    L 294 186
                    C 298 186 299 193 304 193
                    L 324 193
                    C 329 193 330 186 334 186
                    L 584 186
                    Q 594 186 594 196
                    L 594 233
                    Q 594 243 584 243
                    L 334 243
                    C 330 243 329 250 324 250
                    L 304 250
                    C 299 250 298 243 294 243
                    L 285 243
                    Q 276 243 276 234
                    Z
                  "
                  fill="url(#zelosBlueBody)"
                  stroke="#075985"
                  strokeWidth="1.8"
                />

                {/* Zelos Top Highlight Bevel + Dark Inner Notch Shadow */}
                <path
                  d="M 336 188 L 582 188"
                  stroke="rgba(186, 230, 253, 0.55)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M 294 188 C 298 188 299 195 304 195 L 324 195 C 329 195 330 188 334 188"
                  fill="none"
                  stroke="rgba(7, 89, 133, 0.55)"
                  strokeWidth="2.2"
                />

                {/* Active Execution Highlight when LED is HIGH */}
                {isIgnited && ledLit && (
                  <rect
                    x="276"
                    y="186"
                    width="318"
                    height="57"
                    rx="10"
                    fill="none"
                    stroke="#67E8F9"
                    strokeWidth="2.2"
                    opacity="0.7"
                  />
                )}

                <text
                  x="292"
                  y="220"
                  fill="#FFFFFF"
                  fontSize="14.5"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="600"
                >
                  Turn LED on
                </text>

                {/* Authentic Zelos Rounded Pill Dropdown 1: Pin 13 */}
                <rect
                  x="386"
                  y="199"
                  width="82"
                  height="31"
                  rx="15.5"
                  fill="rgba(255, 255, 255, 0.22)"
                  stroke="rgba(255, 255, 255, 0.45)"
                  strokeWidth="1.2"
                />
                <text
                  x="420"
                  y="219"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="13.5"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="700"
                >
                  Pin 13
                </text>
                <path d="M 451 213 L 459 213 L 455 218 Z" fill="#FFFFFF" opacity="0.9" />

                {/* Authentic Zelos Rounded Pill Dropdown 2: HIGH */}
                <rect
                  x="476"
                  y="199"
                  width="96"
                  height="31"
                  rx="15.5"
                  fill="rgba(255, 255, 255, 0.22)"
                  stroke="rgba(255, 255, 255, 0.45)"
                  strokeWidth="1.2"
                />
                <text
                  x="516"
                  y="219"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="13"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  HIGH
                </text>
                <path d="M 554 213 L 562 213 L 558 218 Z" fill="#FFFFFF" opacity="0.9" />

                {/* Trace Signal Pad */}
                <circle cx="590" cy="218" r="4" fill="#22D3EE" />
              </motion.g>

              {/* 3. Wait 0.5 seconds (#EA580C) — Sweeps from Far Right */}
              <motion.g
                filter="url(#zelosDropShadow)"
                initial={
                  prefersReducedMotion
                    ? { x: 0, y: 0, rotate: 0, opacity: 1 }
                    : { x: 520, y: 70, rotate: 14, opacity: 0, scale: 0.92 }
                }
                animate={
                  phase === 'idle'
                    ? { x: 520, y: 70, rotate: 14, opacity: 0, scale: 0.92 }
                    : isSweeping
                      ? { x: 82, y: 42, rotate: 4, opacity: 1, scale: 1 }
                      : { x: 0, y: 0, rotate: 0, opacity: 1, scale: 1 }
                }
                transition={
                  isJoined
                    ? { ...SNAP_SPRING, delay: 0.06 }
                    : { duration: 0.58, delay: 0.08, ease: SWEEP_EASE }
                }
                style={{ transformOrigin: '398px 272px' }}
              >
                <path
                  d="
                    M 276 252
                    Q 276 243 285 243
                    L 294 243
                    C 298 243 299 250 304 250
                    L 324 250
                    C 329 250 330 243 334 243
                    L 512 243
                    Q 522 243 522 253
                    L 522 290
                    Q 522 300 512 300
                    L 334 300
                    C 330 300 329 307 324 307
                    L 304 307
                    C 299 307 298 300 294 300
                    L 285 300
                    Q 276 300 276 291
                    Z
                  "
                  fill="url(#zelosOrangeBody)"
                  stroke="#9A3412"
                  strokeWidth="1.8"
                />

                {/* Top Bevel Highlight + Dark Notch Shadow */}
                <path
                  d="M 336 245 L 510 245"
                  stroke="rgba(254, 215, 170, 0.55)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M 294 245 C 298 245 299 252 304 252 L 324 252 C 329 252 330 245 334 245"
                  fill="none"
                  stroke="rgba(124, 45, 18, 0.55)"
                  strokeWidth="2.2"
                />

                <text
                  x="294"
                  y="277"
                  fill="#FFFFFF"
                  fontSize="14.5"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="600"
                >
                  Wait
                </text>

                {/* Authentic Zelos White Rounded Pill Shadow Numeric Input */}
                <rect
                  x="336"
                  y="256"
                  width="64"
                  height="31"
                  rx="15.5"
                  fill="#FFFFFF"
                  stroke="rgba(154, 52, 18, 0.5)"
                  strokeWidth="1.2"
                />
                <text
                  x="368"
                  y="276.5"
                  textAnchor="middle"
                  fill="#0F172A"
                  fontSize="14"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  0.5
                </text>

                <text
                  x="412"
                  y="277"
                  fill="#FFFFFF"
                  fontSize="14.5"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="600"
                >
                  seconds
                </text>

                {/* Timing Output Pad */}
                <circle cx="518" cy="272" r="3.8" fill="#FBBF24" />
              </motion.g>

              {/* ==================== SHOCKWAVE & SEAM FLASH ON SNAP ==================== */}
              {isJoined && !prefersReducedMotion && (
                <g className="pointer-events-none">
                  <motion.circle
                    cx="412"
                    cy="242"
                    r="64"
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="3.2"
                    initial={{ scale: 0.25, opacity: 0.95 }}
                    animate={{ scale: 2.45, opacity: 0 }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    style={{ transformOrigin: '412px 242px' }}
                  />
                  <motion.circle
                    cx="412"
                    cy="242"
                    r="48"
                    fill="none"
                    stroke="#F97316"
                    strokeWidth="2.6"
                    initial={{ scale: 0.2, opacity: 0.88 }}
                    animate={{ scale: 1.95, opacity: 0 }}
                    transition={{ duration: 0.52, delay: 0.05, ease: 'easeOut' }}
                    style={{ transformOrigin: '412px 242px' }}
                  />
                  {/* Brief Bright Seam Flashes */}
                  <motion.rect
                    x="278"
                    y="184"
                    width="304"
                    height="4"
                    rx="2"
                    fill="#FFFFFF"
                    initial={{ opacity: 0, scaleX: 0.35 }}
                    animate={{ opacity: [0, 1, 0], scaleX: [0.35, 1.04, 1] }}
                    transition={{ duration: 0.34, ease: 'easeOut' }}
                    style={{ transformOrigin: '430px 186px' }}
                  />
                  <motion.rect
                    x="278"
                    y="241"
                    width="242"
                    height="4"
                    rx="2"
                    fill="#FEF08A"
                    initial={{ opacity: 0, scaleX: 0.35 }}
                    animate={{ opacity: [0, 1, 0], scaleX: [0.35, 1.04, 1] }}
                    transition={{ duration: 0.34, delay: 0.04, ease: 'easeOut' }}
                    style={{ transformOrigin: '399px 243px' }}
                  />
                </g>
              )}
            </motion.g>
          </svg>
        </div>
      </div>
    </section>
  );
}

const BENTO_SNAP_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 24,
  mass: 0.9,
};

/**
 * Scroll-Triggered 3-Card Interactive Bento Grid:
 * - Card 1 (Blocks -> Real C++): Live loop snapping block + real-time digitalWrite(13, HIGH); typing
 * - Card 2 (Wireless Bluetooth Upload): Pulsing Bluetooth signal waves connecting browser -> Arduino chip
 * - Card 3 (Interactive Hardware Bench): Animated servo dial & ultrasonic wave pulse reacting on hover
 */
export function BentoFeatureGrid() {
  const prefersReducedMotion = useReducedMotion();

  // Card 1: Live Block Snap -> Real-time C++ Typing Loop
  const [codeCycleSnapped, setCodeCycleSnapped] = useState(true);
  const fullLine = 'digitalWrite(13, HIGH);';
  const [typedCount, setTypedCount] = useState(fullLine.length);

  useEffect(() => {
    if (prefersReducedMotion) {
      setCodeCycleSnapped(true);
      setTypedCount(fullLine.length);
      return;
    }

    let charInterval: number | undefined;
    const runLoop = () => {
      setCodeCycleSnapped(false);
      setTypedCount(0);

      window.setTimeout(() => {
        setCodeCycleSnapped(true);
        let idx = 0;
        charInterval = window.setInterval(() => {
          idx += 1;
          setTypedCount(idx);
          if (idx >= fullLine.length && charInterval) {
            window.clearInterval(charInterval);
          }
        }, 42);
      }, 650);
    };

    runLoop();
    const cycleTimer = window.setInterval(runLoop, 3800);

    return () => {
      window.clearInterval(cycleTimer);
      if (charInterval) window.clearInterval(charInterval);
    };
  }, [prefersReducedMotion]);

  // Card 2: Hover boost for Bluetooth card
  const [btHovered, setBtHovered] = useState(false);

  // Card 3: Hover-reactive Servo Dial + Ultrasonic Sensor Bench
  const [benchHovered, setBenchHovered] = useState(false);
  const servoAngle = benchHovered ? 135 : 42;
  const ultrasonicCm = benchHovered ? '11.4' : '24.8';

  const typedText = fullLine.slice(0, typedCount);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* CARD 1: Blocks -> Real C++ (7 columns on desktop) */}
      <motion.article
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="lg:col-span-7 bg-[#FFFDF9] border border-[#E5DEC9] rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-colors hover:border-[#005F6B]/45"
      >
        <div>
          <div className="text-xs font-semibold text-[#005F6B]">01. Live Transpiler</div>
          <h3 className="font-display text-xl font-bold text-[#0F172A] mt-1">
            Blocks → Real C++
          </h3>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed max-w-xl">
            Every block snapped onto the canvas emits clean, standard Arduino C++ in real time so
            students connect visual logic directly to syntax.
          </p>
        </div>

        {/* Live Animated Block-to-C++ Stage */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#FAF6EE] border border-[#E5DEC9] rounded-2xl p-4">
          {/* Snap socket + moving block */}
          <div className="sm:col-span-5 flex flex-col gap-2">
            <div className="rounded-xl bg-[#D97706] text-white px-3 py-2 text-xs font-bold shadow-xs">
              void loop()
            </div>
            <div className="relative pl-3 pb-5">
              {/* Target Ghost Outline */}
              <div
                aria-hidden="true"
                className="h-9 rounded-xl border border-dashed border-[#94A3B8]/60 bg-white/60"
              />
              {/* Snapping Block */}
              <motion.div
                initial={false}
                animate={
                  codeCycleSnapped
                    ? { y: 0, x: 0, rotate: 0, opacity: 1 }
                    : { y: 20, x: 12, rotate: 2.5, opacity: 0.92 }
                }
                transition={BENTO_SNAP_SPRING}
                className="absolute left-3 right-0 top-0 rounded-xl bg-gradient-to-b from-[#0EA5E9] to-[#0284C7] text-white px-3 py-2 text-xs font-semibold shadow-sm flex items-center justify-between"
              >
                <span className="truncate">LED Pin 13</span>
                <span className="px-1.5 py-0.5 rounded-full bg-white/25 font-mono text-[10px] font-bold">
                  HIGH
                </span>
              </motion.div>
            </div>
          </div>

          {/* Live C++ Typing Terminal */}
          <div className="sm:col-span-7 rounded-xl bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-[#E2E8F0] shadow-inner">
            <div className="text-[#94A3B8]">
              <span className="text-[#F59E0B]">void</span>{' '}
              <span className="text-[#38BDF8]">loop</span>() {'{'}
            </div>
            <div className="pl-4 min-h-[1.5rem] flex items-center">
              <span className="text-[#38BDF8]">{typedText.slice(0, 12)}</span>
              <span className="text-[#E2E8F0]">{typedText.slice(12, 13)}</span>
              <span className="text-[#FDE047]">{typedText.slice(13, 15)}</span>
              <span className="text-[#E2E8F0]">{typedText.slice(15, 17)}</span>
              <span className="text-[#34D399]">{typedText.slice(17, 21)}</span>
              <span className="text-[#E2E8F0]">{typedText.slice(21)}</span>
              <motion.span
                aria-hidden="true"
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                className="inline-block w-1.5 h-4 bg-[#F97316] ml-0.5 align-middle"
              />
            </div>
            <div className="text-[#94A3B8]">{'}'}</div>
          </div>
        </div>
      </motion.article>

      {/* CARD 2: Wireless Bluetooth Upload (5 columns on desktop) */}
      <motion.article
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        onMouseEnter={() => setBtHovered(true)}
        onMouseLeave={() => setBtHovered(false)}
        className="lg:col-span-5 bg-[#FFFDF9] border border-[#E5DEC9] rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-colors hover:border-[#005F6B]/45"
      >
        <div>
          <div className="text-xs font-semibold text-[#F97316]">02. Over-the-Air Flashing</div>
          <h3 className="font-display text-xl font-bold text-[#0F172A] mt-1">
            Wireless Bluetooth Upload
          </h3>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed">
            Compiles blocks into real ATmega328P `.hex` machine instructions and streams firmware
            wirelessly over Web Bluetooth or HC-05 serial.
          </p>
        </div>

        {/* Browser Window -> Pulsing Bluetooth Waves -> Arduino Chip */}
        <div className="bg-[#FAF6EE] border border-[#E5DEC9] rounded-2xl p-4 flex items-center justify-between gap-2 overflow-hidden">
          <div className="w-24 shrink-0 rounded-xl bg-white border border-[#CBD5E1] shadow-xs overflow-hidden">
            <div className="h-4 bg-[#005F6B] px-2 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
              <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
              <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
            </div>
            <div className="p-2 space-y-1.5">
              <div className="h-2 w-12 rounded bg-[#E2E8F0]" />
              <div className="h-2 w-16 rounded bg-[#F97316]/30" />
              <div className="pt-1 flex items-center justify-between text-[9px] font-mono text-[#005F6B] font-semibold">
                <span>.hex</span>
                <span>115k</span>
              </div>
            </div>
          </div>

          <div className="relative flex-1 flex items-center justify-center min-w-[80px] h-16">
            <svg viewBox="0 0 110 60" className="w-full h-14 overflow-visible" aria-hidden="true">
              {!prefersReducedMotion && (
                <motion.circle
                  cy="30"
                  r="3.5"
                  fill="#F97316"
                  animate={{
                    cx: [10, 100],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: btHovered ? 0.95 : 1.55,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                />
              )}

              {[0, 1, 2].map((i) => (
                <motion.path
                  key={i}
                  d={`M ${34 + i * 14} ${18 - i * 4} Q ${46 + i * 14} 30 ${34 + i * 14} ${42 + i * 4}`}
                  fill="none"
                  stroke={i === 1 ? '#F97316' : '#005F6B'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  animate={
                    prefersReducedMotion
                      ? { opacity: 0.7 }
                      : {
                          opacity: [0.15, 0.95, 0.15],
                          scale: [0.95, 1.04, 0.95],
                        }
                  }
                  transition={{
                    duration: btHovered ? 1.0 : 1.6,
                    repeat: Infinity,
                    delay: i * 0.22,
                    ease: 'easeInOut',
                  }}
                  style={{ transformOrigin: 'center' }}
                />
              ))}
            </svg>
            <div className="absolute -bottom-0.5 flex items-center gap-1 text-[10px] font-mono text-[#005F6B] font-semibold">
              <Bluetooth className="w-3 h-3" />
              <span>BLE / HC-05</span>
            </div>
          </div>

          <div className="w-20 h-16 shrink-0 rounded-xl bg-[#005F6B] border border-[#004650] p-2 flex flex-col items-center justify-center relative shadow-xs">
            <div className="w-10 h-6 rounded bg-[#0F172A] border border-white/20 flex items-center justify-center">
              <span className="text-[8px] font-mono font-bold text-[#94E2EC]">AVR</span>
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <motion.span
                aria-hidden="true"
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: [0.35, 1, 0.35] }}
                transition={{
                  duration: btHovered ? 0.5 : 0.9,
                  repeat: Infinity,
                }}
                className="w-2 h-2 rounded-full bg-[#F97316]"
              />
              <span className="text-[9px] font-mono text-white/90">RX</span>
            </div>
          </div>
        </div>
      </motion.article>

      {/* CARD 3: Interactive Hardware Bench (Full 12-column wide interactive bench) */}
      <motion.article
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onMouseEnter={() => setBenchHovered(true)}
        onMouseLeave={() => setBenchHovered(false)}
        className="lg:col-span-12 bg-[#FFFDF9] border border-[#E5DEC9] rounded-3xl p-6 sm:p-8 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-colors hover:border-[#005F6B]/50"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#005F6B]">
              03. Virtual Circuit Simulator
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
              Interactive Hardware Bench
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Hover to test the bench—watch the servo dial sweep and ultrasonic waves track
              distance in real time before wiring physical parts.
            </p>
            <div className="pt-1 text-xs font-mono text-[#64748B]">
              {benchHovered ? 'Hover active · Sweeping & sampling' : 'Hover card to actuate hardware'}
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Module A: Mini Animated Servo Dial */}
            <div className="bg-[#FAF6EE] border border-[#E5DEC9] rounded-2xl p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#0F172A]">SG90 Micro Servo</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">PWM Pin 6 · Sweep 0°–180°</div>
                <div className="mt-3 font-mono text-2xl font-bold text-[#005F6B] tabular-nums">
                  {servoAngle}°
                </div>
              </div>

              <svg viewBox="0 0 120 84" className="w-32 h-22 shrink-0" aria-hidden="true">
                <path
                  d="M 16 64 A 44 44 0 0 1 104 64"
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <motion.path
                  d="M 16 64 A 44 44 0 0 1 104 64"
                  fill="none"
                  stroke="#F97316"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="138"
                  animate={{
                    strokeDashoffset: benchHovered ? 35 : 105,
                  }}
                  transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                />
                <rect x="38" y="54" width="44" height="22" rx="4" fill="#005F6B" />
                <circle cx="60" cy="64" r="10" fill="#0F172A" />

                <motion.g
                  animate={{ rotate: servoAngle - 90 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  style={{ transformOrigin: '60px 64px' }}
                >
                  <rect
                    x="55.5"
                    y="24"
                    width="9"
                    height="44"
                    rx="4.5"
                    fill="#FFFFFF"
                    stroke="#0F172A"
                    strokeWidth="1.5"
                  />
                  <circle cx="60" cy="30" r="2" fill="#F97316" />
                  <circle cx="60" cy="64" r="3.5" fill="#F97316" />
                </motion.g>
              </svg>
            </div>

            {/* Module B: Ultrasonic Wave Pulse (HC-SR04) */}
            <div className="bg-[#FAF6EE] border border-[#E5DEC9] rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#0F172A]">HC-SR04 Ultrasonic</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">Trig 9 · Echo 10</div>
                <div className="mt-3 font-mono text-2xl font-bold text-[#F97316] tabular-nums">
                  {ultrasonicCm} <span className="text-xs font-semibold text-[#64748B]">cm</span>
                </div>
              </div>

              <svg viewBox="0 0 132 80" className="w-34 h-20 shrink-0" aria-hidden="true">
                <rect x="6" y="14" width="24" height="52" rx="4" fill="#005F6B" />
                <circle cx="18" cy="28" r="7" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" />
                <circle cx="18" cy="28" r="4" fill="#0F172A" />
                <circle cx="18" cy="52" r="7" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" />
                <circle cx="18" cy="52" r="4" fill="#0F172A" />

                {[0, 1, 2].map((i) => (
                  <motion.path
                    key={i}
                    d="M 38 22 Q 48 40 38 58"
                    fill="none"
                    stroke={benchHovered ? '#F97316' : '#005F6B'}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    animate={
                      prefersReducedMotion
                        ? { opacity: 0.6, x: i * 16 }
                        : {
                            x: [0, benchHovered ? 38 : 54],
                            opacity: [0.9, 0],
                            scaleY: [0.8, 1.25],
                          }
                    }
                    transition={{
                      duration: benchHovered ? 0.85 : 1.4,
                      repeat: Infinity,
                      delay: i * (benchHovered ? 0.25 : 0.42),
                      ease: 'easeOut',
                    }}
                    style={{ transformOrigin: '38px 40px' }}
                  />
                ))}

                <motion.g
                  animate={{ x: benchHovered ? -18 : 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                >
                  <rect
                    x="106"
                    y="18"
                    width="18"
                    height="44"
                    rx="4"
                    fill="#F97316"
                    stroke="#C2410C"
                    strokeWidth="1.5"
                  />
                  <line
                    x1="115"
                    y1="26"
                    x2="115"
                    y2="54"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.6"
                  />
                </motion.g>
              </svg>
            </div>
          </div>
        </div>
      </motion.article>
    </div>
  );
}
