import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Blocks,
  Cable,
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileCode2,
  FlipHorizontal2,
  FolderOpen,
  Layers,
  MousePointer2,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Square,
  Trash2,
  Undo2,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  BOARD_PROFILES,
  type AnalogPinName,
  type BoardId,
  type PinSimulationState,
} from '../../arduino/types';
import type { CircuitAssemblyPlan } from './autoAssembler';
import type { CircuitChallenge } from './circuitChallenges';
import { LabGuideHud } from './LabGuideHud';
import {
  PartsTray,
  type CustomPartDragPayload,
  type CustomPlacedPart,
} from './PartsTray';
import { formatSocketShortLabel } from './socketRegistry';
import {
  LED_COLOR_OPTIONS,
  RESISTOR_OHM_OPTIONS,
  WIRE_COLOR_SWATCHES,
  type BuildSubMode,
  type BuildTool,
  type ElectricalNetSolveResult,
  type StudentPart,
  type StudentWire,
  type WorkbenchMode,
} from './studentCircuitTypes';

export interface ScopeHudProps {
  boardId: BoardId;
  onBoardChange?: (boardId: BoardId) => void;
  standaloneBuildMode?: boolean;
  workbenchMode: WorkbenchMode;
  onWorkbenchModeChange: (mode: WorkbenchMode) => void;
  buildTool: BuildTool;
  onBuildToolChange: (tool: BuildTool) => void;
  wireColor: string;
  onWireColorChange: (hex: string) => void;
  pendingWireStartSocketId: string | null;
  onCancelPendingWire: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onClearBuildBench: () => void;
  selectedPartId: string | null;
  onSelectPart: (id: string | null) => void;
  onFlipPartPolarity: (id: string) => void;
  onRotateResistor: (id: string) => void;
  onUpdateStudentPart: (id: string, patch: Partial<StudentPart>) => void;
  buildSubMode: BuildSubMode;
  onBuildSubModeChange: (sub: BuildSubMode) => void;
  activeChallengeId: string;
  onSelectChallenge: (id: string) => void;
  completedChallengeIds: string[];
  stepResults: boolean[];
  solveResult: ElectricalNetSolveResult;
  studentWires: StudentWire[];
  onLoadChallengeBlocks: (challenge: CircuitChallenge) => void;
  bbCols: number;
  minBbCols?: number;
  onBbColsChange: (cols: number) => void;
  isRunning: boolean;
  showAllKit: boolean;
  stepLabel: string;
  probeText: string | null;
  disconnectedCount: number;
  activePins: string[];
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
  pinStatesRef: React.MutableRefObject<Record<number, PinSimulationState>>;
  analogValuesRef: React.MutableRefObject<Record<AnalogPinName, number>>;
  isRunningRef: React.MutableRefObject<boolean>;
  savedCircuitName?: string;
  hasUnsavedChanges?: boolean;
  manualPinStates?: Record<number, { mode: 'digital' | 'pwm'; value: number }>;
  onManualPinChange?: (pin: number, next: { mode: 'digital' | 'pwm'; value: number }) => void;
  onSaveCircuit?: () => void;
  onOpenCircuitLibrary?: () => void;
  onOpenSchematic?: () => void;
  onOpenInBlocksCoder?: () => void;
  onBackToBlocks: () => void;
  onToggleRun: () => void;
  onStopReset: () => void;
  onResetRestart: () => void;
  onToggleAllKit: () => void;
  onResetCamera: () => void;
  onReconnectAllWires: () => void;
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

const MANUAL_TEST_PINS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const PWM_CAPABLE_PINS = new Set([3, 5, 6, 9, 10, 11]);

export function ScopeHud({
  boardId,
  onBoardChange,
  standaloneBuildMode = false,
  workbenchMode,
  onWorkbenchModeChange,
  buildTool,
  onBuildToolChange,
  wireColor,
  onWireColorChange,
  pendingWireStartSocketId,
  onCancelPendingWire,
  canUndo,
  onUndo,
  onClearBuildBench,
  selectedPartId,
  onSelectPart,
  onFlipPartPolarity,
  onRotateResistor,
  onUpdateStudentPart,
  buildSubMode,
  onBuildSubModeChange,
  activeChallengeId,
  onSelectChallenge,
  completedChallengeIds,
  stepResults,
  solveResult,
  studentWires,
  onLoadChallengeBlocks,
  bbCols,
  minBbCols,
  onBbColsChange,
  isRunning,
  showAllKit,
  stepLabel,
  probeText,
  disconnectedCount,
  activePins,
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
  customLedLit,
  customPressedButtons,
  customPotValues,
  pinStatesRef,
  analogValuesRef,
  isRunningRef,
  savedCircuitName,
  hasUnsavedChanges,
  manualPinStates,
  onManualPinChange,
  onSaveCircuit,
  onOpenCircuitLibrary,
  onOpenSchematic,
  onOpenInBlocksCoder,
  onBackToBlocks,
  onToggleRun,
  onStopReset,
  onResetRestart,
  onToggleAllKit,
  onResetCamera,
  onReconnectAllWires,
  onQuickAddCustomPart,
  onRemoveCustomPart,
  onClearCustomParts,
  onToggleCustomLed,
  onCustomButtonChange,
  onCustomPotChange,
  onButtonChange,
  onPotChange,
  onUltrasonicDistanceChange,
  onDragPayloadChange,
}: ScopeHudProps) {
  const [scopeOpen, setScopeOpen] = useState(true);
  const [pinTesterOpen, setPinTesterOpen] = useState(standaloneBuildMode);
  const [selectedPin, setSelectedPin] = useState<string>('13');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<number[]>(new Array(90).fill(0));
  const [voltageText, setVoltageText] = useState('0.0V');

  const boardProfile = BOARD_PROFILES[boardId] ?? BOARD_PROFILES['uno-hc05'];
  const maxV = boardProfile.logicVoltage;
  const channelList = activePins.length > 0 ? activePins : ['13', '12', '11', 'A0'];
  const effectivePin = channelList.includes(selectedPin) ? selectedPin : channelList[0];

  const selectedPart =
    workbenchMode === 'build' && selectedPartId
      ? customParts.find((p) => p.id === selectedPartId) ?? null
      : null;

  useEffect(() => {
    if (!scopeOpen) return;
    let timer = 0;
    let lastVoltageLabel = '';

    const sampleAndDraw = () => {
      let volts = 0;
      if (isRunningRef.current) {
        if (effectivePin.startsWith('A')) {
          const adc = analogValuesRef.current[effectivePin as AnalogPinName] ?? 0;
          volts = (adc / 1023) * maxV;
        } else {
          const num = parseInt(effectivePin, 10);
          const st = pinStatesRef.current[num];
          if (st) {
            if (st.mode === 'digital' || st.mode === 'input') {
              volts = st.value > 0 ? maxV : 0;
            } else if (st.mode === 'pwm') {
              volts = (st.value / 255) * maxV;
            } else if (st.mode === 'buzzer' && st.value > 0) {
              volts = maxV * 0.5 + maxV * 0.5 * Math.sin(performance.now() * 0.04);
            } else if (st.mode === 'servo') {
              volts = 0.5 + (st.value / 180) * (maxV - 1);
            }
          }
        }
      }

      const buf = historyRef.current;
      buf.push(volts);
      if (buf.length > 90) buf.shift();

      const nextText = `${volts.toFixed(1)}V`;
      if (nextText !== lastVoltageLabel) {
        lastVoltageLabel = nextText;
        setVoltageText(nextText);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          ctx.fillStyle = '#0D151C';
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 1;
          for (let x = 0; x <= w; x += w / 6) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
          }
          for (let y = 8; y <= h - 8; y += (h - 16) / 2) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          ctx.strokeStyle = '#22C55E';
          ctx.lineWidth = 2;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          const padY = 8;
          const usableH = h - padY * 2;
          for (let i = 0; i < buf.length; i++) {
            const x = (i / (buf.length - 1)) * w;
            const y = h - padY - (buf[i] / 5) * usableH;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      timer = window.setTimeout(sampleAndDraw, 55);
    };

    sampleAndDraw();
    return () => window.clearTimeout(timer);
  }, [scopeOpen, effectivePin, pinStatesRef, analogValuesRef, isRunningRef, maxV]);

  return (
    <>
      {/* Unified Top Floating Control Row */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
        {/* Left Cluster: Back / Mode Switch / Board Switcher */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {!standaloneBuildMode && (
            <button
              type="button"
              onClick={onBackToBlocks}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[7px] bg-[#0F172A] hover:bg-[#1E293B] border border-[#243447] text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Blocks</span>
            </button>
          )}

          {!standaloneBuildMode && (
            <div
              role="tablist"
              aria-label="3D Simulator Workbench Mode"
              className="inline-flex items-center p-0.5 h-8 rounded-[7px] bg-[#0B121D] border border-[#243447] shadow-sm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={workbenchMode === 'autowire'}
                onClick={() => onWorkbenchModeChange('autowire')}
                className={`inline-flex items-center gap-1.5 px-2.5 h-full rounded-[5px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  workbenchMode === 'autowire'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Auto-Wire</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workbenchMode === 'build'}
                onClick={() => onWorkbenchModeChange('build')}
                className={`inline-flex items-center gap-1.5 px-2.5 h-full rounded-[5px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  workbenchMode === 'build'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Build Mode</span>
              </button>
            </div>
          )}

          {/* Switchable 3D Board Selector */}
          {onBoardChange && (
            <div className="inline-flex items-center gap-1 px-2 h-8 rounded-[7px] bg-[#0F172A] border border-[#243447] shadow-sm">
              <Cpu className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              <select
                aria-label="Select 3D microcontroller board"
                value={boardId}
                onChange={(e) => onBoardChange(e.target.value as BoardId)}
                className="bg-transparent text-[11px] font-mono font-semibold text-[#E2E8F0] focus:outline-none cursor-pointer"
              >
                <option value="uno-hc05" className="bg-[#0F172A]">
                  Arduino UNO R4 WiFi (5V)
                </option>
                <option value="nano" className="bg-[#0F172A]">
                  Arduino UNO R4 Minima (5V)
                </option>
                <option value="esp32-ble" className="bg-[#0F172A]">
                  ESP32 DevKit (3.3V)
                </option>
              </select>
            </div>
          )}

          {workbenchMode === 'autowire' && (
            <div className="hidden xl:flex items-center gap-2 px-2.5 h-8 rounded-[7px] bg-[#0F172A] border border-[#243447] text-xs text-[#E2E8F0] shadow-sm">
              <span className="font-mono font-semibold text-white truncate max-w-[155px] tabular-nums">
                {stepLabel}
              </span>
            </div>
          )}
        </div>

        {/* Center Cluster (Build Mode Only): Tool Strip + Contextual Value Editor */}
        {workbenchMode === 'build' && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-1 px-1.5 min-h-8 py-1 rounded-[7px] bg-[#0F172A] border border-[#243447] shadow-sm">
            <button
              type="button"
              onClick={() => onBuildToolChange('select')}
              title="Select & Interact (V)"
              className={`inline-flex items-center gap-1 px-2 h-6 rounded-[5px] text-[11px] font-semibold transition-colors cursor-pointer ${
                buildTool === 'select'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-[#CBD5E1] hover:bg-white/8 hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Select</span>
            </button>

            <button
              type="button"
              onClick={() => onBuildToolChange('wire')}
              title="Draw Jumper Wire (W)"
              className={`inline-flex items-center gap-1 px-2 h-6 rounded-[5px] text-[11px] font-semibold transition-colors cursor-pointer ${
                buildTool === 'wire'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-[#CBD5E1] hover:bg-white/8 hover:text-white'
              }`}
            >
              <Cable className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Wire</span>
            </button>

            <button
              type="button"
              onClick={() => onBuildToolChange('delete')}
              title="Unplug Wire / Delete Part (X)"
              className={`inline-flex items-center gap-1 px-2 h-6 rounded-[5px] text-[11px] font-semibold transition-colors cursor-pointer ${
                buildTool === 'delete'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#CBD5E1] hover:bg-white/8 hover:text-white'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Unplug</span>
            </button>

            <div className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />

            <div className="flex items-center gap-1 px-0.5" role="group" aria-label="Wire insulation color">
              {WIRE_COLOR_SWATCHES.map((sw) => {
                const active = wireColor === sw.hex;
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => {
                      onWireColorChange(sw.hex);
                      if (buildTool !== 'wire') onBuildToolChange('wire');
                    }}
                    title={`Wire color: ${sw.name}`}
                    aria-label={`Wire color ${sw.name}`}
                    className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                      active ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>

            <div className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />

            {/* Contextual Component Value Editor & Orientation */}
            {selectedPart && (selectedPart.kind === 'led' || selectedPart.kind === 'buzzer') && (
              <button
                type="button"
                onClick={() => onFlipPartPolarity(selectedPart.id)}
                title="Flip polarity (+/-) (R)"
                className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] bg-[#162333] hover:bg-[#1E3247] text-[10.5px] font-semibold text-[#7DD3FC] cursor-pointer"
              >
                <FlipHorizontal2 className="w-3 h-3" />
                <span>Flip +/-</span>
              </button>
            )}
            {selectedPart && selectedPart.kind === 'led' && (
              <div className="flex items-center gap-1 px-1">
                {LED_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    title={`LED Color: ${opt.label}`}
                    onClick={() => onUpdateStudentPart(selectedPart.id, { colorName: opt.value })}
                    className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                      (selectedPart.colorName ?? 'red') === opt.value
                        ? 'ring-2 ring-white'
                        : 'ring-1 ring-white/30'
                    }`}
                    style={{ backgroundColor: opt.hex }}
                  />
                ))}
              </div>
            )}
            {selectedPart && selectedPart.kind === 'resistor' && (
              <>
                <button
                  type="button"
                  onClick={() => onRotateResistor(selectedPart.id)}
                  title="Rotate resistor 90° (R)"
                  className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] bg-[#162333] hover:bg-[#1E3247] text-[10.5px] font-semibold text-[#7DD3FC] cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Rotate</span>
                </button>
                <select
                  aria-label="Resistor Ohms value"
                  value={selectedPart.resistorOhms ?? 220}
                  onChange={(e) =>
                    onUpdateStudentPart(selectedPart.id, {
                      resistorOhms: Number(e.target.value) as StudentPart['resistorOhms'],
                    })
                  }
                  className="h-6 px-1.5 rounded-[5px] bg-[#162333] border border-[#38BDF8]/40 font-mono text-[10px] font-semibold text-[#7DD3FC] focus:outline-none cursor-pointer"
                >
                  {RESISTOR_OHM_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#0F172A]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </>
            )}

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo last circuit edit (Ctrl+Z)"
              aria-label="Undo last circuit edit"
              className={`inline-flex items-center justify-center w-6 h-6 rounded-[5px] transition-colors ${
                canUndo
                  ? 'text-[#E2E8F0] hover:bg-white/10 cursor-pointer'
                  : 'text-[#475569] cursor-not-allowed'
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClearBuildBench}
              title="Clear all parts and wires on breadboard"
              aria-label="Clear breadboard"
              className="inline-flex items-center justify-center w-6 h-6 rounded-[5px] text-[#94A3B8] hover:text-[#FCA5A5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            {/* Save & Load Build Mode Circuits */}
            {onSaveCircuit && (
              <>
                <div className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={onSaveCircuit}
                  title={savedCircuitName ? `Save "${savedCircuitName}"` : 'Save Circuit'}
                  className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] bg-[#0284C7] hover:bg-[#0369A1] text-[10.5px] font-semibold text-white cursor-pointer"
                >
                  <Save className="w-3 h-3" />
                  <span>{hasUnsavedChanges ? 'Save*' : 'Save'}</span>
                </button>
              </>
            )}
            {onOpenCircuitLibrary && (
              <button
                type="button"
                onClick={onOpenCircuitLibrary}
                title="Open Saved Circuits / Export JSON"
                className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] bg-white/8 hover:bg-white/14 text-[10.5px] font-semibold text-[#E2E8F0] cursor-pointer"
              >
                <FolderOpen className="w-3 h-3 text-[#38BDF8]" />
                <span className="hidden md:inline">Circuits</span>
              </button>
            )}
          </div>
        )}

        {/* Right Cluster: 2D Schematic / Open in Blocks Coder / Play / Stop / Reset / Cam */}
        <div className="pointer-events-auto flex items-center gap-1 p-1 h-8 rounded-[7px] bg-[#0F172A] border border-[#243447] shadow-sm">
          {onOpenSchematic && (
            <button
              type="button"
              onClick={onOpenSchematic}
              title="View 2D Circuit Schematic Diagram"
              className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] bg-white/6 hover:bg-white/14 text-[11px] font-semibold text-[#E2E8F0] cursor-pointer whitespace-nowrap"
            >
              <FileCode2 className="w-3 h-3 text-[#38BDF8]" />
              <span className="hidden lg:inline">2D Schematic</span>
            </button>
          )}

          {standaloneBuildMode && onOpenInBlocksCoder && (
            <button
              type="button"
              onClick={onOpenInBlocksCoder}
              title="Program this circuit in Blocks Coder"
              className="inline-flex items-center gap-1 px-2.5 h-6 rounded-[5px] bg-[#7C3AED] hover:bg-[#6D28D9] text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Blocks className="w-3 h-3" />
              <span className="hidden sm:inline">Open in Coder</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleRun}
            title={isRunning ? 'Power Off / Pause' : 'Power On / Play'}
            aria-label={isRunning ? 'Pause simulation' : 'Play simulation'}
            className={`inline-flex items-center gap-1 px-2.5 h-6 rounded-[5px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isRunning
                ? 'bg-[#22C55E]/20 text-[#4ADE80] hover:bg-[#22C55E]/30'
                : 'bg-[#22C55E] text-[#052E16] hover:bg-[#4ADE80]'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            <span className="hidden sm:inline">
              {standaloneBuildMode
                ? isRunning
                  ? `${maxV}V ON`
                  : `Power ${maxV}V`
                : isRunning
                  ? 'Running'
                  : 'Play'}
            </span>
          </button>

          {!standaloneBuildMode && (
            <>
              <button
                type="button"
                onClick={onStopReset}
                title="Stop simulation"
                aria-label="Stop simulation"
                className="inline-flex items-center justify-center w-6 h-6 rounded-[5px] bg-white/6 hover:bg-white/14 text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>

              <button
                type="button"
                onClick={onResetRestart}
                title="Reset & restart sketch"
                aria-label="Reset & restart sketch"
                className="inline-flex items-center justify-center w-6 h-6 rounded-[5px] bg-white/6 hover:bg-white/14 text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {workbenchMode === 'autowire' && (
            <>
              <div className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={onToggleAllKit}
                title={showAllKit ? 'Show active Blockly components only' : 'Show full starter hardware kit'}
                className={`inline-flex items-center gap-1 px-2 h-6 rounded-[5px] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  showAllKit
                    ? 'bg-[#0284C7]/35 text-[#7DD3FC] border border-[#38BDF8]/40'
                    : 'bg-white/6 text-[#E2E8F0] hover:bg-white/14 border border-white/10'
                }`}
              >
                <Layers className="w-3 h-3 text-[#38BDF8]" />
                <span>{showAllKit ? 'All Kit' : 'Full Kit'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onResetCamera}
            title="Reset 3D camera angle"
            className="inline-flex items-center gap-1 px-2 h-6 rounded-[5px] bg-white/6 hover:bg-white/14 text-[11px] font-semibold text-[#E2E8F0] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3 h-3 text-[#38BDF8]" />
            <span className="hidden md:inline">Cam</span>
          </button>
        </div>
      </div>

      {/* Auto-Wire Mode Wire Probe / Unplugged Banner */}
      {workbenchMode === 'autowire' && (probeText || disconnectedCount > 0) && (
        <div className="pointer-events-auto absolute top-[50px] left-3 z-10 flex items-center gap-2.5 px-3 py-1.5 rounded-[7px] bg-[#0F172A] border border-[#38BDF8]/50 text-[11px] font-mono text-[#E2E8F0] shadow-sm">
          {probeText ? (
            <span>{probeText}</span>
          ) : (
            <span className="text-[#FCA5A5]">
              {disconnectedCount} open {disconnectedCount === 1 ? 'wire' : 'wires'}
            </span>
          )}
          {disconnectedCount > 0 && (
            <button
              type="button"
              onClick={onReconnectAllWires}
              className="text-[#38BDF8] hover:text-white underline cursor-pointer whitespace-nowrap"
            >
              Replug All
            </button>
          )}
        </div>
      )}

      {/* Build Mode Active Wire Anchor Banner */}
      {workbenchMode === 'build' && pendingWireStartSocketId && (
        <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-1.5 rounded-[7px] bg-[#0F172A] border border-[#38BDF8] text-[11px] font-mono text-white shadow-md">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: wireColor }}
            aria-hidden="true"
          />
          <span>
            Wiring from{' '}
            <strong className="text-[#7DD3FC]">
              {formatSocketShortLabel(pendingWireStartSocketId)}
            </strong>{' '}
            — click destination socket
          </span>
          <button
            type="button"
            onClick={onCancelPendingWire}
            className="text-[#94A3B8] hover:text-white underline cursor-pointer"
          >
            Esc
          </button>
        </div>
      )}

      {/* Build Mode Guided Challenges + Free Sandbox + Safety Diagnostics */}
      {workbenchMode === 'build' && (
        <LabGuideHud
          buildSubMode={buildSubMode}
          onBuildSubModeChange={onBuildSubModeChange}
          activeChallengeId={activeChallengeId}
          onSelectChallenge={onSelectChallenge}
          completedChallengeIds={completedChallengeIds}
          stepResults={stepResults}
          solveResult={solveResult}
          studentParts={customParts}
          studentWires={studentWires}
          onLoadChallengeBlocks={onLoadChallengeBlocks}
        />
      )}

      {/* Bottom-Left: Mode-Isolated Parts Tray / Auto-Wire Hardware Panel */}
      <PartsTray
        boardId={boardId}
        workbenchMode={workbenchMode}
        bbCols={bbCols}
        minBbCols={minBbCols}
        onBbColsChange={onBbColsChange}
        assemblyPlan={assemblyPlan}
        pressedButtons={pressedButtons}
        analogValues={analogValues}
        ultrasonicCm={ultrasonicCm}
        ambientLightPct={ambientLightPct}
        onAmbientLightChange={onAmbientLightChange}
        dhtTempC={dhtTempC}
        onDhtTempChange={onDhtTempChange}
        dhtHumidityPct={dhtHumidityPct}
        onDhtHumidityChange={onDhtHumidityChange}
        slideSwitchStates={slideSwitchStates}
        onToggleSlideSwitch={onToggleSlideSwitch}
        customParts={customParts}
        customLedLit={customLedLit}
        customPressedButtons={customPressedButtons}
        customPotValues={customPotValues}
        selectedPartId={selectedPartId}
        solveResult={solveResult}
        onSelectPart={onSelectPart}
        onFlipPartPolarity={onFlipPartPolarity}
        onRotateResistor={onRotateResistor}
        onUpdateStudentPart={onUpdateStudentPart}
        onQuickAddCustomPart={onQuickAddCustomPart}
        onRemoveCustomPart={onRemoveCustomPart}
        onClearCustomParts={onClearCustomParts}
        onToggleCustomLed={onToggleCustomLed}
        onCustomButtonChange={onCustomButtonChange}
        onCustomPotChange={onCustomPotChange}
        onButtonChange={onButtonChange}
        onPotChange={onPotChange}
        onUltrasonicDistanceChange={onUltrasonicDistanceChange}
        onDragPayloadChange={onDragPayloadChange}
      />

      {/* Bottom-Right Stack: Manual Pin Tester (Standalone Mode) + Live Pin Scope */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col items-end gap-2">
        {standaloneBuildMode && manualPinStates && onManualPinChange && (
          <div className="w-[236px] rounded-[8px] bg-[#0F172A] border border-[#243447] shadow-md overflow-hidden">
            <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#243447] bg-[#131C28]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E2E8F0]">
                <Zap className="w-3.5 h-3.5 text-[#FBBF24]" />
                <span>Manual Pin Tester</span>
              </div>
              <button
                type="button"
                onClick={() => setPinTesterOpen((v) => !v)}
                aria-label={pinTesterOpen ? 'Collapse Pin Tester' : 'Expand Pin Tester'}
                className="p-0.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                {pinTesterOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            {pinTesterOpen && (
              <div className="p-2 space-y-1.5 max-h-[210px] overflow-y-auto">
                <div className="grid grid-cols-4 gap-1">
                  {MANUAL_TEST_PINS.map((pin) => {
                    const st = manualPinStates[pin] ?? { mode: 'digital', value: 0 };
                    const isHigh = st.value > 0;
                    return (
                      <button
                        key={pin}
                        type="button"
                        onClick={() =>
                          onManualPinChange(pin, {
                            mode: 'digital',
                            value: isHigh ? 0 : 1,
                          })
                        }
                        className={`px-1 py-1 rounded-[4px] font-mono text-[10px] font-bold border transition-colors cursor-pointer ${
                          isHigh
                            ? 'bg-[#22C55E] border-[#4ADE80] text-[#052E16]'
                            : 'bg-[#16202E] border-[#243447] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        D{pin}
                      </button>
                    );
                  })}
                </div>
                <div className="pt-1 border-t border-white/10 space-y-1">
                  <div className="font-mono text-[9.5px] text-[#94A3B8]">PWM Quick Dimmer (D9)</div>
                  <input
                    type="range"
                    min={0}
                    max={255}
                    value={
                      manualPinStates[9]?.mode === 'pwm'
                        ? manualPinStates[9].value
                        : manualPinStates[9]?.value
                          ? 255
                          : 0
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (PWM_CAPABLE_PINS.has(9)) {
                        onManualPinChange(9, { mode: 'pwm', value: val });
                      }
                    }}
                    aria-label="PWM dimmer for pin D9"
                    className="w-full h-1.5 accent-[#38BDF8] cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="w-[212px] rounded-[8px] bg-[#0F172A] border border-[#243447] shadow-md overflow-hidden">
          <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#243447] bg-[#131C28]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-[#E2E8F0]">Scope</span>
              <select
                aria-label="Scope pin channel"
                value={effectivePin}
                onChange={(e) => setSelectedPin(e.target.value)}
                className="bg-[#0B121D] border border-[#243447] rounded-[4px] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#4ADE80] focus:outline-none cursor-pointer"
              >
                {channelList.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch.startsWith('A') ? ch : `D${ch}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono text-[10.5px] font-bold text-[#4ADE80] tabular-nums">
                {voltageText}
              </span>
              <button
                type="button"
                onClick={() => setScopeOpen((v) => !v)}
                aria-label={scopeOpen ? 'Collapse Scope' : 'Expand Scope'}
                className="p-0.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                {scopeOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {scopeOpen && (
            <div className="p-2">
              <canvas
                ref={canvasRef}
                width={196}
                height={76}
                className="w-full h-[76px] rounded-[4px] block border border-white/8"
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
