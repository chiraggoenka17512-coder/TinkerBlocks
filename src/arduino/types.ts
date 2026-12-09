export type BoardId = 'uno-hc05' | 'nano' | 'esp32-ble';

export interface BoardProfile {
  id: BoardId;
  label: string;
  shortLabel: string;
  transport: 'serial' | 'ble';
  baudRate: number;
  mcuLabel: string;
  logicVoltage: 5 | 3.3;
  uploadHint: string;
}

export const BOARD_PROFILES: Record<BoardId, BoardProfile> = {
  'uno-hc05': {
    id: 'uno-hc05',
    label: 'Arduino UNO R4 WiFi',
    shortLabel: 'UNO R4 WiFi',
    transport: 'serial',
    baudRate: 115200,
    mcuLabel: 'Renesas RA4M1',
    logicVoltage: 5,
    uploadHint: 'Press Reset on your Arduino UNO R4 WiFi if uploading over wireless serial',
  },
  nano: {
    id: 'nano',
    label: 'Arduino UNO R4 Minima',
    shortLabel: 'UNO R4 Minima',
    transport: 'serial',
    baudRate: 115200,
    mcuLabel: 'Renesas RA4M1',
    logicVoltage: 5,
    uploadHint: 'Auto-resetting UNO R4 Minima via USB-C at 115200 baud serial',
  },
  'esp32-ble': {
    id: 'esp32-ble',
    label: 'ESP32 (BLE)',
    shortLabel: 'ESP32 · BLE',
    transport: 'ble',
    baudRate: 115200,
    mcuLabel: 'ESP32',
    logicVoltage: 3.3,
    uploadHint: 'Streaming program payload over Bluetooth Low Energy GATT',
  },
};

export type CompareOperator = 'LT' | 'LTE' | 'GT' | 'GTE' | 'EQ' | 'NEQ';
export type MathOperator = 'ADD' | 'SUB' | 'MUL' | 'DIV' | 'MOD';
export type LogicOperator = 'AND' | 'OR';
export type AnalogPinName = 'A0' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5';
export type MelodyPresetId = 'VICTORY' | 'ALARM' | 'SIREN' | 'TWINKLE' | 'BEEP';
export type OledShapeKind = 'RECT' | 'CIRCLE' | 'BAR';

export const MELODY_PRESETS: Record<MelodyPresetId, Array<{ freq: number; ms: number }>> = {
  VICTORY: [
    { freq: 523, ms: 130 },
    { freq: 659, ms: 130 },
    { freq: 784, ms: 140 },
    { freq: 1047, ms: 320 },
  ],
  ALARM: [
    { freq: 880, ms: 160 },
    { freq: 622, ms: 160 },
    { freq: 880, ms: 160 },
    { freq: 622, ms: 160 },
  ],
  SIREN: [
    { freq: 440, ms: 140 },
    { freq: 587, ms: 140 },
    { freq: 784, ms: 140 },
    { freq: 587, ms: 140 },
  ],
  TWINKLE: [
    { freq: 262, ms: 200 },
    { freq: 262, ms: 200 },
    { freq: 392, ms: 200 },
    { freq: 392, ms: 200 },
    { freq: 440, ms: 200 },
    { freq: 440, ms: 200 },
    { freq: 392, ms: 360 },
  ],
  BEEP: [
    { freq: 660, ms: 110 },
    { freq: 880, ms: 160 },
  ],
};

export type NumericExpr =
  | { kind: 'number'; value: number }
  | { kind: 'ultrasonic'; trigPin: number; echoPin: number }
  | { kind: 'analog_read'; pin: AnalogPinName }
  | { kind: 'ldr_read'; pin: AnalogPinName }
  | { kind: 'dht_read'; pin: number; metric: 'TEMP' | 'HUMIDITY' }
  | { kind: 'millis' }
  | {
      kind: 'map_range';
      value: NumericExpr;
      fromLow: number;
      fromHigh: number;
      toLow: number;
      toHigh: number;
    }
  | { kind: 'math_op'; left: NumericExpr; op: MathOperator; right: NumericExpr }
  | { kind: 'constrain'; value: NumericExpr; min: NumericExpr; max: NumericExpr }
  | { kind: 'math_abs'; value: NumericExpr }
  | { kind: 'random'; min: NumericExpr; max: NumericExpr }
  | { kind: 'var_get'; name: string };

export type BooleanExpr =
  | { kind: 'compare'; left: NumericExpr; op: CompareOperator; right: NumericExpr }
  | { kind: 'logic_op'; left: BooleanExpr; op: LogicOperator; right: BooleanExpr }
  | { kind: 'logic_not'; operand: BooleanExpr }
  | { kind: 'button_pressed'; pin: number }
  | { kind: 'button_debounced'; pin: number }
  | { kind: 'button_edge'; pin: number }
  | { kind: 'slideswitch_on'; pin: number }
  | { kind: 'boolean'; value: boolean };

export type StatementNode =
  | { kind: 'led_digital'; pin: number; state: 'HIGH' | 'LOW'; blockId?: string }
  | { kind: 'led_blink'; pin: number; times: NumericExpr; intervalSec: NumericExpr; blockId?: string }
  | { kind: 'led_fade'; pin: number; fromVal: NumericExpr; toVal: NumericExpr; durationSec: NumericExpr; blockId?: string }
  | { kind: 'pwm_write'; pin: number; value: NumericExpr; blockId?: string }
  | { kind: 'servo_move'; pin: number; angle: NumericExpr; blockId?: string }
  | {
      kind: 'rgb_led';
      rPin: number;
      gPin: number;
      bPin: number;
      colorHex: string;
      blockId?: string;
    }
  | {
      kind: 'dc_motor';
      dirPin: number;
      pwmPin: number;
      direction: 'FORWARD' | 'BACKWARD';
      speed: NumericExpr;
      blockId?: string;
    }
  | {
      kind: 'buzzer_tone';
      pin: number;
      frequency: NumericExpr;
      durationSec: NumericExpr | null; // null = continuous tone until noTone
      blockId?: string;
    }
  | { kind: 'buzzer_melody'; pin: number; preset: MelodyPresetId; blockId?: string }
  | { kind: 'buzzer_stop'; pin: number; blockId?: string }
  | { kind: 'lcd_clear'; blockId?: string }
  | { kind: 'lcd_print'; row: number; col: number; text: string; value?: NumericExpr | null; blockId?: string }
  | { kind: 'oled_clear'; blockId?: string }
  | { kind: 'oled_text'; x: NumericExpr; y: NumericExpr; text: string; value?: NumericExpr | null; blockId?: string }
  | { kind: 'oled_shape'; shape: OledShapeKind; x: NumericExpr; y: NumericExpr; size: NumericExpr; blockId?: string }
  | { kind: 'sevenseg_digit'; pin: number; value: NumericExpr; blockId?: string }
  | { kind: 'var_set'; name: string; value: NumericExpr; blockId?: string }
  | { kind: 'var_change'; name: string; delta: NumericExpr; blockId?: string }
  | { kind: 'serial_print'; label: string; value: NumericExpr; blockId?: string }
  | { kind: 'wait_sec'; seconds: NumericExpr; blockId?: string }
  | { kind: 'wait_until'; condition: BooleanExpr; blockId?: string }
  | { kind: 'repeat'; times: NumericExpr; body: StatementNode[]; blockId?: string }
  | { kind: 'while_loop'; condition: BooleanExpr; body: StatementNode[]; blockId?: string }
  | { kind: 'fn_call'; name: string; blockId?: string }
  | {
      kind: 'if_else';
      condition: BooleanExpr;
      thenBody: StatementNode[];
      elseBody: StatementNode[];
      blockId?: string;
    };

export interface OledDrawCommand {
  kind: 'text' | 'rect' | 'circle' | 'bar';
  x: number;
  y: number;
  text?: string;
  size?: number;
}

export interface DisplaySimState {
  lcdLines: [string, string];
  oledCommands: OledDrawCommand[];
  sevenSegDigit: string;
}

export interface ProgramAst {
  setupStatements: StatementNode[];
  loopStatements: StatementNode[];
  functions: Record<string, StatementNode[]>;
  digitalOutputPins: number[];
  pwmPins: number[];
  servoPins: number[];
  buzzerPins: number[];
  buttonPins: number[];
  slideSwitchPins: number[];
  analogPins: AnalogPinName[];
  ldrPins: AnalogPinName[];
  dhtPins: number[];
  sevenSegPins: number[];
  rgbConfigs: Array<{ rPin: number; gPin: number; bPin: number }>;
  motorConfigs: Array<{ dirPin: number; pwmPin: number }>;
  ultrasonicPairs: Array<{ trigPin: number; echoPin: number }>;
  usesLcd: boolean;
  usesOled: boolean;
  variables: string[];
  usesSerial: boolean;
}

export interface PinSimulationState {
  mode: 'idle' | 'digital' | 'pwm' | 'servo' | 'buzzer' | 'input';
  value: number;
}

export interface SavedProject {
  id: string;
  name: string;
  boardId: BoardId;
  workspaceState: Record<string, unknown>;
  createdAt?: number;
  updatedAt: number;
  source: 'cloud' | 'local';
}
