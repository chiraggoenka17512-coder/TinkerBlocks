import type { AnalogPinName, BoardId } from '../../arduino/types';
import type { BreadboardRow } from './socketRegistry';

export type WorkbenchMode = 'autowire' | 'build';
export type BuildTool = 'select' | 'wire' | 'delete';
export type BuildSubMode = 'challenges' | 'sandbox';

export type StudentPartKind =
  | 'led'
  | 'resistor'
  | 'button'
  | 'pot'
  | 'buzzer'
  | 'rgb'
  | 'servo'
  | 'ultrasonic'
  | 'lcd1602'
  | 'oled'
  | 'ldr'
  | 'dht11'
  | 'sevenseg'
  | 'slideswitch'
  | 'dcmotor';

export type LedColorName = 'red' | 'yellow' | 'green' | 'blue' | 'white' | 'orange';

export type ResistorOhmValue = 100 | 220 | 330 | 1000 | 4700 | 10000;

export const RESISTOR_OHM_OPTIONS: Array<{ value: ResistorOhmValue; label: string }> = [
  { value: 100, label: '100 Ω' },
  { value: 220, label: '220 Ω' },
  { value: 330, label: '330 Ω' },
  { value: 1000, label: '1 kΩ' },
  { value: 4700, label: '4.7 kΩ' },
  { value: 10000, label: '10 kΩ' },
];

export const LED_COLOR_OPTIONS: Array<{ value: LedColorName; label: string; hex: string }> = [
  { value: 'red', label: 'Red', hex: '#E11D48' },
  { value: 'green', label: 'Green', hex: '#16A34A' },
  { value: 'blue', label: 'Blue', hex: '#2563EB' },
  { value: 'yellow', label: 'Yellow', hex: '#F59E0B' },
  { value: 'orange', label: 'Orange', hex: '#F97316' },
  { value: 'white', label: 'White', hex: '#F1F5F9' },
];

export interface StudentPart {
  id: string;
  kind: StudentPartKind;
  colorName?: LedColorName;
  resistorOhms?: ResistorOhmValue;
  placementMode: 'breadboard' | 'bench';
  bbCol?: number;
  bbRow?: BreadboardRow;
  bbHalf?: 'top' | 'bottom' | 'center';
  reversed?: boolean;
  vertical?: boolean;
  servoSlotIndex?: number;
  benchSlotIndex?: number;
  socketIds: string[];
  worldPos: { x: number; y: number; z: number };
}

export interface StudentWire {
  id: string;
  fromSocketId: string;
  toSocketId: string;
  color: string;
  label?: string;
}

export interface SavedCircuit {
  id: string;
  name: string;
  boardId: BoardId;
  bbCols: number;
  parts: StudentPart[];
  wires: StudentWire[];
  createdAt: number;
  updatedAt: number;
  source: 'cloud' | 'local';
}

export interface WireColorSwatch {
  name: string;
  hex: string;
}

export const WIRE_COLOR_SWATCHES: WireColorSwatch[] = [
  { name: 'Red (5V)', hex: '#DC2626' },
  { name: 'Black (GND)', hex: '#1E293B' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Green', hex: '#16A34A' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Purple', hex: '#9333EA' },
  { name: 'White', hex: '#E2E8F0' },
];

export interface CircuitDiagnostic {
  id: string;
  severity: 'error' | 'warning' | 'ok';
  title: string;
  detail: string;
  partId?: string;
  socketIds?: string[];
}

export type StudentPartBinding =
  | {
      kind: 'led';
      signalPin: number | '5V' | null;
      grounded: boolean;
      hasResistor: boolean;
      resistorOhms?: number;
      reversed: boolean;
      energized: boolean;
      brightness: number;
    }
  | {
      kind: 'resistor';
      shortedAcrossSameStrip: boolean;
      connected: boolean;
      ohms: number;
    }
  | {
      kind: 'button';
      signalPin: number | null;
      reference: 'GND' | '5V' | null;
      valid: boolean;
    }
  | {
      kind: 'slideswitch';
      signalPin: number | null;
      reference: 'GND' | '5V' | null;
      valid: boolean;
    }
  | {
      kind: 'pot';
      analogPin: AnalogPinName | null;
      powered: boolean;
      grounded: boolean;
      valid: boolean;
    }
  | {
      kind: 'ldr';
      analogPin: AnalogPinName | null;
      powered: boolean;
      grounded: boolean;
      valid: boolean;
    }
  | {
      kind: 'dht11';
      dataPin: number | null;
      powered: boolean;
      grounded: boolean;
      valid: boolean;
    }
  | {
      kind: 'buzzer';
      signalPin: number | null;
      grounded: boolean;
      reversed: boolean;
      active: boolean;
    }
  | {
      kind: 'rgb';
      rPin: number | '5V' | null;
      gPin: number | '5V' | null;
      bPin: number | '5V' | null;
      cathodeGrounded: boolean;
      missingResistorChannels: ('R' | 'G' | 'B')[];
      r: number;
      g: number;
      b: number;
    }
  | {
      kind: 'servo';
      signalPin: number | null;
      powered: boolean;
      grounded: boolean;
      angle: number;
      energized: boolean;
    }
  | {
      kind: 'ultrasonic';
      trigPin: number | null;
      echoPin: number | null;
      powered: boolean;
      grounded: boolean;
      valid: boolean;
    }
  | {
      kind: 'lcd1602';
      powered: boolean;
      grounded: boolean;
      sdaConnected: boolean;
      sclConnected: boolean;
      active: boolean;
    }
  | {
      kind: 'oled';
      powered: boolean;
      grounded: boolean;
      sdaConnected: boolean;
      sclConnected: boolean;
      active: boolean;
    }
  | {
      kind: 'sevenseg';
      signalPin: number | '5V' | null;
      grounded: boolean;
      active: boolean;
      digit: string;
    }
  | {
      kind: 'dcmotor';
      pwmPin: number | '5V' | null;
      dirPin: number | null;
      grounded: boolean;
      speed: number;
      direction: 'FORWARD' | 'BACKWARD';
      active: boolean;
    };

export interface ElectricalNetSolveResult {
  socketToNet: Map<string, string>;
  netSources: Map<string, Set<string>>;
  hasShortCircuit: boolean;
  shortSocketIds: string[];
  has5vRail: boolean;
  hasGndRail: boolean;
  partBindings: Record<string, StudentPartBinding>;
  buttonPinMap: Record<number, string>;
  slideSwitchPinMap: Record<number, string>;
  potPinMap: Partial<Record<AnalogPinName, string>>;
  ldrPinMap: Partial<Record<AnalogPinName, string>>;
  dhtPinMap: Record<number, string>;
  ultrasonicBinding: { partId: string; trigPin: number; echoPin: number } | null;
  buzzerActiveAny: boolean;
  energizedWireIds: Set<string>;
  diagnostics: CircuitDiagnostic[];
}
