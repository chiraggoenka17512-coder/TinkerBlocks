import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FlipHorizontal2,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { BOARD_PROFILES, type AnalogPinName, type BoardId } from '../../arduino/types';
import type { CircuitAssemblyPlan } from './autoAssembler';
import { formatResistorLabel } from './parts3D';
import {
  BB_MAX_COLS,
  BB_MIN_COLS,
  getBbRailHoleCount,
} from './socketRegistry';
import {
  LED_COLOR_OPTIONS,
  RESISTOR_OHM_OPTIONS,
  type ElectricalNetSolveResult,
  type LedColorName,
  type ResistorOhmValue,
  type StudentPart,
  type StudentPartKind,
  type WorkbenchMode,
} from './studentCircuitTypes';

export type CustomPartKind = StudentPartKind;
export type CustomPlacedPart = StudentPart;

export interface CustomPartDragPayload {
  kind: CustomPartKind;
  colorName?: LedColorName;
  resistorOhms?: ResistorOhmValue;
}

export const CUSTOM_PART_DRAG_MIME = 'application/x-tinkerblocks-part';

type PaletteCategory = 'basics' | 'sensors' | 'displays' | 'motion';

interface PaletteItem {
  key: string;
  label: string;
  shortLabel: string;
  kind: CustomPartKind;
  category: PaletteCategory;
  colorName?: LedColorName;
}

const PALETTE_ITEMS: PaletteItem[] = [
  // Basics
  { key: 'led-red', label: 'Red LED', shortLabel: 'Red LED', kind: 'led', category: 'basics', colorName: 'red' },
  { key: 'led-green', label: 'Green LED', shortLabel: 'Green LED', kind: 'led', category: 'basics', colorName: 'green' },
  { key: 'led-blue', label: 'Blue LED', shortLabel: 'Blue LED', kind: 'led', category: 'basics', colorName: 'blue' },
  { key: 'led-yellow', label: 'Yellow LED', shortLabel: 'Yellow LED', kind: 'led', category: 'basics', colorName: 'yellow' },
  { key: 'resistor-220', label: '220Ω Resistor', shortLabel: 'Resistor', kind: 'resistor', category: 'basics' },
  { key: 'rgb-led', label: 'RGB LED (4-Pin)', shortLabel: 'RGB LED', kind: 'rgb', category: 'basics' },
  { key: 'pushbutton', label: 'Pushbutton', shortLabel: 'Pushbutton', kind: 'button', category: 'basics' },
  { key: 'slideswitch', label: 'Slide Switch', shortLabel: 'Slide Switch', kind: 'slideswitch', category: 'basics' },
  // Sensors
  { key: 'potentiometer', label: 'Potentiometer', shortLabel: 'Pot Dial', kind: 'pot', category: 'sensors' },
  { key: 'ldr', label: 'Photoresistor (LDR)', shortLabel: 'LDR Light', kind: 'ldr', category: 'sensors' },
  { key: 'dht11', label: 'DHT11 Temp & Humidity', shortLabel: 'DHT11', kind: 'dht11', category: 'sensors' },
  { key: 'ultrasonic', label: 'HC-SR04 Ultrasonic', shortLabel: 'HC-SR04', kind: 'ultrasonic', category: 'sensors' },
  // Displays
  { key: 'lcd1602', label: '16×2 I2C LCD Screen', shortLabel: '16×2 LCD', kind: 'lcd1602', category: 'displays' },
  { key: 'oled', label: '128×64 OLED Display', shortLabel: 'OLED 128×64', kind: 'oled', category: 'displays' },
  { key: 'sevenseg', label: '7-Segment Display', shortLabel: '7-Segment', kind: 'sevenseg', category: 'displays' },
  // Sound & Motion
  { key: 'buzzer', label: 'Piezo Buzzer', shortLabel: 'Buzzer', kind: 'buzzer', category: 'motion' },
  { key: 'servo', label: 'SG90 Micro Servo', shortLabel: 'SG90 Servo', kind: 'servo', category: 'motion' },
  { key: 'dcmotor', label: 'Mini DC Fan / Motor', shortLabel: 'DC Fan', kind: 'dcmotor', category: 'motion' },
];

const CATEGORY_TABS: Array<{ id: PaletteCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'basics', label: 'Basics' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'displays', label: 'Displays' },
  { id: 'motion', label: 'Motors' },
];

const LED_ICON_PALETTE: Record<string, { body: string; rim: string; shine: string }> = {
  red: { body: '#E11D48', rim: '#9F1239', shine: '#FDA4AF' },
  yellow: { body: '#F59E0B', rim: '#B45309', shine: '#FDE68A' },
  green: { body: '#16A34A', rim: '#166534', shine: '#86EFAC' },
  blue: { body: '#2563EB', rim: '#1E40AF', shine: '#93C5FD' },
  orange: { body: '#F97316', rim: '#C2410C', shine: '#FDBA74' },
  white: { body: '#E2E8F0', rim: '#94A3B8', shine: '#FFFFFF' },
};

function Part3DIcon({
  kind,
  colorName = 'red',
}: {
  kind: CustomPartKind;
  colorName?: LedColorName;
}) {
  if (kind === 'led') {
    const pal = LED_ICON_PALETTE[colorName] ?? LED_ICON_PALETTE.red;
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M12.5 21 L12.5 30 M19.5 21 L19.5 28.5" stroke="#CBD5E1" strokeWidth="1.9" strokeLinecap="round" />
        <ellipse cx="16" cy="20.2" rx="7.2" ry="2.4" fill={pal.rim} />
        <rect x="8.8" y="18.2" width="14.4" height="2" fill={pal.rim} />
        <path d="M10 18.5 L10 11 A6 6 0 0 1 22 11 L22 18.5 Z" fill={pal.body} />
        <rect x="14.2" y="10.5" width="3.6" height="5" rx="1" fill={pal.shine} opacity="0.55" />
      </svg>
    );
  }
  if (kind === 'resistor') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M3 23 L3 15.5 L7.5 15.5 M24.5 15.5 L29 15.5 L29 23" fill="none" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
        <rect x="7.2" y="11" width="17.6" height="9" rx="3.2" fill="#D4AA72" />
        <rect x="10.2" y="11.2" width="2" height="8.6" fill="#DC2626" />
        <rect x="13.4" y="11.2" width="2" height="8.6" fill="#DC2626" />
        <rect x="16.6" y="11.2" width="2" height="8.6" fill="#78350F" />
        <rect x="20.4" y="11.2" width="1.8" height="8.6" fill="#F59E0B" />
      </svg>
    );
  }
  if (kind === 'button') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="6" y="10" width="20" height="14" rx="2" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" />
        <circle cx="16" cy="17" r="5" fill="#334155" stroke="#CBD5E1" strokeWidth="1" />
      </svg>
    );
  }
  if (kind === 'slideswitch') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M9 22 L9 28 M16 22 L16 28 M23 22 L23 28" stroke="#CBD5E1" strokeWidth="1.8" />
        <rect x="5" y="13" width="22" height="9" rx="1.5" fill="#334155" stroke="#94A3B8" strokeWidth="1" />
        <rect x="15" y="7" width="7" height="7" rx="1" fill="#06B6D4" />
      </svg>
    );
  }
  if (kind === 'pot') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M10.5 23 L10.5 29 M16 23 L16 29.5 M21.5 23 L21.5 29" stroke="#CBD5E1" strokeWidth="1.8" />
        <rect x="7" y="16" width="18" height="7.5" rx="1.6" fill="#0284C7" />
        <rect x="11.4" y="7.5" width="9.2" height="8" rx="1.2" fill="#1E293B" />
        <line x1="16" y1="8" x2="19" y2="6.2" stroke="#F59E0B" strokeWidth="1.7" />
      </svg>
    );
  }
  if (kind === 'ldr') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M12 20 L12 29 M20 20 L20 29" stroke="#CBD5E1" strokeWidth="1.8" />
        <circle cx="16" cy="13" r="8" fill="#D97706" stroke="#FDE68A" strokeWidth="1.2" />
        <path d="M10 11 L22 11 L10 14 L22 14 L10 17 L22 17" fill="none" stroke="#991B1B" strokeWidth="1.3" />
      </svg>
    );
  }
  if (kind === 'dht11') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M11 23 L11 29 M16 23 L16 29 M21 23 L21 29" stroke="#CBD5E1" strokeWidth="1.6" />
        <rect x="7" y="5" width="18" height="18" rx="2" fill="#0EA5E9" />
        <path d="M10 9 H22 M10 13 H22 M10 17 H22 M13 9 V19 M19 9 V19" stroke="#0369A1" strokeWidth="1.3" />
      </svg>
    );
  }
  if (kind === 'lcd1602') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="2" y="7" width="28" height="18" rx="2" fill="#065F46" />
        <rect x="5" y="10" width="22" height="12" rx="1" fill="#84CC16" />
        <path d="M7 14 H21 M7 18 H17" stroke="#14532D" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === 'oled') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="4" y="6" width="24" height="20" rx="2" fill="#1E3A8A" />
        <rect x="6" y="9" width="20" height="14" rx="1" fill="#020617" />
        <path d="M9 13 H21 M9 18 H16" stroke="#38BDF8" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === 'sevenseg') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="7" y="4" width="18" height="24" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="1" />
        <path d="M12 8 H20 M12 16 H20 M12 24 H20 M11 9 V15 M21 9 V15 M11 17 V23 M21 17 V23" stroke="#EF4444" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'buzzer') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <circle cx="16" cy="15" r="9.5" fill="#1E293B" stroke="#475569" strokeWidth="1.2" />
        <circle cx="16" cy="15" r="3.4" fill="#D4AF37" />
        <circle cx="10.8" cy="12" r="1.3" fill="#EF4444" />
      </svg>
    );
  }
  if (kind === 'rgb') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M9.5 19 L9.5 11 A6.5 6.5 0 0 1 22.5 11 L22.5 19 Z" fill="#E2E8F0" opacity="0.88" />
        <circle cx="13.5" cy="13.5" r="2.2" fill="#EF4444" />
        <circle cx="18.5" cy="13.5" r="2.2" fill="#3B82F6" />
        <circle cx="16" cy="10.2" r="2.2" fill="#22C55E" />
      </svg>
    );
  }
  if (kind === 'servo') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="7" y="11" width="18" height="15" rx="2" fill="#1D6FE8" />
        <rect x="11.5" y="4" width="13" height="3.2" rx="1.6" fill="#F1F5F9" />
      </svg>
    );
  }
  if (kind === 'dcmotor') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <circle cx="16" cy="16" r="10" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.4" />
        <path d="M16 16 L16 8 A4 4 0 0 1 20 12 Z M16 16 L23 20 A4 4 0 0 1 18 22 Z M16 16 L9 20 A4 4 0 0 1 11 14 Z" fill="#38BDF8" />
        <circle cx="16" cy="16" r="2.5" fill="#E2E8F0" />
      </svg>
    );
  }
  // HC-SR04 Ultrasonic
  return (
    <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect x="4" y="8" width="24" height="15" rx="2" fill="#0369A1" />
      <circle cx="10.5" cy="15.5" r="4.2" fill="#CBD5E1" stroke="#475569" strokeWidth="0.9" />
      <circle cx="10.5" cy="15.5" r="2.6" fill="#0F172A" />
      <circle cx="21.5" cy="15.5" r="4.2" fill="#CBD5E1" stroke="#475569" strokeWidth="0.9" />
      <circle cx="21.5" cy="15.5" r="2.6" fill="#0F172A" />
    </svg>
  );
}

function describePartBinding(
  part: StudentPart,
  solveResult?: ElectricalNetSolveResult,
): { text: string; tone: 'ok' | 'warn' | 'muted' } | null {
  if (!solveResult) return null;
  const b = solveResult.partBindings[part.id];
  if (!b) return null;

  switch (b.kind) {
    case 'led':
      if (b.reversed) return { text: 'Reversed +/-', tone: 'warn' };
      if (b.signalPin !== null && b.grounded) {
        const pinTxt = b.signalPin === '5V' ? '5V' : `D${b.signalPin}`;
        return b.hasResistor
          ? { text: `→ ${pinTxt} · ${b.resistorOhms ?? 220}Ω`, tone: 'ok' }
          : { text: `→ ${pinTxt} · No Res!`, tone: 'warn' };
      }
      return { text: 'Unwired', tone: 'muted' };
    case 'resistor':
      if (b.shortedAcrossSameStrip) return { text: 'Same strip!', tone: 'warn' };
      return b.connected
        ? { text: `${b.ohms >= 1000 ? `${b.ohms / 1000}kΩ` : `${b.ohms}Ω`} In Circuit`, tone: 'ok' }
        : { text: 'Unwired', tone: 'muted' };
    case 'button':
      return b.valid && b.signalPin !== null
        ? { text: `→ D${b.signalPin} (${b.reference})`, tone: 'ok' }
        : { text: 'Unwired', tone: 'muted' };
    case 'slideswitch':
      return b.valid && b.signalPin !== null
        ? { text: `→ D${b.signalPin} (${b.reference})`, tone: 'ok' }
        : { text: 'Wire COM + Throw', tone: 'muted' };
    case 'pot':
      return b.valid && b.analogPin
        ? { text: `→ ${b.analogPin}`, tone: 'ok' }
        : { text: 'Need 5V·A#·GND', tone: 'muted' };
    case 'ldr':
      return b.valid && b.analogPin
        ? { text: `→ ${b.analogPin} Light`, tone: 'ok' }
        : { text: 'Need 5V·A#', tone: 'muted' };
    case 'dht11':
      return b.valid && b.dataPin !== null
        ? { text: `→ D${b.dataPin} Temp/Hum`, tone: 'ok' }
        : { text: 'Need 5V·DATA·GND', tone: 'muted' };
    case 'buzzer':
      if (b.reversed) return { text: 'Reversed +/-', tone: 'warn' };
      return b.signalPin !== null && b.grounded
        ? { text: `→ D${b.signalPin}`, tone: 'ok' }
        : { text: 'Unwired', tone: 'muted' };
    case 'rgb': {
      const pins = [
        b.rPin ? `R:${b.rPin === '5V' ? '5V' : `D${b.rPin}`}` : null,
        b.gPin ? `G:${b.gPin === '5V' ? '5V' : `D${b.gPin}`}` : null,
        b.bPin ? `B:${b.bPin === '5V' ? '5V' : `D${b.bPin}`}` : null,
      ].filter(Boolean);
      if (b.missingResistorChannels.length > 0) {
        return { text: `No Res (${b.missingResistorChannels.join('/')})`, tone: 'warn' };
      }
      return b.cathodeGrounded && pins.length > 0
        ? { text: pins.join(' '), tone: 'ok' }
        : { text: 'Unwired', tone: 'muted' };
    }
    case 'servo':
      return b.powered && b.grounded && b.signalPin !== null
        ? { text: `→ D${b.signalPin} (${b.angle}°)`, tone: 'ok' }
        : { text: 'Need 5V·GND·SIG', tone: 'muted' };
    case 'ultrasonic':
      return b.valid
        ? { text: `→ D${b.trigPin}/D${b.echoPin}`, tone: 'ok' }
        : { text: 'Need 5V·T·E·GND', tone: 'muted' };
    case 'lcd1602':
    case 'oled':
      return b.powered && b.grounded && b.sdaConnected && b.sclConnected
        ? { text: 'I2C Connected', tone: 'ok' }
        : { text: 'Need VCC·GND·SDA·SCL', tone: 'muted' };
    case 'sevenseg':
      return b.grounded && b.signalPin !== null
        ? { text: `→ ${b.signalPin === '5V' ? '5V' : `D${b.signalPin}`}`, tone: 'ok' }
        : { text: 'Need SIG + GND', tone: 'muted' };
    case 'dcmotor':
      return b.grounded && b.pwmPin !== null
        ? { text: `PWM ${b.pwmPin === '5V' ? '5V' : `D${b.pwmPin}`} (${b.speed})`, tone: 'ok' }
        : { text: 'Need PWM + GND', tone: 'muted' };
  }
}

function partDisplayName(part: StudentPart): string {
  switch (part.kind) {
    case 'led':
      return `${(part.colorName ?? 'red').toUpperCase()} LED`;
    case 'resistor':
      return formatResistorLabel(part.resistorOhms ?? 220);
    case 'pot':
      return 'Potentiometer';
    case 'button':
      return 'Pushbutton';
    case 'slideswitch':
      return 'Slide Switch';
    case 'buzzer':
      return 'Piezo Buzzer';
    case 'rgb':
      return 'RGB LED';
    case 'servo':
      return 'SG90 Servo';
    case 'ultrasonic':
      return 'HC-SR04';
    case 'lcd1602':
      return '16×2 LCD';
    case 'oled':
      return '128×64 OLED';
    case 'ldr':
      return 'LDR Sensor';
    case 'dht11':
      return 'DHT11 Sensor';
    case 'sevenseg':
      return '7-Segment';
    case 'dcmotor':
      return 'DC Fan';
  }
}

export interface PartsTrayProps {
  boardId: BoardId;
  workbenchMode: WorkbenchMode;
  bbCols: number;
  minBbCols?: number;
  onBbColsChange: (cols: number) => void;
  assemblyPlan: CircuitAssemblyPlan;
  pressedButtons: Record<number, boolean>;
  analogValues: Record<AnalogPinName, number>;
  ultrasonicCm: number;
  ambientLightPct: number;
  onAmbientLightChange: (pct: number) => void;
  dhtTempC: number;
  onDhtTempChange: (tempC: number) => void;
  dhtHumidityPct: number;
  onDhtHumidityChange: (humPct: number) => void;
  slideSwitchStates: Record<string, boolean>;
  onToggleSlideSwitch: (idOrPin: string) => void;
  customParts: CustomPlacedPart[];
  customLedLit: Record<string, boolean>;
  customPressedButtons: Record<string, boolean>;
  customPotValues: Record<string, number>;
  selectedPartId?: string | null;
  solveResult?: ElectricalNetSolveResult;
  onSelectPart?: (id: string | null) => void;
  onFlipPartPolarity?: (id: string) => void;
  onRotateResistor?: (id: string) => void;
  onUpdateStudentPart?: (id: string, patch: Partial<StudentPart>) => void;
  onQuickAddCustomPart: (payload: CustomPartDragPayload) => void;
  onRemoveCustomPart: (id: string) => void;
  onClearCustomParts: () => void;
  onToggleCustomLed: (id: string) => void;
  onCustomButtonChange: (id: string, pressed: boolean) => void;
  onCustomPotChange: (id: string, value: number) => void;
  onButtonChange: (pin: number, pressed: boolean) => void;
  onPotChange: (analogPin: AnalogPinName, value: number) => void;
  onUltrasonicDistanceChange: (cm: number) => void;
  onDragPayloadChange?: (payload: CustomPartDragPayload | null) => void;
}

/**
 * Mode-Isolated Workbench Panel:
 * - Build Mode: Categorized 15-Part Drag-and-Drop Palette + Placed Parts List + Component Value Editor
 * - Auto-Wire Mode: Strictly Auto-Wired Hardware Inventory & Live Sensor Controls (zero Build Mode parts)
 */
export function PartsTray({
  boardId,
  workbenchMode,
  bbCols,
  minBbCols = BB_MIN_COLS,
  onBbColsChange,
  assemblyPlan,
  pressedButtons,
  analogValues,
  ultrasonicCm,
  ambientLightPct,
  onAmbientLightChange,
  dhtTempC,
  onDhtTempChange,
  dhtHumidityPct,
  onDhtHumidityChange,
  slideSwitchStates,
  onToggleSlideSwitch,
  customParts,
  customPressedButtons,
  customPotValues,
  selectedPartId,
  solveResult,
  onSelectPart,
  onFlipPartPolarity,
  onRotateResistor,
  onUpdateStudentPart,
  onQuickAddCustomPart,
  onRemoveCustomPart,
  onClearCustomParts,
  onCustomButtonChange,
  onCustomPotChange,
  onButtonChange,
  onPotChange,
  onUltrasonicDistanceChange,
  onDragPayloadChange,
}: PartsTrayProps) {
  const [trayOpen, setTrayOpen] = useState(true);
  const [activeCategory, setActiveCategory] = useState<PaletteCategory | 'all'>('all');

  const boardProfile = BOARD_PROFILES[boardId] ?? BOARD_PROFILES['uno-hc05'];
  const effectiveMinCols = Math.max(BB_MIN_COLS, Math.min(BB_MAX_COLS, minBbCols));

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, item: PaletteItem) => {
    const payload: CustomPartDragPayload = {
      kind: item.kind,
      colorName: item.colorName,
    };
    const json = JSON.stringify(payload);
    e.dataTransfer.setData(CUSTOM_PART_DRAG_MIME, json);
    e.dataTransfer.setData('text/plain', json);
    e.dataTransfer.effectAllowed = 'copy';
    onDragPayloadChange?.(payload);
  };

  const handleDragEnd = () => {
    onDragPayloadChange?.(null);
  };

  const filteredPalette =
    activeCategory === 'all'
      ? PALETTE_ITEMS
      : PALETTE_ITEMS.filter((item) => item.category === activeCategory);

  const hasBuildUltrasonic =
    workbenchMode === 'build' && customParts.some((p) => p.kind === 'ultrasonic');
  const hasBuildLdr = workbenchMode === 'build' && customParts.some((p) => p.kind === 'ldr');
  const hasBuildDht = workbenchMode === 'build' && customParts.some((p) => p.kind === 'dht11');

  const showLdrSlider = workbenchMode === 'build' ? hasBuildLdr : Boolean(assemblyPlan.ldr);
  const showDhtSlider = workbenchMode === 'build' ? hasBuildDht : Boolean(assemblyPlan.dht11);

  return (
    <div className="absolute bottom-3 left-3 z-10 w-[316px] max-w-[calc(100vw-240px)] rounded-[8px] bg-[#0F172A] border border-[#243447] shadow-md overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-[#243447] bg-[#131C28]">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E2E8F0]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>{workbenchMode === 'build' ? 'Parts Tray' : 'Workbench Controls'}</span>
          {workbenchMode === 'build' && customParts.length > 0 && (
            <span className="font-mono text-[10px] text-[#7DD3FC] tabular-nums">
              · {customParts.length} placed
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setTrayOpen((v) => !v)}
          aria-label={trayOpen ? 'Collapse panel' : 'Expand panel'}
          className="p-0.5 text-[#94A3B8] hover:text-white cursor-pointer"
        >
          {trayOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {trayOpen && (
        <div className="p-2.5 space-y-2.5 text-[11px] text-[#CBD5E1] max-h-[48vh] overflow-y-auto">
          {/* Breadboard Size Slider (Guarded against cutting off placed parts) */}
          <div className="pb-2 border-b border-white/10 space-y-1">
            <div className="flex items-center justify-between font-mono text-[10.5px]">
              <span className="text-[#E2E8F0]">Breadboard Size</span>
              <span className="text-[#38BDF8] tabular-nums">
                {bbCols} cols · {bbCols * 10 + getBbRailHoleCount(bbCols) * 4}pt
              </span>
            </div>
            <input
              type="range"
              min={effectiveMinCols}
              max={BB_MAX_COLS}
              step={2}
              value={Math.max(effectiveMinCols, bbCols)}
              onChange={(e) => onBbColsChange(Number(e.target.value))}
              aria-label="Breadboard size in columns"
              className="w-full h-1.5 accent-[#38BDF8] cursor-pointer"
            />
          </div>

          {/* BUILD MODE ONLY: Categorized 15-Part Drag-and-Drop Palette & Placed Parts */}
          {workbenchMode === 'build' && (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  {CATEGORY_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveCategory(tab.id)}
                      className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[9.5px] font-semibold transition-colors cursor-pointer ${
                        activeCategory === tab.id
                          ? 'bg-[#0284C7] text-white'
                          : 'bg-[#16202E] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-[168px] overflow-y-auto pr-0.5">
                  {filteredPalette.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      draggable
                      onDragStart={(e) => handleDragStart(e, item)}
                      onDragEnd={handleDragEnd}
                      onClick={() =>
                        onQuickAddCustomPart({ kind: item.kind, colorName: item.colorName })
                      }
                      title={`Drag ${item.label} onto bench or click to place`}
                      className="group flex items-center gap-1.5 px-2 py-1.5 rounded-[5px] bg-[#16202E] hover:bg-[#1E2E42] border border-[#243447] hover:border-[#38BDF8]/60 text-left transition-colors cursor-grab active:cursor-grabbing"
                    >
                      <Part3DIcon kind={item.kind} colorName={item.colorName} />
                      <span className="font-mono text-[10px] font-medium text-[#E2E8F0] truncate">
                        {item.shortLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {customParts.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wide text-[#94A3B8]">
                      Your Circuit Parts
                    </span>
                    <button
                      type="button"
                      onClick={onClearCustomParts}
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-[#94A3B8] hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <div className="space-y-1 max-h-[165px] overflow-y-auto pr-0.5">
                    {customParts.map((part) => {
                      const isSelected = selectedPartId === part.id;
                      const locLabel =
                        part.placementMode === 'bench'
                          ? 'Bench'
                          : part.socketIds && part.socketIds.length >= 2
                            ? (() => {
                                const p0 = part.socketIds[0].split(':');
                                const pLast = part.socketIds[part.socketIds.length - 1].split(':');
                                return `${p0[1]}${Number(p0[2]) + 1}-${pLast[1]}${Number(pLast[2]) + 1}`;
                              })()
                            : 'BB';

                      const partTitle = partDisplayName(part);
                      const bindingInfo = describePartBinding(part, solveResult);

                      return (
                        <div
                          key={part.id}
                          onClick={() => onSelectPart?.(part.id)}
                          className={`px-2 py-1.5 rounded-[5px] border space-y-1.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#14283D] border-[#38BDF8]'
                              : 'bg-[#141E2B] border-[#223144] hover:border-[#334155]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="min-w-0 flex items-center gap-1">
                              <span className="font-mono text-[10px] font-semibold text-[#E2E8F0] truncate">
                                {partTitle}
                              </span>
                              <span className="text-[9.5px] font-mono text-[#64748B] shrink-0">
                                {locLabel}
                              </span>
                            </div>

                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {(part.kind === 'led' || part.kind === 'buzzer') &&
                                onFlipPartPolarity && (
                                  <button
                                    type="button"
                                    onClick={() => onFlipPartPolarity(part.id)}
                                    title="Flip polarity (+/-)"
                                    className="p-0.5 text-[#94A3B8] hover:text-[#38BDF8] cursor-pointer"
                                  >
                                    <FlipHorizontal2 className="w-3 h-3" />
                                  </button>
                                )}

                              {part.kind === 'resistor' && onRotateResistor && (
                                <button
                                  type="button"
                                  onClick={() => onRotateResistor(part.id)}
                                  title="Rotate resistor"
                                  className="p-0.5 text-[#94A3B8] hover:text-[#38BDF8] cursor-pointer"
                                >
                                  <RotateCw className="w-3 h-3" />
                                </button>
                              )}

                              {part.kind === 'button' && (
                                <button
                                  type="button"
                                  onPointerDown={() => onCustomButtonChange(part.id, true)}
                                  onPointerUp={() => onCustomButtonChange(part.id, false)}
                                  onPointerLeave={() => onCustomButtonChange(part.id, false)}
                                  className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[9.5px] font-semibold border cursor-pointer ${
                                    customPressedButtons[part.id]
                                      ? 'bg-[#0284C7] border-[#38BDF8] text-white'
                                      : 'bg-white/6 border-white/12 text-[#CBD5E1] hover:text-white'
                                  }`}
                                >
                                  {customPressedButtons[part.id] ? 'Down' : 'Press'}
                                </button>
                              )}

                              {part.kind === 'slideswitch' && (
                                <button
                                  type="button"
                                  onClick={() => onToggleSlideSwitch(part.id)}
                                  className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[9.5px] font-semibold border cursor-pointer ${
                                    slideSwitchStates[part.id]
                                      ? 'bg-[#0891B2] border-[#22D3EE] text-white'
                                      : 'bg-white/6 border-white/12 text-[#CBD5E1]'
                                  }`}
                                >
                                  {slideSwitchStates[part.id] ? 'ON' : 'OFF'}
                                </button>
                              )}

                              {part.kind === 'pot' && (
                                <span className="font-mono text-[9.5px] text-[#38BDF8] tabular-nums">
                                  {customPotValues[part.id] ?? 512}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => onRemoveCustomPart(part.id)}
                                aria-label={`Remove ${partTitle}`}
                                className="p-0.5 text-[#64748B] hover:text-[#FCA5A5] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {bindingInfo && (
                            <div
                              className={`font-mono text-[9.5px] ${
                                bindingInfo.tone === 'ok'
                                  ? 'text-[#4ADE80]'
                                  : bindingInfo.tone === 'warn'
                                    ? 'text-[#FBBF24]'
                                    : 'text-[#64748B]'
                              }`}
                            >
                              {bindingInfo.text}
                            </div>
                          )}

                          {/* Component Value Editor: Resistor Ohm Value */}
                          {isSelected && part.kind === 'resistor' && onUpdateStudentPart && (
                            <div
                              className="flex flex-wrap gap-1 pt-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {RESISTOR_OHM_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    onUpdateStudentPart(part.id, { resistorOhms: opt.value })
                                  }
                                  className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[9px] font-semibold border cursor-pointer ${
                                    (part.resistorOhms ?? 220) === opt.value
                                      ? 'bg-[#0284C7] border-[#38BDF8] text-white'
                                      : 'bg-[#0B121D] border-[#243447] text-[#94A3B8] hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Component Value Editor: LED Color */}
                          {isSelected && part.kind === 'led' && onUpdateStudentPart && (
                            <div
                              className="flex items-center gap-1.5 pt-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="font-mono text-[9px] text-[#94A3B8]">Color:</span>
                              {LED_COLOR_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  title={opt.label}
                                  aria-label={`Set LED color ${opt.label}`}
                                  onClick={() =>
                                    onUpdateStudentPart(part.id, { colorName: opt.value })
                                  }
                                  className={`w-4 h-4 rounded-full cursor-pointer ${
                                    (part.colorName ?? 'red') === opt.value
                                      ? 'ring-2 ring-white scale-110'
                                      : 'ring-1 ring-white/30'
                                  }`}
                                  style={{ backgroundColor: opt.hex }}
                                />
                              ))}
                            </div>
                          )}

                          {part.kind === 'pot' && (
                            <input
                              type="range"
                              min={0}
                              max={1023}
                              value={customPotValues[part.id] ?? 512}
                              onChange={(e) => onCustomPotChange(part.id, Number(e.target.value))}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Adjust potentiometer ${locLabel}`}
                              className="w-full h-1 accent-[#38BDF8] cursor-pointer"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {hasBuildUltrasonic && (
                <div className="pt-2 border-t border-white/10 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10.5px]">
                    <span className="text-[#E2E8F0]">HC-SR04 Target</span>
                    <span className="text-[#F97316] tabular-nums">{ultrasonicCm} cm</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={200}
                    value={ultrasonicCm}
                    onChange={(e) => onUltrasonicDistanceChange(Number(e.target.value))}
                    aria-label="Ultrasonic target distance"
                    className="w-full h-1.5 accent-[#F97316] cursor-pointer"
                  />
                </div>
              )}
            </>
          )}

          {/* AUTO-WIRE MODE ONLY: Active Board & Auto-Assembled Kit Inventory */}
          {workbenchMode === 'autowire' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[10px] text-[#94A3B8]">
                <span className="text-[#E2E8F0] font-semibold">{boardProfile.shortLabel}</span>
                {assemblyPlan.leds.map((l) => (
                  <span key={l.pin} className="text-[#FCD34D]">
                    · LED D{l.pin}
                  </span>
                ))}
                {assemblyPlan.rgb && (
                  <span className="text-[#C4B5FD]">
                    · RGB D{assemblyPlan.rgb.rPin}/{assemblyPlan.rgb.gPin}/{assemblyPlan.rgb.bPin}
                  </span>
                )}
                {assemblyPlan.buzzer && (
                  <span className="text-[#A78BFA]">· Buzzer D{assemblyPlan.buzzer.pin}</span>
                )}
                {assemblyPlan.servo && (
                  <span className="text-[#7DD3FC]">· Servo D{assemblyPlan.servo.pin}</span>
                )}
                {assemblyPlan.motor && (
                  <span className="text-[#F472B6]">
                    · Fan D{assemblyPlan.motor.dirPin}/D{assemblyPlan.motor.pwmPin}
                  </span>
                )}
                {assemblyPlan.lcd && <span className="text-[#4ADE80]">· 16×2 LCD</span>}
                {assemblyPlan.oled && <span className="text-[#38BDF8]">· OLED</span>}
                {assemblyPlan.sevenSeg && <span className="text-[#FCA5A5]">· 7-Seg</span>}
              </div>

              {assemblyPlan.button && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="font-mono text-[10.5px] text-[#E2E8F0]">
                    Button D{assemblyPlan.button.pin}
                  </span>
                  <button
                    type="button"
                    onPointerDown={() => onButtonChange(assemblyPlan.button!.pin, true)}
                    onPointerUp={() => onButtonChange(assemblyPlan.button!.pin, false)}
                    onPointerLeave={() => onButtonChange(assemblyPlan.button!.pin, false)}
                    className={`px-2.5 py-1 rounded-[5px] font-mono text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                      pressedButtons[assemblyPlan.button.pin]
                        ? 'bg-[#DC2626] border-[#FCA5A5] text-white'
                        : 'bg-white/8 border-white/15 text-[#E2E8F0] hover:bg-white/14'
                    }`}
                  >
                    {pressedButtons[assemblyPlan.button.pin] ? 'Pressed (HIGH)' : 'Hold to Press'}
                  </button>
                </div>
              )}

              {assemblyPlan.slideSwitch && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="font-mono text-[10.5px] text-[#E2E8F0]">
                    Slide Switch D{assemblyPlan.slideSwitch.pin}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleSlideSwitch(`pin:${assemblyPlan.slideSwitch!.pin}`)}
                    className={`px-2.5 py-1 rounded-[5px] font-mono text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                      slideSwitchStates[`pin:${assemblyPlan.slideSwitch.pin}`]
                        ? 'bg-[#0891B2] border-[#22D3EE] text-white'
                        : 'bg-white/8 border-white/15 text-[#E2E8F0]'
                    }`}
                  >
                    {slideSwitchStates[`pin:${assemblyPlan.slideSwitch.pin}`] ? 'ON (HIGH)' : 'OFF (LOW)'}
                  </button>
                </div>
              )}

              {assemblyPlan.pot && (
                <div className="pt-1 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10.5px]">
                    <span className="text-[#E2E8F0]">Pot {assemblyPlan.pot.analogPin}</span>
                    <span className="text-[#38BDF8] tabular-nums">
                      {analogValues[assemblyPlan.pot.analogPin] ?? 512}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1023}
                    value={analogValues[assemblyPlan.pot.analogPin] ?? 512}
                    onChange={(e) => onPotChange(assemblyPlan.pot!.analogPin, Number(e.target.value))}
                    aria-label={`Potentiometer ${assemblyPlan.pot.analogPin}`}
                    className="w-full h-1.5 accent-[#38BDF8] cursor-pointer"
                  />
                </div>
              )}

              {assemblyPlan.ultrasonic && (
                <div className="pt-1 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10.5px]">
                    <span className="text-[#E2E8F0]">HC-SR04 Target</span>
                    <span className="text-[#F97316] tabular-nums">{ultrasonicCm} cm</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={200}
                    value={ultrasonicCm}
                    onChange={(e) => onUltrasonicDistanceChange(Number(e.target.value))}
                    aria-label="Ultrasonic target distance"
                    className="w-full h-1.5 accent-[#F97316] cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {/* Shared Environment Sensor Sliders (Ambient Light LDR & DHT11 Climate) */}
          {showLdrSlider && (
            <div className="pt-2 border-t border-white/10 space-y-1">
              <div className="flex items-center justify-between font-mono text-[10.5px]">
                <span className="text-[#E2E8F0]">Ambient Light (LDR)</span>
                <span className="text-[#FBBF24] tabular-nums">{ambientLightPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={ambientLightPct}
                onChange={(e) => onAmbientLightChange(Number(e.target.value))}
                aria-label="Ambient light percentage for LDR"
                className="w-full h-1.5 accent-[#FBBF24] cursor-pointer"
              />
            </div>
          )}

          {showDhtSlider && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="text-[#E2E8F0]">DHT11 Temp</span>
                  <span className="text-[#38BDF8] tabular-nums">{dhtTempC}°C</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={dhtTempC}
                  onChange={(e) => onDhtTempChange(Number(e.target.value))}
                  aria-label="DHT11 temperature in Celsius"
                  className="w-full h-1.5 accent-[#38BDF8] cursor-pointer"
                />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="text-[#E2E8F0]">DHT11 Humidity</span>
                  <span className="text-[#22D3EE] tabular-nums">{dhtHumidityPct}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={90}
                  value={dhtHumidityPct}
                  onChange={(e) => onDhtHumidityChange(Number(e.target.value))}
                  aria-label="DHT11 humidity percentage"
                  className="w-full h-1.5 accent-[#22D3EE] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
