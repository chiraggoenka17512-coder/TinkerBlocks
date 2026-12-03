import { useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowRight, Box } from 'lucide-react';
import type { StarterProject } from '../arduino/starterProjects';

const CINEMATIC_EASE = [0.16, 1, 0.3, 1] as const;

interface ScrollPcbTraceBridgeProps {
  variant: 'hero-to-features' | 'features-to-dark' | 'dark-to-starters';
}

/**
 * Seamless scroll-driven PCB circuit trace bridge between landing page chapters.
 * Replaces hard horizontal section borders with etched 45-degree copper & teal signal traces
 * that draw themselves down the canvas as you scroll and illuminate solder via pads.
 */
export function ScrollPcbTraceBridge({ variant }: ScrollPcbTraceBridgeProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 88%', 'end 38%'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.45,
  });

  const fullPath = useMotionValue(1);
  const activeProgress = prefersReducedMotion ? fullPath : smoothProgress;
  const secondaryPath = useTransform(smoothProgress, [0.12, 0.96], [0, 1]);
  const activeSecondary = prefersReducedMotion ? fullPath : secondaryPath;
  const nodeOpacity = useTransform(smoothProgress, [0.55, 0.92], [0.25, 1]);
  const nodeScale = useTransform(smoothProgress, [0.55, 0.95], [0.75, 1]);

  const isEnteringDark = variant === 'features-to-dark';
  const isExitingDark = variant === 'dark-to-starters';

  const mainStroke = isEnteringDark || isExitingDark ? '#22D3EE' : '#005F6B';
  const accentStroke = '#F97316';
  const ghostStroke =
    isEnteringDark || isExitingDark
      ? 'rgba(148, 163, 184, 0.28)'
      : 'rgba(0, 95, 107, 0.14)';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-28 sm:h-36 overflow-hidden select-none pointer-events-none"
    >
      {/* Stepped chamfered PCB horizon transitioning cleanly between #FAF6EE cream and #07252B dark teal */}
      {isEnteringDark && (
        <svg
          viewBox="0 0 1440 144"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <path
            d="M 0 144 L 0 92 L 420 92 L 468 48 L 972 48 L 1020 92 L 1440 92 L 1440 144 Z"
            fill="#07252B"
          />
          <path
            d="M 0 92 L 420 92 L 468 48 L 972 48 L 1020 92 L 1440 92"
            fill="none"
            stroke="rgba(34, 211, 238, 0.22)"
            strokeWidth="1.5"
          />
        </svg>
      )}

      {isExitingDark && (
        <svg
          viewBox="0 0 1440 144"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <path
            d="M 0 0 L 1440 0 L 1440 52 L 1020 52 L 972 96 L 468 96 L 420 52 L 0 52 Z"
            fill="#07252B"
          />
          <path
            d="M 0 52 L 420 52 L 468 96 L 972 96 L 1020 52 L 1440 52"
            fill="none"
            stroke="rgba(34, 211, 238, 0.22)"
            strokeWidth="1.5"
          />
        </svg>
      )}

      {/* Centered Scroll-Drawn Dual PCB Signal Trace + Solder Via Pads */}
      <svg
        viewBox="0 0 800 144"
        className="relative z-10 w-full max-w-4xl mx-auto h-full overflow-visible"
      >
        <defs>
          <filter id={`pcbGlow-${variant}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Origin Solder Via Pad */}
        <circle
          cx="400"
          cy="10"
          r="6"
          fill={isExitingDark ? '#07252B' : '#FAF6EE'}
          stroke={mainStroke}
          strokeWidth="2.4"
        />
        <circle cx="400" cy="10" r="2.3" fill={accentStroke} />

        {/* Unlit Etched Base Traces (always subtly visible like real PCB copper) */}
        <path
          d="M 400 16 L 400 48 L 352 84 L 352 114 L 400 134"
          fill="none"
          stroke={ghostStroke}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 400 16 L 400 42 L 448 78 L 448 112 L 400 134"
          fill="none"
          stroke={ghostStroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Side spur traces */}
        <path
          d="M 352 84 L 220 84 L 194 110"
          fill="none"
          stroke={ghostStroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 448 78 L 580 78 L 606 104"
          fill="none"
          stroke={ghostStroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Animated Primary Teal Signal Trace (Scroll-Linked pathLength) */}
        <motion.path
          d="M 400 16 L 400 48 L 352 84 L 352 114 L 400 134"
          fill="none"
          stroke={mainStroke}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#pcbGlow-${variant})`}
          style={{ pathLength: activeProgress }}
        />

        {/* Animated Secondary Maker-Orange Copper Trace */}
        <motion.path
          d="M 400 16 L 400 42 L 448 78 L 448 112 L 400 134"
          fill="none"
          stroke={accentStroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ pathLength: activeSecondary }}
        />

        {/* Animated Side Spurs */}
        <motion.path
          d="M 352 84 L 220 84 L 194 110"
          fill="none"
          stroke={mainStroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.55}
          style={{ pathLength: activeSecondary }}
        />
        <motion.path
          d="M 448 78 L 580 78 L 606 104"
          fill="none"
          stroke={accentStroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.55}
          style={{ pathLength: activeSecondary }}
        />

        {/* Side Via Pads */}
        <motion.circle
          cx="194"
          cy="110"
          r="4"
          fill={isEnteringDark ? '#07252B' : '#FAF6EE'}
          stroke={mainStroke}
          strokeWidth="2"
          style={{ opacity: prefersReducedMotion ? 1 : nodeOpacity }}
        />
        <motion.circle
          cx="606"
          cy="104"
          r="4"
          fill={isEnteringDark ? '#07252B' : '#FAF6EE'}
          stroke={accentStroke}
          strokeWidth="2"
          style={{ opacity: prefersReducedMotion ? 1 : nodeOpacity }}
        />

        {/* Destination Energized Solder Pad */}
        <motion.g
          style={{
            opacity: prefersReducedMotion ? 1 : nodeOpacity,
            scale: prefersReducedMotion ? 1 : nodeScale,
            transformOrigin: '400px 134px',
          }}
        >
          <circle
            cx="400"
            cy="134"
            r="7"
            fill={isEnteringDark ? '#07252B' : '#FAF6EE'}
            stroke={mainStroke}
            strokeWidth="2.5"
          />
          <circle cx="400" cy="134" r="3" fill={accentStroke} />
        </motion.g>
      </svg>
    </div>
  );
}

/* ============================================================================
 * CINEMATIC DARK-TEAL HARDWARE BAND — Live Animated Uno, Nano & ESP32 Boards
 * ============================================================================ */

function AnimatedUnoBoardSvg({ hovered, reduced }: { hovered: boolean; reduced: boolean }) {
  const speed = hovered ? 0.55 : 1.15;
  return (
    <svg
      viewBox="0 0 280 148"
      className="w-full h-36 overflow-visible"
      role="img"
      aria-label="Animated Arduino Uno R3 pinout diagram"
    >
      <defs>
        <linearGradient id="cardUnoPcb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0E7490" />
          <stop offset="100%" stopColor="#004C57" />
        </linearGradient>
        <radialGradient id="unoLedGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="1" />
          <stop offset="45%" stopColor="#F97316" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* PCB Silhouette */}
      <path
        d="M 30 22 L 244 22 L 258 36 L 258 118 L 244 132 L 30 132 Q 22 132 22 124 L 22 30 Q 22 22 30 22 Z"
        fill="url(#cardUnoPcb)"
        stroke="#22D3EE"
        strokeOpacity="0.4"
        strokeWidth="1.5"
      />
      {/* USB-B & Barrel Jack */}
      <rect x="10" y="34" width="28" height="28" rx="3" fill="#CBD5E1" stroke="#475569" />
      <rect x="12" y="96" width="30" height="22" rx="3" fill="#0F172A" stroke="#334155" />

      {/* Top Digital Header D13..D0 */}
      <rect x="78" y="27" width="152" height="12" rx="2" fill="#0F172A" />
      {Array.from({ length: 12 }).map((_, i) => (
        <motion.rect
          key={i}
          x={84 + i * 12}
          y="30"
          width="5.5"
          height="6"
          rx="1"
          fill={i === 0 ? '#22D3EE' : i === 3 || i === 4 ? '#F97316' : '#CBD5E1'}
          animate={
            reduced
              ? { opacity: 0.9 }
              : {
                  opacity: i === 0 || i === 3 || i === 4 ? [0.45, 1, 0.45] : 0.78,
                }
          }
          transition={{ duration: speed, repeat: Infinity, delay: i * 0.08 }}
        />
      ))}

      {/* Live Signal Trace from ATmega328P to Pin 13 LED */}
      <path
        d="M 122 86 L 122 64 L 154 64 L 154 50"
        fill="none"
        stroke="rgba(34, 211, 238, 0.28)"
        strokeWidth="2"
      />
      {!reduced && (
        <motion.path
          d="M 122 86 L 122 64 L 154 64 L 154 50"
          fill="none"
          stroke="#22D3EE"
          strokeWidth="2.2"
          strokeDasharray="16 64"
          animate={{ strokeDashoffset: [80, 0] }}
          transition={{ duration: speed * 1.1, repeat: Infinity, ease: 'linear' }}
        />
      )}

      {/* ATmega328P DIP Chip */}
      <rect x="86" y="84" width="128" height="24" rx="3" fill="#0F172A" stroke="#334155" />
      {Array.from({ length: 10 }).map((_, i) => (
        <g key={i}>
          <rect x={94 + i * 11.8} y="80" width="4" height="4" fill="#94A3B8" />
          <rect x={94 + i * 11.8} y="108" width="4" height="4" fill="#94A3B8" />
        </g>
      ))}
      <text
        x="150"
        y="99"
        textAnchor="middle"
        fill="#94A3B8"
        fontSize="7.5"
        fontFamily="JetBrains Mono, monospace"
      >
        ATMEGA328P
      </text>

      {/* Bottom Analog & Power Header */}
      <rect x="86" y="116" width="54" height="10" rx="2" fill="#0F172A" />
      <rect x="150" y="116" width="76" height="10" rx="2" fill="#0F172A" />

      {/* Pulsing Pin 13 L LED */}
      <motion.circle
        cx="154"
        cy="50"
        r="19"
        fill="url(#unoLedGlow)"
        animate={reduced ? { opacity: 0.75 } : { opacity: [0.18, 1, 0.18], scale: [0.8, 1.15, 0.8] }}
        transition={{ duration: speed, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '154px 50px' }}
      />
      <circle cx="154" cy="50" r="3.6" fill="#FBBF24" />
      <text
        x="164"
        y="53"
        fill="#E0F2FE"
        fontSize="7.5"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
      >
        D13
      </text>

      {/* HC-05 Bluetooth Radio Waves */}
      <g transform="translate(232, 66)">
        {[0, 1, 2].map((w) => (
          <motion.path
            key={w}
            d={`M ${6 + w * 7} ${-10 - w * 4} Q ${15 + w * 8} 0 ${6 + w * 7} ${10 + w * 4}`}
            fill="none"
            stroke={w === 1 ? '#F97316' : '#22D3EE'}
            strokeWidth="2"
            strokeLinecap="round"
            animate={reduced ? { opacity: 0.7 } : { opacity: [0.15, 0.95, 0.15] }}
            transition={{ duration: speed * 1.15, repeat: Infinity, delay: w * 0.18 }}
          />
        ))}
      </g>
    </svg>
  );
}

function AnimatedNanoBoardSvg({ hovered, reduced }: { hovered: boolean; reduced: boolean }) {
  const speed = hovered ? 0.5 : 1.05;
  return (
    <svg
      viewBox="0 0 280 148"
      className="w-full h-36 overflow-visible"
      role="img"
      aria-label="Animated Arduino Nano compact breadboard pinout diagram"
    >
      {/* Subtle Breadboard Carrier Strip underneath */}
      <rect
        x="24"
        y="24"
        width="232"
        height="100"
        rx="10"
        fill="#0F3E47"
        stroke="rgba(125, 211, 252, 0.18)"
        strokeDasharray="4 4"
      />

      {/* Compact Arduino Nano PCB */}
      <rect
        x="42"
        y="42"
        width="196"
        height="64"
        rx="6"
        fill="#0369A1"
        stroke="#38BDF8"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />

      {/* Mini-USB Connector on Left */}
      <rect x="28" y="56" width="26" height="36" rx="3" fill="#CBD5E1" stroke="#475569" />

      {/* Top & Bottom Breadboard Header Pin Rows (15 pins each) */}
      {Array.from({ length: 13 }).map((_, i) => {
        const px = 64 + i * 12.8;
        const isPwm = i === 3 || i === 5 || i === 6;
        return (
          <g key={i}>
            <motion.circle
              cx={px}
              cy="49"
              r="2.8"
              fill={isPwm ? '#F97316' : '#E2E8F0'}
              stroke="#0F172A"
              strokeWidth="1"
              animate={
                reduced || !isPwm
                  ? { opacity: 0.9 }
                  : { opacity: [0.4, 1, 0.4], scale: [0.9, 1.25, 0.9] }
              }
              transition={{ duration: speed, repeat: Infinity, delay: i * 0.12 }}
              style={{ transformOrigin: `${px}px 49px` }}
            />
            <circle cx={px} cy="99" r="2.8" fill="#E2E8F0" stroke="#0F172A" strokeWidth="1" />
          </g>
        );
      })}

      {/* Rotated TQFP-32 ATmega328P Diamond MCU */}
      <g transform="translate(136, 74) rotate(45)">
        <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#0F172A" stroke="#64748B" />
      </g>

      {/* Center Tactile Reset Button */}
      <rect x="178" y="66" width="16" height="16" rx="3" fill="#E2E8F0" stroke="#475569" />
      <circle cx="186" cy="74" r="4.2" fill="#F97316" />

      {/* Alternating TX / RX Serial Flash LEDs */}
      <g>
        <motion.circle
          cx="76"
          cy="66"
          r="3.4"
          fill="#22D3EE"
          animate={reduced ? { opacity: 0.9 } : { opacity: [0.2, 1, 0.2] }}
          transition={{ duration: speed * 0.7, repeat: Infinity }}
        />
        <text x="83" y="69" fill="#BAE6FD" fontSize="6.8" fontFamily="JetBrains Mono, monospace">
          TX
        </text>
        <motion.circle
          cx="76"
          cy="82"
          r="3.4"
          fill="#F97316"
          animate={reduced ? { opacity: 0.9 } : { opacity: [1, 0.2, 1] }}
          transition={{ duration: speed * 0.7, repeat: Infinity }}
        />
        <text x="83" y="85" fill="#FED7AA" fontSize="6.8" fontFamily="JetBrains Mono, monospace">
          RX
        </text>
      </g>

      {/* Live PWM Square Wave Trace Along Top */}
      {!reduced && (
        <motion.path
          d="M 52 24 L 74 24 L 74 14 L 96 14 L 96 24 L 118 24 L 118 14 L 142 14 L 142 24 L 164 24 L 164 14 L 188 14 L 188 24 L 228 24"
          fill="none"
          stroke="#F97316"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="34 150"
          animate={{ strokeDashoffset: [184, 0] }}
          transition={{ duration: speed * 1.35, repeat: Infinity, ease: 'linear' }}
        />
      )}
    </svg>
  );
}

function AnimatedEsp32BoardSvg({ hovered, reduced }: { hovered: boolean; reduced: boolean }) {
  const speed = hovered ? 0.55 : 1.2;
  return (
    <svg
      viewBox="0 0 280 148"
      className="w-full h-36 overflow-visible"
      role="img"
      aria-label="Animated ESP32 DevKit wireless BLE pinout diagram"
    >
      {/* Matte Dark ESP32 DevKit PCB */}
      <rect
        x="34"
        y="30"
        width="202"
        height="88"
        rx="7"
        fill="#111827"
        stroke="#38BDF8"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />

      {/* Micro-USB Port (Left) */}
      <rect x="24" y="61" width="18" height="26" rx="2.5" fill="#CBD5E1" stroke="#475569" />

      {/* Metallic ESP-WROOM-32 RF Shield */}
      <rect x="136" y="47" width="62" height="54" rx="4" fill="#94A3B8" stroke="#E2E8F0" />
      <rect x="142" y="53" width="50" height="42" rx="2" fill="#CBD5E1" />
      <text
        x="167"
        y="71"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="7.2"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
      >
        ESP32
      </text>
      <text
        x="167"
        y="82"
        textAnchor="middle"
        fill="#334155"
        fontSize="6"
        fontFamily="JetBrains Mono, monospace"
      >
        WROOM-32
      </text>

      {/* Golden PCB Meander Wi-Fi/BLE Antenna */}
      <path
        d="M 204 92 L 204 54 L 211 54 L 211 86 L 218 86 L 218 54 L 225 54 L 225 90"
        fill="none"
        stroke="#F59E0B"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Radiating BLE / Wi-Fi Signal Arcs from Antenna */}
      <g transform="translate(230, 72)">
        {[0, 1, 2].map((w) => (
          <motion.path
            key={w}
            d={`M ${8 + w * 9} ${-16 - w * 6} Q ${20 + w * 11} 0 ${8 + w * 9} ${16 + w * 6}`}
            fill="none"
            stroke={w === 1 ? '#F97316' : '#22D3EE'}
            strokeWidth="2.2"
            strokeLinecap="round"
            animate={
              reduced
                ? { opacity: 0.7 }
                : { opacity: [0.12, 0.95, 0.12], scale: [0.92, 1.07, 0.92] }
            }
            transition={{ duration: speed * 1.15, repeat: Infinity, delay: w * 0.22 }}
            style={{ transformOrigin: '0px 0px' }}
          />
        ))}
      </g>

      {/* Dual-Row 30-Pin GPIO Headers with Sequential Wave Pulse */}
      {Array.from({ length: 14 }).map((_, i) => {
        const px = 48 + i * 12.2;
        return (
          <g key={i}>
            <motion.circle
              cx={px}
              cy="37"
              r="2.6"
              fill="#22D3EE"
              animate={reduced ? { opacity: 0.8 } : { opacity: [0.3, 1, 0.3] }}
              transition={{ duration: speed * 1.4, repeat: Infinity, delay: i * 0.08 }}
            />
            <motion.circle
              cx={px}
              cy="111"
              r="2.6"
              fill="#FBBF24"
              animate={reduced ? { opacity: 0.75 } : { opacity: [0.25, 0.95, 0.25] }}
              transition={{ duration: speed * 1.4, repeat: Infinity, delay: (13 - i) * 0.08 }}
            />
          </g>
        );
      })}

      {/* Blue Status LED */}
      <motion.circle
        cx="72"
        cy="74"
        r="4"
        fill="#38BDF8"
        animate={reduced ? { opacity: 1 } : { opacity: [0.3, 1, 0.3] }}
        transition={{ duration: speed, repeat: Infinity }}
      />
      <text x="82" y="77" fill="#7DD3FC" fontSize="7" fontFamily="JetBrains Mono, monospace">
        BLE GATT
      </text>
    </svg>
  );
}

interface DarkTealBoardsShowcaseProps {
  onOpenCircuitLab: () => void;
}

export function DarkTealBoardsShowcase({ onOpenCircuitLab }: DarkTealBoardsShowcaseProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredBoard, setHoveredBoard] = useState<'uno' | 'nano' | 'esp32' | null>(null);

  const boards = [
    {
      id: 'uno' as const,
      kicker: 'Classic Classroom Board',
      title: 'Arduino Uno R3',
      specs: 'ATmega328P · 16 MHz · 5V · HC-05 & USB',
      description:
        'Full 115200 baud STK500 serial flashing over HC-05 Bluetooth or USB cable with real-time 3D breadboard wiring.',
    },
    {
      id: 'nano' as const,
      kicker: 'Breadboard Native',
      title: 'Arduino Nano',
      specs: 'ATmega328P · 30-Pin · DTR/RTS Auto-Reset',
      description:
        'Drop directly onto virtual or physical breadboards with compact dual-row headers and automatic Web Serial reset.',
    },
    {
      id: 'esp32' as const,
      kicker: 'Wireless IoT',
      title: 'ESP32 DevKit',
      specs: 'Dual-Core 240 MHz · 3.3V · Web Bluetooth BLE',
      description:
        'Connect wirelessly straight from the browser via Web Bluetooth GATT characteristics for cable-free robotics builds.',
    },
  ];

  return (
    <section
      id="boards"
      className="relative w-full bg-[#07252B] text-[#FAF6EE] py-16 sm:py-20 overflow-hidden"
    >
      {/* Subtle Etched Teal PCB Micro-Grid inside Dark Band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(125, 211, 252, 0.14) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: CINEMATIC_EASE }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12"
        >
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-[#38BDF8] tracking-wide">
              Switchable 3D Hardware Models
            </div>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold text-[#FAF6EE] tracking-tight mt-2"
              style={{ textWrap: 'balance' }}
            >
              Three real microcontrollers. One unified 3D workbench.
            </h2>
            <p className="text-sm sm:text-base text-[#CBD5E1] mt-2.5 leading-relaxed">
              Switch between Arduino Uno, Nano, and ESP32 anytime—the 3D model, pin headers, and
              flashing protocol adapt automatically.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCircuitLab}
            className="inline-flex items-center gap-2 self-start md:self-auto px-5 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <Box className="w-4 h-4" />
            <span>Explore in 3D Circuit Lab</span>
          </button>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {boards.map((board, idx) => {
            const isHovered = hoveredBoard === board.id;
            return (
              <motion.article
                key={board.id}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.48, delay: idx * 0.09, ease: CINEMATIC_EASE }}
                onMouseEnter={() => setHoveredBoard(board.id)}
                onMouseLeave={() => setHoveredBoard(null)}
                className="group rounded-3xl bg-[#0B3139] border border-[#164E59] hover:border-[#22D3EE]/55 p-6 flex flex-col justify-between gap-5 transition-colors"
              >
                <div>
                  {/* Live Animated Hardware Pinout Stage */}
                  <div className="rounded-2xl bg-[#061E24] border border-[#13424D] px-3 py-4 mb-5 flex items-center justify-center overflow-hidden">
                    {board.id === 'uno' && (
                      <AnimatedUnoBoardSvg
                        hovered={isHovered}
                        reduced={Boolean(prefersReducedMotion)}
                      />
                    )}
                    {board.id === 'nano' && (
                      <AnimatedNanoBoardSvg
                        hovered={isHovered}
                        reduced={Boolean(prefersReducedMotion)}
                      />
                    )}
                    {board.id === 'esp32' && (
                      <AnimatedEsp32BoardSvg
                        hovered={isHovered}
                        reduced={Boolean(prefersReducedMotion)}
                      />
                    )}
                  </div>

                  <div className="text-xs font-semibold text-[#F97316]">{board.kicker}</div>
                  <h3 className="font-display text-xl font-bold text-[#FAF6EE] mt-1">
                    {board.title}
                  </h3>
                  <div className="text-[11px] font-mono text-[#7DD3FC] mt-1 tabular-nums">
                    {board.specs}
                  </div>
                  <p className="text-xs sm:text-sm text-[#CBD5E1] mt-3 leading-relaxed">
                    {board.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onOpenCircuitLab}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8] hover:text-[#FAF6EE] transition-colors w-fit cursor-pointer"
                >
                  <span>Build with {board.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * ANIMATED STARTER PROJECT PREVIEW CARDS (5 Unique Live Circuit Micro-Stages)
 * ============================================================================ */

function StarterMiniStage({
  starterId,
  hovered,
  reduced,
}: {
  starterId: string;
  hovered: boolean;
  reduced: boolean;
}) {
  const speed = hovered ? 0.55 : 1.0;

  if (starterId === 'blinking-led') {
    return (
      <svg viewBox="0 0 180 76" className="w-full h-[74px]" aria-hidden="true">
        <defs>
          <radialGradient id="starterLedGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="1" />
            <stop offset="45%" stopColor="#F97316" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Copper Wire + Resistor */}
        <line x1="16" y1="54" x2="164" y2="54" stroke="#005F6B" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="26" y="48" width="32" height="12" rx="3" fill="#E7CFA3" stroke="#92400E" strokeWidth="1.2" />
        <rect x="33" y="48" width="3.5" height="12" fill="#DC2626" />
        <rect x="40" y="48" width="3.5" height="12" fill="#DC2626" />
        <rect x="47" y="48" width="3.5" height="12" fill="#78350F" />

        {/* Pulsing LED Halo + Dome */}
        <motion.circle
          cx="102"
          cy="32"
          r="24"
          fill="url(#starterLedGlow)"
          animate={reduced ? { opacity: 0.8 } : { opacity: [0.1, 1, 0.1], scale: [0.75, 1.15, 0.75] }}
          transition={{ duration: 1.0 * speed, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '102px 32px' }}
        />
        <line x1="97" y1="42" x2="97" y2="54" stroke="#64748B" strokeWidth="2" />
        <line x1="107" y1="42" x2="107" y2="54" stroke="#64748B" strokeWidth="2" />
        <path
          d="M 92 42 L 92 29 A 10 10 0 0 1 112 29 L 112 42 Z"
          fill="#F97316"
          stroke="#C2410C"
          strokeWidth="1.4"
        />
        <rect x="89" y="41" width="26" height="4" rx="1.5" fill="#EA580C" />

        {/* Pin 13 Label */}
        <text x="148" y="34" textAnchor="middle" fill="#005F6B" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          D13
        </text>
      </svg>
    );
  }

  if (starterId === 'traffic-light') {
    const lamps = [
      { cx: 52, fill: '#10B981', delay: 0 },
      { cx: 90, fill: '#F59E0B', delay: 0.75 * speed },
      { cx: 128, fill: '#EF4444', delay: 1.5 * speed },
    ];
    return (
      <svg viewBox="0 0 180 76" className="w-full h-[74px]" aria-hidden="true">
        <rect x="26" y="18" width="128" height="40" rx="20" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
        {lamps.map((lamp, i) => (
          <g key={i}>
            <motion.circle
              cx={lamp.cx}
              cy="38"
              r="16"
              fill={lamp.fill}
              animate={
                reduced
                  ? { opacity: i === 0 ? 0.35 : 0.1 }
                  : { opacity: [0.06, 0.42, 0.06, 0.06] }
              }
              transition={{
                duration: 2.25 * speed,
                repeat: Infinity,
                delay: lamp.delay,
                times: [0, 0.25, 0.45, 1],
              }}
            />
            <motion.circle
              cx={lamp.cx}
              cy="38"
              r="9.5"
              fill={lamp.fill}
              animate={
                reduced
                  ? { opacity: i === 0 ? 1 : 0.3 }
                  : { opacity: [0.24, 1, 0.24, 0.24] }
              }
              transition={{
                duration: 2.25 * speed,
                repeat: Infinity,
                delay: lamp.delay,
                times: [0, 0.25, 0.45, 1],
              }}
            />
          </g>
        ))}
      </svg>
    );
  }

  if (starterId === 'ultrasonic-alarm') {
    return (
      <svg viewBox="0 0 180 76" className="w-full h-[74px]" aria-hidden="true">
        {/* HC-SR04 Module */}
        <rect x="14" y="16" width="26" height="44" rx="4" fill="#005F6B" />
        <circle cx="27" cy="28" r="6.5" fill="#E2E8F0" stroke="#94A3B8" />
        <circle cx="27" cy="28" r="3.4" fill="#0F172A" />
        <circle cx="27" cy="48" r="6.5" fill="#E2E8F0" stroke="#94A3B8" />
        <circle cx="27" cy="48" r="3.4" fill="#0F172A" />

        {/* Emitted Ultrasonic Arcs */}
        {[0, 1, 2].map((w) => (
          <motion.path
            key={w}
            d="M 48 22 Q 58 38 48 54"
            fill="none"
            stroke={hovered ? '#F97316' : '#005F6B'}
            strokeWidth="2.2"
            strokeLinecap="round"
            animate={
              reduced
                ? { opacity: 0.65, x: w * 18 }
                : { x: [0, 56], opacity: [0.95, 0], scaleY: [0.85, 1.2] }
            }
            transition={{
              duration: 1.25 * speed,
              repeat: Infinity,
              delay: w * 0.38 * speed,
              ease: 'easeOut',
            }}
            style={{ transformOrigin: '48px 38px' }}
          />
        ))}

        {/* Moving Target Obstacle */}
        <motion.rect
          x="136"
          y="20"
          width="16"
          height="36"
          rx="4"
          fill="#F97316"
          animate={reduced ? { x: 0 } : { x: [0, -22, 0] }}
          transition={{ duration: 2.0 * speed, repeat: Infinity, ease: 'easeInOut' }}
        />
      </svg>
    );
  }

  if (starterId === 'theremin-light-buzzer') {
    const bars = [14, 24, 34, 22, 30, 18, 26];
    return (
      <svg viewBox="0 0 180 76" className="w-full h-[74px]" aria-hidden="true">
        {/* Piezo Buzzer Disc */}
        <circle cx="42" cy="38" r="20" fill="#0F172A" stroke="#334155" strokeWidth="2" />
        <circle cx="42" cy="38" r="7" fill="#E2E8F0" />
        <circle cx="42" cy="38" r="3" fill="#0F172A" />

        {/* Live Sound Pitch Bars */}
        {bars.map((h, i) => (
          <motion.rect
            key={i}
            x={78 + i * 13}
            y={38 - h / 2}
            width="6.5"
            height={h}
            rx="3.25"
            fill={i % 2 === 0 ? '#005F6B' : '#F97316'}
            animate={
              reduced
                ? { scaleY: 1 }
                : { scaleY: [0.35, 1.18, 0.48, 1.0, 0.35] }
            }
            transition={{
              duration: 1.15 * speed,
              repeat: Infinity,
              delay: i * 0.1 * speed,
              ease: 'easeInOut',
            }}
            style={{ transformOrigin: `${81.25 + i * 13}px 38px` }}
          />
        ))}
      </svg>
    );
  }

  // button-servo-gate (or default)
  return (
    <svg viewBox="0 0 180 76" className="w-full h-[74px]" aria-hidden="true">
      {/* Tactile Pushbutton on Left */}
      <rect x="20" y="34" width="28" height="24" rx="4" fill="#CBD5E1" stroke="#64748B" />
      <motion.rect
        x="26"
        y="26"
        width="16"
        height="10"
        rx="2.5"
        fill="#F97316"
        animate={reduced ? { y: 0 } : { y: [0, 4, 0, 0] }}
        transition={{ duration: 2.2 * speed, repeat: Infinity, times: [0, 0.2, 0.65, 1] }}
      />

      {/* SG90 Servo & Sweeping Barrier Arm */}
      <rect x="96" y="42" width="38" height="20" rx="4" fill="#005F6B" />
      <circle cx="115" cy="52" r="8" fill="#0F172A" />
      <motion.g
        animate={reduced ? { rotate: -40 } : { rotate: [0, -78, -78, 0] }}
        transition={{
          duration: 2.2 * speed,
          repeat: Infinity,
          times: [0, 0.25, 0.65, 1],
          ease: 'easeInOut',
        }}
        style={{ transformOrigin: '115px 52px' }}
      >
        <rect x="111" y="48" width="52" height="8" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
        <circle cx="115" cy="52" r="3" fill="#F97316" />
      </motion.g>

      {/* Green Gate Status LED */}
      <motion.circle
        cx="72"
        cy="46"
        r="5.5"
        fill="#10B981"
        animate={reduced ? { opacity: 0.9 } : { opacity: [0.22, 1, 1, 0.22] }}
        transition={{ duration: 2.2 * speed, repeat: Infinity, times: [0, 0.25, 0.65, 1] }}
      />
    </svg>
  );
}

interface AnimatedStarterCardsProps {
  starters: StarterProject[];
  onSelectStarter: (starterId: string) => void;
}

export function AnimatedStarterCards({ starters, onSelectStarter }: AnimatedStarterCardsProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {starters.map((starter, idx) => {
        const isHovered = hoveredId === starter.id;
        return (
          <motion.button
            key={starter.id}
            type="button"
            onClick={() => onSelectStarter(starter.id)}
            onMouseEnter={() => setHoveredId(starter.id)}
            onMouseLeave={() => setHoveredId(null)}
            onFocus={() => setHoveredId(starter.id)}
            onBlur={() => setHoveredId(null)}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.42, delay: idx * 0.06, ease: CINEMATIC_EASE }}
            whileHover={prefersReducedMotion ? undefined : { y: -4 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
            className="text-left p-4 rounded-2xl bg-[#FFFDF9] border border-[#E5DEC9] hover:border-[#005F6B] hover:shadow-md transition-colors flex flex-col justify-between gap-4 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F6B]"
          >
            <div>
              {/* Live Animated Hardware Micro-Stage */}
              <div className="rounded-xl bg-[#FAF6EE] border border-[#E5DEC9] px-2 py-2 mb-3.5 overflow-hidden">
                <StarterMiniStage
                  starterId={starter.id}
                  hovered={isHovered}
                  reduced={Boolean(prefersReducedMotion)}
                />
              </div>

              <h3 className="font-display text-sm font-bold text-[#0F172A] leading-snug">
                {starter.name}
              </h3>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">{starter.subtitle}</p>
            </div>

            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F6B] group-hover:translate-x-0.5 transition-transform">
              <span>Open in Sandbox</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
