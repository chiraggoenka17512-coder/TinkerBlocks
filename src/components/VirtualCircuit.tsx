import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Square, Layers } from 'lucide-react';
import type {
  AnalogPinName,
  BooleanExpr,
  NumericExpr,
  PinSimulationState,
  ProgramAst,
  StatementNode,
} from '../arduino/types';
import { soundEffects } from '../utils/soundEffects';
import {
  WokwiArduinoUno,
  WokwiBuzzer,
  WokwiHcSr04,
  WokwiLed,
  WokwiPotentiometer,
  WokwiPushbutton,
  WokwiRgbLed,
  WokwiServo,
} from './WokwiParts';

export interface SerialLogEntry {
  id: number;
  time: string;
  direction: 'TX' | 'RX' | 'SIM';
  text: string;
}

interface VirtualCircuitProps {
  ast: ProgramAst;
  onSerialLog: (direction: 'TX' | 'RX' | 'SIM', text: string) => void;
}

interface RgbVisualState {
  active: boolean;
  rPin: number;
  gPin: number;
  bPin: number;
  colorHex: string;
  r: number;
  g: number;
  b: number;
}

interface MotorVisualState {
  active: boolean;
  dirPin: number;
  pwmPin: number;
  direction: 'FORWARD' | 'BACKWARD';
  speed: number;
}

interface Point {
  x: number;
  y: number;
}

interface WireSpec {
  id: string;
  from: Point;
  to: Point;
  color: string;
  route: 'top-right' | 'direct-down' | 'breadboard' | 'dock-to-bb';
  lane?: number;
}

const DIGITAL_PIN_LIST = [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

// Unified 300px-wide Hardware Stage coordinates (1:1 CSS pixels with Wokwi SVGs)
const STAGE_WIDTH = 300;
const UNO_X = 12;
const UNO_Y = 18;

const BB_X = 10;
const BB_Y = 238;
const BB_W = 280;
const BB_H = 166;

const holeX = (col: number) => BB_X + 20 + col * 10; // col 0..24 -> x 30..270
const BB_TOP_VCC_Y = BB_Y + 14; // 252
const BB_TOP_GND_Y = BB_Y + 24; // 262
const BB_ROW_Y = {
  a: BB_Y + 42, // 280
  b: BB_Y + 51, // 289
  c: BB_Y + 60, // 298
  d: BB_Y + 69, // 307
  e: BB_Y + 78, // 316
  f: BB_Y + 98, // 336
  g: BB_Y + 107, // 345
  h: BB_Y + 116, // 354
  i: BB_Y + 125, // 363
  j: BB_Y + 134, // 372
};
const BB_BOT_GND_Y = BB_Y + 148; // 386
const BB_BOT_VCC_Y = BB_Y + 157; // 395

// Exact pinInfo offsets from @wokwi/elements ArduinoUnoElement
const UNO_PIN_OFFSETS: Record<string, Point & { side: 'top' | 'bottom' }> = {
  GND_TOP: { x: 115.5, y: 9, side: 'top' },
  '13': { x: 125, y: 9, side: 'top' },
  '12': { x: 134.5, y: 9, side: 'top' },
  '11': { x: 144, y: 9, side: 'top' },
  '10': { x: 153.5, y: 9, side: 'top' },
  '9': { x: 163, y: 9, side: 'top' },
  '8': { x: 173, y: 9, side: 'top' },
  '7': { x: 189, y: 9, side: 'top' },
  '6': { x: 198.5, y: 9, side: 'top' },
  '5': { x: 208, y: 9, side: 'top' },
  '4': { x: 217.5, y: 9, side: 'top' },
  '3': { x: 227, y: 9, side: 'top' },
  '2': { x: 236.5, y: 9, side: 'top' },
  '5V': { x: 160, y: 191.5, side: 'bottom' },
  GND_BOT: { x: 169.5, y: 191.5, side: 'bottom' },
  GND_BOT2: { x: 179, y: 191.5, side: 'bottom' },
  A0: { x: 208, y: 191.5, side: 'bottom' },
  A1: { x: 217.5, y: 191.5, side: 'bottom' },
  A2: { x: 227, y: 191.5, side: 'bottom' },
  A3: { x: 236.5, y: 191.5, side: 'bottom' },
  A4: { x: 246, y: 191.5, side: 'bottom' },
  A5: { x: 255.5, y: 191.5, side: 'bottom' },
};

function getUnoPinPoint(pinKey: string): Point & { side: 'top' | 'bottom' } {
  const offset = UNO_PIN_OFFSETS[pinKey] ?? UNO_PIN_OFFSETS['13'];
  return {
    x: UNO_X + offset.x,
    y: UNO_Y + offset.y,
    side: offset.side,
  };
}

const SIGNAL_PALETTE = [
  '#0284C7',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#F97316',
];

function getSignalColor(pin: number | string): string {
  if (typeof pin === 'string') {
    const idx = parseInt(pin.replace('A', ''), 10) || 0;
    return ['#F97316', '#0284C7', '#10B981', '#8B5CF6', '#EC4899', '#06B6D4'][idx % 6];
  }
  if (pin === 13) return '#EF4444';
  if (pin === 12) return '#F59E0B';
  if (pin === 11) return '#10B981';
  return SIGNAL_PALETTE[pin % SIGNAL_PALETTE.length];
}

function getLedColorForPin(pin: number): string {
  if (pin === 13) return 'red';
  if (pin === 12) return 'yellow';
  if (pin === 11) return 'green';
  if (pin === 10 || pin === 6) return 'blue';
  if (pin === 9 || pin === 5) return 'orange';
  return 'red';
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 0, g: 229, b: 255 };
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return { r, g, b };
}

function buildWirePath(wire: WireSpec): string {
  const { from, to, route, lane = 0 } = wire;
  if (route === 'direct-down') {
    const dy = Math.max(18, Math.abs(to.y - from.y) * 0.48);
    return `M ${from.x} ${from.y} C ${from.x} ${from.y + dy}, ${to.x} ${to.y - dy}, ${to.x} ${to.y}`;
  }

  if (route === 'top-right') {
    const highwayX = 289 + (lane % 5) * 2.1;
    const apexY = Math.max(4, 15 - (lane % 4) * 2.5);
    const midY = (from.y + to.y) / 2;
    return [
      `M ${from.x} ${from.y}`,
      `C ${from.x} ${apexY}, ${highwayX} ${apexY}, ${highwayX} ${Math.min(midY, 130)}`,
      `C ${highwayX} ${Math.max(to.y - 24, 190)}, ${to.x + 22} ${to.y - 26}, ${to.x} ${to.y}`,
    ].join(' ');
  }

  if (route === 'dock-to-bb') {
    const dy = Math.max(14, Math.abs(from.y - to.y) * 0.45);
    return `M ${from.x} ${from.y} C ${from.x} ${from.y - dy}, ${to.x} ${to.y + dy}, ${to.x} ${to.y}`;
  }

  // breadboard internal short jumper
  const midX = (from.x + to.x) / 2;
  const curve = Math.abs(from.x - to.x) < 4 ? 10 : 0;
  const midY = (from.y + to.y) / 2;
  return `M ${from.x} ${from.y} Q ${midX + curve} ${midY}, ${to.x} ${to.y}`;
}

export function VirtualCircuit({ ast, onSerialLog }: VirtualCircuitProps) {
  const [isRunning, setIsRunning] = useState(true);
  const [showAllParts, setShowAllParts] = useState(false);
  const [ultrasonicCm, setUltrasonicCm] = useState(35);
  const [pinStates, setPinStates] = useState<Record<number, PinSimulationState>>({});
  const [stepLabel, setStepLabel] = useState('Ready');

  // Interactive Pushbuttons
  const [pressedButtons, setPressedButtons] = useState<Record<number, boolean>>({});
  const pressedButtonsRef = useRef(pressedButtons);
  pressedButtonsRef.current = pressedButtons;

  // Interactive Draggable Potentiometers (A0-A5)
  const [analogValues, setAnalogValues] = useState<Record<AnalogPinName, number>>({
    A0: 512,
    A1: 256,
    A2: 768,
    A3: 0,
    A4: 512,
    A5: 1023,
  });
  const analogValuesRef = useRef(analogValues);
  analogValuesRef.current = analogValues;

  // Piezo Buzzer Active Visual State
  const [buzzerState, setBuzzerState] = useState<{ active: boolean; freq: number }>({
    active: false,
    freq: 523,
  });

  // RGB LED & DC Motor Visual States
  const [rgbState, setRgbState] = useState<RgbVisualState>({
    active: false,
    rPin: 9,
    gPin: 10,
    bPin: 11,
    colorHex: '#000000',
    r: 0,
    g: 0,
    b: 0,
  });

  const [motorState, setMotorState] = useState<MotorVisualState>({
    active: false,
    dirPin: 4,
    pwmPin: 5,
    direction: 'FORWARD',
    speed: 0,
  });

  const [motorAngle, setMotorAngle] = useState(0);
  useEffect(() => {
    if (!isRunning || !motorState.active || motorState.speed <= 0) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const degPerSec = (motorState.speed / 255) * 540;
      const dir = motorState.direction === 'FORWARD' ? 1 : -1;
      setMotorAngle((prev) => (prev + dir * degPerSec * dt) % 360);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isRunning, motorState.active, motorState.speed, motorState.direction]);

  const varsRef = useRef<Map<string, number>>(new Map());
  const [txFlash, setTxFlash] = useState(false);

  const onSerialLogRef = useRef(onSerialLog);
  onSerialLogRef.current = onSerialLog;

  const runningRef = useRef(isRunning);
  runningRef.current = isRunning;

  const ultrasonicRef = useRef(ultrasonicCm);
  ultrasonicRef.current = ultrasonicCm;

  const runTokenRef = useRef(0);

  const emitSerial = useCallback((direction: 'TX' | 'RX' | 'SIM', text: string) => {
    onSerialLogRef.current(direction, text);
    if (direction === 'TX') {
      setTxFlash(true);
      window.setTimeout(() => setTxFlash(false), 140);
    }
  }, []);

  const resetPins = useCallback(() => {
    soundEffects.stopContinuousTone();
    varsRef.current.clear();
    const initial: Record<number, PinSimulationState> = {};
    for (const p of DIGITAL_PIN_LIST) {
      initial[p] = { mode: 'idle', value: 0 };
    }
    setPinStates(initial);
    setBuzzerState((prev) => ({ ...prev, active: false }));
    setRgbState((prev) => ({ ...prev, active: false, r: 0, g: 0, b: 0, colorHex: '#000000' }));
    setMotorState((prev) => ({ ...prev, active: false, speed: 0 }));
    setStepLabel('Reset');
  }, []);

  useEffect(() => {
    return () => {
      soundEffects.stopContinuousTone();
    };
  }, []);

  useEffect(() => {
    const token = ++runTokenRef.current;
    resetPins();

    if (!isRunning) {
      setStepLabel('Paused');
      return;
    }

    const cancelled = () => runTokenRef.current !== token || !runningRef.current;

    const sleepInterruptible = async (ms: number) => {
      const clampedMs = Math.max(20, Math.min(30000, ms));
      const slice = 40;
      let elapsed = 0;
      while (elapsed < clampedMs) {
        if (cancelled()) return;
        await new Promise((r) => setTimeout(r, Math.min(slice, clampedMs - elapsed)));
        elapsed += slice;
      }
    };

    const evalNumeric = (expr: NumericExpr): number => {
      switch (expr.kind) {
        case 'ultrasonic':
          return ultrasonicRef.current;
        case 'analog_read':
          return analogValuesRef.current[expr.pin] ?? 0;
        case 'map_range': {
          const val = evalNumeric(expr.value);
          const inSpan = expr.fromHigh - expr.fromLow;
          if (inSpan === 0) return expr.toLow;
          return Math.round(
            ((val - expr.fromLow) * (expr.toHigh - expr.toLow)) / inSpan + expr.toLow,
          );
        }
        case 'math_op': {
          const left = evalNumeric(expr.left);
          const right = evalNumeric(expr.right);
          switch (expr.op) {
            case 'ADD':
              return left + right;
            case 'SUB':
              return left - right;
            case 'MUL':
              return left * right;
            case 'DIV':
              return right === 0 ? 0 : Math.round(left / right);
          }
          break;
        }
        case 'random': {
          const min = Math.ceil(evalNumeric(expr.min));
          const max = Math.floor(evalNumeric(expr.max));
          const lo = Math.min(min, max);
          const hi = Math.max(min, max);
          return Math.floor(Math.random() * (hi - lo + 1)) + lo;
        }
        case 'var_get':
          return varsRef.current.get(expr.name) ?? 0;
        case 'number':
        default:
          return expr.value;
      }
      return 0;
    };

    const evalBool = (expr: BooleanExpr): boolean => {
      switch (expr.kind) {
        case 'boolean':
          return expr.value;
        case 'button_pressed':
          return Boolean(pressedButtonsRef.current[expr.pin]);
        case 'logic_not':
          return !evalBool(expr.operand);
        case 'logic_op': {
          const left = evalBool(expr.left);
          if (expr.op === 'AND') return left && evalBool(expr.right);
          return left || evalBool(expr.right);
        }
        case 'compare': {
          const left = evalNumeric(expr.left);
          const right = evalNumeric(expr.right);
          switch (expr.op) {
            case 'LT':
              return left < right;
            case 'LTE':
              return left <= right;
            case 'GT':
              return left > right;
            case 'GTE':
              return left >= right;
            case 'EQ':
              return left === right;
            case 'NEQ':
              return left !== right;
          }
        }
      }
    };

    const execStatements = async (stmts: StatementNode[]) => {
      for (const stmt of stmts) {
        if (cancelled()) return;

        switch (stmt.kind) {
          case 'led_digital': {
            const val = stmt.state === 'HIGH' ? 1 : 0;
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'digital', value: val },
            }));
            setStepLabel(`D${stmt.pin} -> ${stmt.state}`);
            break;
          }

          case 'pwm_write': {
            const val = Math.max(0, Math.min(255, Math.round(evalNumeric(stmt.value))));
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'pwm', value: val },
            }));
            setStepLabel(`PWM D${stmt.pin} = ${val}`);
            break;
          }

          case 'rgb_led': {
            const { r, g, b } = parseHexRgb(stmt.colorHex);
            const lit = r > 0 || g > 0 || b > 0;
            setRgbState({
              active: lit,
              rPin: stmt.rPin,
              gPin: stmt.gPin,
              bPin: stmt.bPin,
              colorHex: stmt.colorHex,
              r,
              g,
              b,
            });
            setPinStates((prev) => ({
              ...prev,
              [stmt.rPin]: { mode: 'pwm', value: r },
              [stmt.gPin]: { mode: 'pwm', value: g },
              [stmt.bPin]: { mode: 'pwm', value: b },
            }));
            setStepLabel(`RGB ${stmt.colorHex}`);
            break;
          }

          case 'dc_motor': {
            const spd = Math.max(0, Math.min(255, Math.round(evalNumeric(stmt.speed))));
            setMotorState({
              active: spd > 0,
              dirPin: stmt.dirPin,
              pwmPin: stmt.pwmPin,
              direction: stmt.direction,
              speed: spd,
            });
            setPinStates((prev) => ({
              ...prev,
              [stmt.dirPin]: { mode: 'digital', value: stmt.direction === 'FORWARD' ? 1 : 0 },
              [stmt.pwmPin]: { mode: 'pwm', value: spd },
            }));
            setStepLabel(`Motor ${stmt.direction} ${spd}`);
            break;
          }

          case 'servo_move': {
            const angle = Math.max(0, Math.min(180, Math.round(evalNumeric(stmt.angle))));
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'servo', value: angle },
            }));
            setStepLabel(`Servo D${stmt.pin} -> ${angle}°`);
            break;
          }

          case 'buzzer_tone': {
            const freq = Math.max(80, Math.min(4000, Math.round(evalNumeric(stmt.frequency))));
            setBuzzerState({ active: true, freq });
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'buzzer', value: freq },
            }));

            if (stmt.durationSec === null) {
              setStepLabel(`Tone ${freq} Hz`);
              soundEffects.startContinuousTone(freq);
            } else {
              const dur = Math.max(0.05, Math.min(2.5, evalNumeric(stmt.durationSec)));
              setStepLabel(`Note ${freq} Hz (${dur}s)`);
              soundEffects.stopContinuousTone();
              soundEffects.playBuzzerTone(freq, dur);
              await sleepInterruptible(dur * 1000);
              setBuzzerState((prev) => ({ ...prev, active: false }));
            }
            break;
          }

          case 'buzzer_stop': {
            soundEffects.stopContinuousTone();
            setBuzzerState((prev) => ({ ...prev, active: false }));
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'idle', value: 0 },
            }));
            setStepLabel(`noTone D${stmt.pin}`);
            break;
          }

          case 'var_set': {
            const val = Math.round(evalNumeric(stmt.value));
            varsRef.current.set(stmt.name, val);
            setStepLabel(`${stmt.name} = ${val}`);
            break;
          }

          case 'var_change': {
            const cur = varsRef.current.get(stmt.name) ?? 0;
            const next = Math.round(cur + evalNumeric(exprSafeDelta(stmt.delta)));
            varsRef.current.set(stmt.name, next);
            setStepLabel(`${stmt.name} = ${next}`);
            break;
          }

          case 'serial_print': {
            const val = evalNumeric(stmt.value);
            emitSerial('TX', `${stmt.label}: ${val}`);
            setStepLabel(`Serial: ${val}`);
            break;
          }

          case 'wait_sec': {
            const secs = Math.max(0.04, evalNumeric(stmt.seconds));
            setStepLabel(`Wait ${secs}s`);
            await sleepInterruptible(secs * 1000);
            break;
          }

          case 'repeat': {
            const times = Math.max(0, Math.min(100, Math.round(evalNumeric(stmt.times))));
            for (let i = 0; i < times; i++) {
              if (cancelled()) return;
              await execStatements(stmt.body);
            }
            break;
          }

          case 'if_else': {
            const result = evalBool(stmt.condition);
            setStepLabel(result ? 'If -> Then' : 'If -> Else');
            await execStatements(result ? stmt.thenBody : stmt.elseBody);
            break;
          }
        }
      }
    };

    function exprSafeDelta(delta: NumericExpr): NumericExpr {
      return delta;
    }

    const runLoop = async () => {
      if (ast.setupStatements.length > 0) {
        await execStatements(ast.setupStatements);
      }

      if (ast.loopStatements.length === 0) {
        setStepLabel(ast.setupStatements.length === 0 ? 'Add loop blocks' : 'Setup done');
        return;
      }

      while (!cancelled()) {
        await execStatements(ast.loopStatements);
        await sleepInterruptible(45);
      }
    };

    void runLoop();

    return () => {
      runTokenRef.current++;
      soundEffects.stopContinuousTone();
    };
  }, [ast, isRunning, resetPins, emitSerial]);

  // Compute active components & breadboard pin wiring from AST
  const circuitLayout = useMemo(() => {
    const dedicatedSet = new Set<number>([
      ...ast.servoPins,
      ...ast.buzzerPins,
      ...ast.buttonPins,
      ...ast.rgbConfigs.flatMap((c) => [c.rPin, c.gPin, c.bPin]),
      ...ast.motorConfigs.flatMap((m) => [m.dirPin, m.pwmPin]),
      ...ast.ultrasonicPairs.flatMap((p) => [p.trigPin, p.echoPin]),
    ]);

    const rawLedPins = Array.from(new Set([...ast.digitalOutputPins, ...ast.pwmPins])).filter(
      (p) => !dedicatedSet.has(p),
    );

    const hasAnyActivePart =
      rawLedPins.length > 0 ||
      ast.buttonPins.length > 0 ||
      ast.analogPins.length > 0 ||
      ast.buzzerPins.length > 0 ||
      ast.rgbConfigs.length > 0 ||
      ast.servoPins.length > 0 ||
      ast.ultrasonicPairs.length > 0 ||
      ast.motorConfigs.length > 0;

    const ledPins = showAllParts
      ? Array.from(new Set([...rawLedPins, 13, 12, 11])).slice(0, 4)
      : rawLedPins.length > 0
        ? rawLedPins.slice(0, 5)
        : !hasAnyActivePart
          ? [13]
          : [];

    const rgbConfig =
      ast.rgbConfigs[0] ?? (showAllParts ? { rPin: 9, gPin: 10, bPin: 11 } : null);
    const buttonPin = ast.buttonPins[0] ?? (showAllParts ? 2 : null);
    const analogPin: AnalogPinName | null = ast.analogPins[0] ?? (showAllParts ? 'A0' : null);
    const buzzerPin = ast.buzzerPins[0] ?? (showAllParts ? 8 : null);
    const servoPin = ast.servoPins[0] ?? (showAllParts ? 9 : null);
    const ultrasonicPair =
      ast.ultrasonicPairs[0] ?? (showAllParts ? { trigPin: 7, echoPin: 8 } : null);

    const wires: WireSpec[] = [];
    let rightLane = 0;

    // 1. Uno 5V & GND -> Top Breadboard Power Rails
    const uno5v = getUnoPinPoint('5V');
    const unoGnd = getUnoPinPoint('GND_BOT');
    wires.push({
      id: 'pwr_5v',
      from: uno5v,
      to: { x: holeX(14), y: BB_TOP_VCC_Y },
      color: '#EF4444',
      route: 'direct-down',
    });
    wires.push({
      id: 'pwr_gnd',
      from: unoGnd,
      to: { x: holeX(16), y: BB_TOP_GND_Y },
      color: '#1E293B',
      route: 'direct-down',
    });

    // Rail-to-rail bridge on left side of breadboard
    wires.push({
      id: 'rail_5v_bridge',
      from: { x: holeX(0), y: BB_TOP_VCC_Y },
      to: { x: holeX(0), y: BB_BOT_VCC_Y },
      color: '#EF4444',
      route: 'breadboard',
    });
    wires.push({
      id: 'rail_gnd_bridge',
      from: { x: holeX(1), y: BB_TOP_GND_Y },
      to: { x: holeX(1), y: BB_BOT_GND_Y },
      color: '#1E293B',
      route: 'breadboard',
    });

    // 2. LEDs mounted on upper breadboard rows (cols 2, 6, 10, 14, 18)
    const ledPlacements = ledPins.map((pin, idx) => {
      const colC = 2 + idx * 4;
      const colA = colC + 1;
      const cathodePt = { x: holeX(colC), y: BB_ROW_Y.d };
      const anodePt = { x: holeX(colA), y: BB_ROW_Y.e };

      // Cathode -> Top GND rail
      wires.push({
        id: `led_gnd_${pin}`,
        from: { x: holeX(colC), y: BB_ROW_Y.c },
        to: { x: holeX(colC), y: BB_TOP_GND_Y },
        color: '#1E293B',
        route: 'breadboard',
      });

      // Uno Digital Pin -> Anode
      const unoPin = getUnoPinPoint(String(pin));
      wires.push({
        id: `led_sig_${pin}`,
        from: unoPin,
        to: anodePt,
        color: getSignalColor(pin),
        route: 'top-right',
        lane: rightLane++,
      });

      return {
        pin,
        color: getLedColorForPin(pin),
        left: cathodePt.x - 15, // wokwi-led cathode is at x=15
        top: BB_ROW_Y.d - 42, // wokwi-led legs end at y=42
      };
    });

    // 3. RGB LED mounted on upper-right breadboard if active
    let rgbPlacement: {
      rPin: number;
      gPin: number;
      bPin: number;
      left: number;
      top: number;
    } | null = null;
    if (rgbConfig) {
      const startCol = Math.min(18, Math.max(12, 2 + ledPlacements.length * 4));
      const left = holeX(startCol) - 8;
      const top = BB_ROW_Y.d - 44;
      rgbPlacement = { ...rgbConfig, left, top };

      // COM -> Top GND rail
      wires.push({
        id: 'rgb_gnd',
        from: { x: left + 18, y: BB_ROW_Y.e + 4 },
        to: { x: left + 18, y: BB_TOP_GND_Y },
        color: '#1E293B',
        route: 'breadboard',
      });
      // R, G, B -> Uno pins
      [
        { pin: rgbConfig.rPin, xOff: 8.5, color: '#EF4444', key: 'r' },
        { pin: rgbConfig.gPin, xOff: 26.4, color: '#10B981', key: 'g' },
        { pin: rgbConfig.bPin, xOff: 35.7, color: '#3B82F6', key: 'b' },
      ].forEach(({ pin, xOff, color, key }) => {
        wires.push({
          id: `rgb_${key}_${pin}`,
          from: getUnoPinPoint(String(pin)),
          to: { x: left + xOff, y: BB_ROW_Y.e },
          color,
          route: 'top-right',
          lane: rightLane++,
        });
      });
    }

    // 4. Pushbutton mounted on lower-left breadboard (straddling ravine)
    let buttonPlacement: { pin: number; left: number; top: number } | null = null;
    if (buttonPin !== null) {
      const left = holeX(1) - 4; // ~36px
      const top = BB_ROW_Y.f - 4; // 332px
      buttonPlacement = { pin: buttonPin, left, top };

      // Left leg -> +5V bottom rail
      wires.push({
        id: `btn_vcc_${buttonPin}`,
        from: { x: left + 2, y: top + 32 },
        to: { x: holeX(1), y: BB_BOT_VCC_Y },
        color: '#EF4444',
        route: 'breadboard',
      });
      // Right leg -> Uno button pin
      wires.push({
        id: `btn_sig_${buttonPin}`,
        from: getUnoPinPoint(String(buttonPin)),
        to: { x: left + 65, y: top + 32 },
        color: '#F59E0B',
        route: 'top-right',
        lane: rightLane++,
      });
    }

    // 5. Potentiometer mounted on lower-center breadboard
    let potPlacement: { pin: AnalogPinName; left: number; top: number } | null = null;
    if (analogPin !== null) {
      const left = 110;
      const top = 314; // pins at y = 314 + 68.5 = 382.5 (row j / bottom edge)
      potPlacement = { pin: analogPin, left, top };

      // GND (x+29) -> bottom GND rail
      wires.push({
        id: `pot_gnd_${analogPin}`,
        from: { x: left + 29, y: BB_BOT_GND_Y },
        to: { x: left + 29, y: top + 68.5 },
        color: '#1E293B',
        route: 'breadboard',
      });
      // VCC (x+49) -> bottom +5V rail
      wires.push({
        id: `pot_vcc_${analogPin}`,
        from: { x: left + 49, y: BB_BOT_VCC_Y },
        to: { x: left + 49, y: top + 68.5 },
        color: '#EF4444',
        route: 'breadboard',
      });
      // SIG (x+39) -> Uno Analog pin (bottom header)
      wires.push({
        id: `pot_sig_${analogPin}`,
        from: getUnoPinPoint(analogPin),
        to: { x: left + 39, y: top + 68.5 },
        color: getSignalColor(analogPin),
        route: 'direct-down',
      });
    }

    // 6. Piezo Buzzer mounted on lower-right breadboard
    let buzzerPlacement: { pin: number; left: number; top: number } | null = null;
    if (buzzerPin !== null) {
      const left = 202;
      const top = 294; // pins at y = 294 + 84 = 378
      buzzerPlacement = { pin: buzzerPin, left, top };

      // Pin 1 (x+27) -> bottom GND rail
      wires.push({
        id: `buz_gnd_${buzzerPin}`,
        from: { x: left + 27, y: top + 78 },
        to: { x: left + 27, y: BB_BOT_GND_Y },
        color: '#1E293B',
        route: 'breadboard',
      });
      // Pin 2 (x+37) -> Uno pin
      wires.push({
        id: `buz_sig_${buzzerPin}`,
        from: getUnoPinPoint(String(buzzerPin)),
        to: { x: left + 37, y: top + 76 },
        color: '#8B5CF6',
        route: 'top-right',
        lane: rightLane++,
      });
    }

    // 7. Off-board Module Dock below Breadboard (y >= 426)
    let cursorY = BB_Y + BB_H + 22; // 426

    let ultrasonicPlacement: { trigPin: number; echoPin: number; left: number; top: number } | null =
      null;
    if (ultrasonicPair) {
      const left = 65;
      const top = cursorY;
      ultrasonicPlacement = { ...ultrasonicPair, left, top };

      const pinY = top + 94.5;
      // VCC (x+71.3) -> bottom 5V rail
      wires.push({
        id: 'us_vcc',
        from: { x: left + 71.3, y: pinY },
        to: { x: holeX(11), y: BB_BOT_VCC_Y },
        color: '#EF4444',
        route: 'dock-to-bb',
      });
      // GND (x+101.3) -> bottom GND rail
      wires.push({
        id: 'us_gnd',
        from: { x: left + 101.3, y: pinY },
        to: { x: holeX(14), y: BB_BOT_GND_Y },
        color: '#1E293B',
        route: 'dock-to-bb',
      });
      // TRIG (x+81.3) -> Uno trigPin
      wires.push({
        id: 'us_trig',
        from: getUnoPinPoint(String(ultrasonicPair.trigPin)),
        to: { x: left + 81.3, y: pinY },
        color: '#10B981',
        route: 'top-right',
        lane: rightLane++,
      });
      // ECHO (x+91.3) -> Uno echoPin
      wires.push({
        id: 'us_echo',
        from: getUnoPinPoint(String(ultrasonicPair.echoPin)),
        to: { x: left + 91.3, y: pinY },
        color: '#06B6D4',
        route: 'top-right',
        lane: rightLane++,
      });

      cursorY += 136;
    }

    let servoPlacement: { pin: number; left: number; top: number } | null = null;
    if (servoPin !== null) {
      const left = 78;
      const top = cursorY;
      servoPlacement = { pin: servoPin, left, top };

      // GND (x, y+50) -> bottom GND rail
      wires.push({
        id: 'srv_gnd',
        from: { x: left + 4, y: top + 50 },
        to: { x: holeX(3), y: BB_BOT_GND_Y },
        color: '#1E293B',
        route: 'dock-to-bb',
      });
      // V+ (x, y+59.5) -> bottom 5V rail
      wires.push({
        id: 'srv_vcc',
        from: { x: left + 4, y: top + 59.5 },
        to: { x: holeX(5), y: BB_BOT_VCC_Y },
        color: '#EF4444',
        route: 'dock-to-bb',
      });
      // PWM (x, y+69) -> Uno servoPin
      wires.push({
        id: 'srv_sig',
        from: getUnoPinPoint(String(servoPin)),
        to: { x: left + 4, y: top + 69 },
        color: '#0284C7',
        route: 'top-right',
        lane: rightLane++,
      });

      cursorY += 132;
    }

    const totalStageHeight = Math.max(BB_Y + BB_H + 14, cursorY);

    return {
      wires,
      ledPlacements,
      rgbPlacement,
      buttonPlacement,
      potPlacement,
      buzzerPlacement,
      ultrasonicPlacement,
      servoPlacement,
      totalStageHeight,
    };
  }, [ast, showAllParts]);

  const pin13State = pinStates[13] ?? { mode: 'idle', value: 0 };
  const pin13On =
    (pin13State.mode === 'digital' && pin13State.value === 1) ||
    (pin13State.mode === 'pwm' && pin13State.value > 10) ||
    (pin13State.mode === 'buzzer' && buzzerState.active);

  const servoAngle =
    circuitLayout.servoPlacement &&
    pinStates[circuitLayout.servoPlacement.pin]?.mode === 'servo'
      ? pinStates[circuitLayout.servoPlacement.pin].value
      : 0;

  const showMotorCard = ast.motorConfigs.length > 0 || motorState.active;

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] overflow-hidden select-none">
      {/* Bench Controls Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 bg-white border-b border-[#CBD5E1]">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Hardware Bench
          </div>
          <div className="font-mono text-[11px] font-semibold text-[#0F172A] truncate tabular-nums">
            {stepLabel}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowAllParts((v) => !v)}
            title={showAllParts ? 'Show only blocks wiring' : 'Show all Wokwi bench components'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-[6px] text-[11px] font-semibold border transition-colors cursor-pointer ${
              showAllParts
                ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F1F5F9]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{showAllParts ? 'All Kit' : 'Auto'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border transition-colors cursor-pointer ${
              isRunning
                ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E] hover:bg-[#FDE68A]'
                : 'bg-[#059669] border-[#047857] text-white hover:bg-[#047857]'
            }`}
          >
            {isRunning ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current" />
                <span>Run</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsRunning(false);
              resetPins();
            }}
            title="Reset circuit"
            aria-label="Reset circuit"
            className="inline-flex items-center justify-center p-1.5 rounded-[6px] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Photorealistic Breadboard Workbench */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-2.5">
        <div
          className="relative mx-auto bg-white border border-[#CBD5E1] rounded-[6px] shadow-xs overflow-hidden"
          style={{
            width: STAGE_WIDTH,
            minHeight: circuitLayout.totalStageHeight,
          }}
        >
          {/* Subtle Lab Mat Grid */}
          <div
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
              backgroundSize: '12px 12px',
            }}
          />

          {/* 1. Photorealistic Wokwi Arduino Uno */}
          <div
            className="absolute z-10"
            style={{ left: UNO_X, top: UNO_Y }}
          >
            <WokwiArduinoUno
              ledPower={isRunning}
              led13={isRunning && pin13On}
              ledTX={txFlash}
              onResetClick={() => {
                resetPins();
                setIsRunning(true);
                emitSerial('SIM', 'Arduino RESET pressed');
              }}
            />
          </div>

          {/* 2. Realistic Solderless Breadboard SVG */}
          <svg
            width={BB_W}
            height={BB_H}
            viewBox={`0 0 ${BB_W} ${BB_H}`}
            className="absolute z-0 pointer-events-none"
            style={{ left: BB_X, top: BB_Y }}
            aria-label="Solderless Breadboard"
          >
            {/* Outer ABS Body */}
            <rect
              x="0.5"
              y="0.5"
              width={BB_W - 1}
              height={BB_H - 1}
              rx="6"
              fill="#F8FAFC"
              stroke="#CBD5E1"
              strokeWidth="1"
            />
            <rect
              x="4"
              y="4"
              width={BB_W - 8}
              height={BB_H - 8}
              rx="4"
              fill="#F1F5F9"
              stroke="#E2E8F0"
              strokeWidth="0.75"
            />

            {/* Top Power Rail Stripes (+5V Red / -GND Blue) */}
            <line x1="14" y1="8" x2={BB_W - 14} y2="8" stroke="#EF4444" strokeWidth="1.4" />
            <line x1="14" y1="30" x2={BB_W - 14} y2="30" stroke="#2563EB" strokeWidth="1.4" />
            <text x="9" y="16" fontSize="8" fontWeight="700" fill="#EF4444" fontFamily="monospace">
              +
            </text>
            <text x="9.5" y="26" fontSize="8" fontWeight="700" fill="#2563EB" fontFamily="monospace">
              -
            </text>

            {/* Bottom Power Rail Stripes (-GND Blue / +5V Red) */}
            <line x1="14" y1="141" x2={BB_W - 14} y2="141" stroke="#2563EB" strokeWidth="1.4" />
            <line x1="14" y1="162" x2={BB_W - 14} y2="162" stroke="#EF4444" strokeWidth="1.4" />
            <text x="9.5" y="150" fontSize="8" fontWeight="700" fill="#2563EB" fontFamily="monospace">
              -
            </text>
            <text x="9" y="159" fontSize="8" fontWeight="700" fill="#EF4444" fontFamily="monospace">
              +
            </text>

            {/* Center IC DIP Ravine */}
            <rect
              x="12"
              y="84"
              width={BB_W - 24}
              height="8"
              rx="1.5"
              fill="#E2E8F0"
              stroke="#CBD5E1"
              strokeWidth="0.6"
            />

            {/* Row Labels */}
            {['a', 'b', 'c', 'd', 'e'].map((lbl, rIdx) => (
              <text
                key={lbl}
                x="10"
                y={44.5 + rIdx * 9}
                fontSize="6.5"
                fill="#94A3B8"
                fontFamily="JetBrains Mono, monospace"
              >
                {lbl}
              </text>
            ))}
            {['f', 'g', 'h', 'i', 'j'].map((lbl, rIdx) => (
              <text
                key={lbl}
                x="10"
                y={100.5 + rIdx * 9}
                fontSize="6.5"
                fill="#94A3B8"
                fontFamily="JetBrains Mono, monospace"
              >
                {lbl}
              </text>
            ))}

            {/* Tie-Point Sockets (25 columns) */}
            {Array.from({ length: 25 }).map((_, col) => {
              const x = 20 + col * 10;
              return (
                <g key={col}>
                  {/* Top & Bottom Power Rail Holes */}
                  <rect x={x - 1.5} y="12.5" width="3" height="3" rx="0.5" fill="#334155" />
                  <rect x={x - 1.5} y="22.5" width="3" height="3" rx="0.5" fill="#334155" />
                  <rect x={x - 1.5} y="146.5" width="3" height="3" rx="0.5" fill="#334155" />
                  <rect x={x - 1.5} y="155.5" width="3" height="3" rx="0.5" fill="#334155" />

                  {/* Column numbers every 5 */}
                  {(col === 0 || (col + 1) % 5 === 0) && (
                    <text
                      x={x}
                      y="37"
                      textAnchor="middle"
                      fontSize="5.5"
                      fill="#94A3B8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {col + 1}
                    </text>
                  )}

                  {/* Upper a-e */}
                  {[42, 51, 60, 69, 78].map((y) => (
                    <rect
                      key={`u_${y}`}
                      x={x - 1.6}
                      y={y - 1.6}
                      width="3.2"
                      height="3.2"
                      rx="0.6"
                      fill="#1E293B"
                    />
                  ))}
                  {/* Lower f-j */}
                  {[98, 107, 116, 125, 134].map((y) => (
                    <rect
                      key={`l_${y}`}
                      x={x - 1.6}
                      y={y - 1.6}
                      width="3.2"
                      height="3.2"
                      rx="0.6"
                      fill="#1E293B"
                    />
                  ))}
                </g>
              );
            })}
          </svg>

          {/* 3. Active Breadboard Components (Interactive Wokwi Elements) */}
          {/* LEDs */}
          {circuitLayout.ledPlacements.map((led) => {
            const st = pinStates[led.pin] ?? { mode: 'idle', value: 0 };
            const brightness =
              st.mode === 'digital' ? st.value : st.mode === 'pwm' ? st.value / 255 : 0;
            const lit = isRunning && brightness > 0.02;

            return (
              <div
                key={`led_${led.pin}`}
                className="absolute z-10"
                style={{ left: led.left, top: led.top }}
                title={`LED on Pin D${led.pin}`}
              >
                <WokwiLed
                  color={led.color}
                  value={lit}
                  brightness={Math.max(0.15, brightness)}
                  label={`D${led.pin}`}
                />
              </div>
            );
          })}

          {/* RGB LED */}
          {circuitLayout.rgbPlacement && (
            <div
              className="absolute z-10"
              style={{
                left: circuitLayout.rgbPlacement.left,
                top: circuitLayout.rgbPlacement.top,
              }}
              title={`RGB LED (R:D${circuitLayout.rgbPlacement.rPin}, G:D${circuitLayout.rgbPlacement.gPin}, B:D${circuitLayout.rgbPlacement.bPin})`}
            >
              <WokwiRgbLed
                r={isRunning ? rgbState.r : 0}
                g={isRunning ? rgbState.g : 0}
                b={isRunning ? rgbState.b : 0}
              />
            </div>
          )}

          {/* Clickable Pushbutton directly on Breadboard */}
          {circuitLayout.buttonPlacement && (
            <div
              className="absolute z-20 cursor-pointer"
              style={{
                left: circuitLayout.buttonPlacement.left,
                top: circuitLayout.buttonPlacement.top,
              }}
              title={`Click Pushbutton D${circuitLayout.buttonPlacement.pin} to press/release`}
            >
              <WokwiPushbutton
                color="#EF4444"
                pressed={Boolean(pressedButtons[circuitLayout.buttonPlacement.pin])}
                label={`D${circuitLayout.buttonPlacement.pin}`}
                onChange={(nextPressed) => {
                  const pin = circuitLayout.buttonPlacement!.pin;
                  setPressedButtons((prev) => {
                    if (Boolean(prev[pin]) === nextPressed) return prev;
                    emitSerial('SIM', `Button D${pin} ${nextPressed ? 'PRESSED' : 'RELEASED'}`);
                    return { ...prev, [pin]: nextPressed };
                  });
                }}
              />
            </div>
          )}

          {/* Draggable Potentiometer directly on Breadboard */}
          {circuitLayout.potPlacement && (
            <div
              className="absolute z-20"
              style={{
                left: circuitLayout.potPlacement.left,
                top: circuitLayout.potPlacement.top,
              }}
              title={`Drag knob to adjust ${circuitLayout.potPlacement.pin} (0-1023)`}
            >
              <WokwiPotentiometer
                min={0}
                max={1023}
                value={analogValues[circuitLayout.potPlacement.pin] ?? 512}
                onChange={(val) => {
                  const apin = circuitLayout.potPlacement!.pin;
                  setAnalogValues((prev) => ({ ...prev, [apin]: val }));
                }}
              />
              <div className="pointer-events-none text-center font-mono text-[9.5px] font-bold text-[#0F172A] bg-white/90 border border-[#CBD5E1] rounded-[4px] px-1 -mt-1.5 mx-auto w-fit shadow-2xs tabular-nums">
                {circuitLayout.potPlacement.pin}: {analogValues[circuitLayout.potPlacement.pin]}
              </div>
            </div>
          )}

          {/* Piezo Buzzer on Breadboard */}
          {circuitLayout.buzzerPlacement && (
            <div
              className="absolute z-10 cursor-pointer"
              style={{
                left: circuitLayout.buzzerPlacement.left,
                top: circuitLayout.buzzerPlacement.top,
              }}
              title={`Piezo Buzzer D${circuitLayout.buzzerPlacement.pin} (click to test tone)`}
            >
              <WokwiBuzzer
                hasSignal={isRunning && buzzerState.active}
                onClick={() => {
                  setBuzzerState({ active: true, freq: 523 });
                  soundEffects.playBuzzerTone(523, 0.25);
                  window.setTimeout(
                    () => setBuzzerState((prev) => ({ ...prev, active: false })),
                    260,
                  );
                }}
              />
              <div className="pointer-events-none text-center font-mono text-[9px] font-bold text-[#6D28D9] -mt-1 tabular-nums">
                D{circuitLayout.buzzerPlacement.pin} ·{' '}
                {buzzerState.active ? `${buzzerState.freq}Hz` : 'BZ'}
              </div>
            </div>
          )}

          {/* 4. Off-Board Module Dock (HC-SR04 Ultrasonic + Servo Motor) */}
          {circuitLayout.ultrasonicPlacement && (
            <div
              className="absolute z-10 flex flex-col items-center"
              style={{
                left: circuitLayout.ultrasonicPlacement.left,
                top: circuitLayout.ultrasonicPlacement.top,
                width: 170,
              }}
            >
              <WokwiHcSr04 />
              <div className="w-[210px] mt-1 bg-[#F8FAFC] border border-[#CBD5E1] rounded-[6px] px-2 py-1 flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold text-[#059669] whitespace-nowrap tabular-nums">
                  {ultrasonicCm}cm
                </span>
                <input
                  type="range"
                  min={2}
                  max={200}
                  value={ultrasonicCm}
                  onChange={(e) => setUltrasonicCm(Number(e.target.value))}
                  aria-label="Ultrasonic sensor distance"
                  className="w-full accent-[#059669] cursor-pointer h-3"
                />
              </div>
            </div>
          )}

          {circuitLayout.servoPlacement && (
            <div
              className="absolute z-10 flex flex-col items-center"
              style={{
                left: circuitLayout.servoPlacement.left,
                top: circuitLayout.servoPlacement.top,
              }}
            >
              <WokwiServo
                angle={isRunning ? servoAngle : 0}
                horn="single"
                hornColor="#FFFFFF"
              />
              <div className="pointer-events-none font-mono text-[10px] font-bold text-[#0284C7] bg-[#F0F9FF] border border-[#BAE6FD] rounded-[4px] px-2 py-0.5 -mt-2 tabular-nums">
                Servo D{circuitLayout.servoPlacement.pin} · {isRunning ? servoAngle : 0}°
              </div>
            </div>
          )}

          {/* 5. Color-Coded Curved Bezier Jumper Wires Overlay */}
          <svg
            width={STAGE_WIDTH}
            height={circuitLayout.totalStageHeight}
            viewBox={`0 0 ${STAGE_WIDTH} ${circuitLayout.totalStageHeight}`}
            className="absolute inset-0 pointer-events-none z-20"
            aria-hidden="true"
          >
            <defs>
              <filter id="wireShadow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="1.2" stdDeviation="1" floodColor="#0F172A" floodOpacity="0.22" />
              </filter>
            </defs>

            {circuitLayout.wires.map((wire) => {
              const d = buildWirePath(wire);
              return (
                <g key={wire.id}>
                  {/* Outer Insulation Shadow */}
                  <path
                    d={d}
                    fill="none"
                    stroke={wire.color}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    filter="url(#wireShadow)"
                    opacity="0.92"
                  />
                  {/* Subtle Specular Wire Highlight */}
                  <path
                    d={d}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="0.6"
                    strokeLinecap="round"
                    opacity="0.32"
                  />
                  {/* Pin Dupont Terminal Dots */}
                  <circle
                    cx={wire.from.x}
                    cy={wire.from.y}
                    r="2.2"
                    fill="#1E293B"
                    stroke={wire.color}
                    strokeWidth="1"
                  />
                  <circle
                    cx={wire.to.x}
                    cy={wire.to.y}
                    r="2.2"
                    fill="#1E293B"
                    stroke={wire.color}
                    strokeWidth="1"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* DC Motor Fallback Card (when DC Motor block is used) */}
        {showMotorCard && (
          <div
            className="mx-auto bg-white border border-[#CBD5E1] rounded-[6px] p-2.5 flex items-center justify-between gap-2"
            style={{ width: STAGE_WIDTH }}
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0F172A]">DC Motor</div>
              <div className="font-mono text-[10px] font-semibold text-[#DB2777] tabular-nums">
                D{motorState.dirPin}/D{motorState.pwmPin} ·{' '}
                {motorState.active ? `${motorState.direction} ${motorState.speed}` : 'Stopped'}
              </div>
            </div>

            <svg width="36" height="36" viewBox="0 0 60 60" aria-label="DC Motor rotor">
              <circle cx="30" cy="30" r="24" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="2" />
              <g
                style={{
                  transform: `rotate(${motorAngle}deg)`,
                  transformOrigin: '30px 30px',
                }}
              >
                <circle cx="30" cy="30" r="16" fill="#1E293B" />
                <rect x="28" y="14" width="4" height="32" rx="2" fill="#EC4899" />
                <rect x="14" y="28" width="32" height="4" rx="2" fill="#94A3B8" />
              </g>
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
