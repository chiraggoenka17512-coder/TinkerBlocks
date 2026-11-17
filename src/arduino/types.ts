export type BoardId = 'uno-hc05' | 'nano' | 'esp32-ble';

export interface BoardProfile {
  id: BoardId;
  label: string;
  shortLabel: string;
  transport: 'serial' | 'ble';
  baudRate: number;
  mcuLabel: string;
  uploadHint: string;
}

export const BOARD_PROFILES: Record<BoardId, BoardProfile> = {
  'uno-hc05': {
    id: 'uno-hc05',
    label: 'Arduino Uno (HC-05 Bluetooth)',
    shortLabel: 'Uno · HC-05',
    transport: 'serial',
    baudRate: 115200,
    mcuLabel: 'ATmega328P',
    uploadHint: 'Press Reset on your Arduino now if uploading via HC-05',
  },
  nano: {
    id: 'nano',
    label: 'Arduino Nano',
    shortLabel: 'Nano · USB/Serial',
    transport: 'serial',
    baudRate: 115200,
    mcuLabel: 'ATmega328P',
    uploadHint: 'Auto-resetting via DTR/RTS over 115200 baud serial',
  },
  'esp32-ble': {
    id: 'esp32-ble',
    label: 'ESP32 (BLE)',
    shortLabel: 'ESP32 · BLE',
    transport: 'ble',
    baudRate: 115200,
    mcuLabel: 'ESP32',
    uploadHint: 'Streaming program payload over Bluetooth Low Energy GATT',
  },
};

export type CompareOperator = 'LT' | 'LTE' | 'GT' | 'GTE' | 'EQ' | 'NEQ';
export type MathOperator = 'ADD' | 'SUB' | 'MUL' | 'DIV';
export type LogicOperator = 'AND' | 'OR';
export type AnalogPinName = 'A0' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5';

export type NumericExpr =
  | { kind: 'number'; value: number }
  | { kind: 'ultrasonic'; trigPin: number; echoPin: number }
  | { kind: 'analog_read'; pin: AnalogPinName }
  | {
      kind: 'map_range';
      value: NumericExpr;
      fromLow: number;
      fromHigh: number;
      toLow: number;
      toHigh: number;
    }
  | { kind: 'math_op'; left: NumericExpr; op: MathOperator; right: NumericExpr }
  | { kind: 'random'; min: NumericExpr; max: NumericExpr }
  | { kind: 'var_get'; name: string };

export type BooleanExpr =
  | { kind: 'compare'; left: NumericExpr; op: CompareOperator; right: NumericExpr }
  | { kind: 'logic_op'; left: BooleanExpr; op: LogicOperator; right: BooleanExpr }
  | { kind: 'logic_not'; operand: BooleanExpr }
  | { kind: 'button_pressed'; pin: number }
  | { kind: 'boolean'; value: boolean };

export type StatementNode =
  | { kind: 'led_digital'; pin: number; state: 'HIGH' | 'LOW'; blockId?: string }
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
  | { kind: 'buzzer_stop'; pin: number; blockId?: string }
  | { kind: 'var_set'; name: string; value: NumericExpr; blockId?: string }
  | { kind: 'var_change'; name: string; delta: NumericExpr; blockId?: string }
  | { kind: 'serial_print'; label: string; value: NumericExpr; blockId?: string }
  | { kind: 'wait_sec'; seconds: NumericExpr; blockId?: string }
  | { kind: 'repeat'; times: NumericExpr; body: StatementNode[]; blockId?: string }
  | {
      kind: 'if_else';
      condition: BooleanExpr;
      thenBody: StatementNode[];
      elseBody: StatementNode[];
      blockId?: string;
    };

export interface ProgramAst {
  setupStatements: StatementNode[];
  loopStatements: StatementNode[];
  digitalOutputPins: number[];
  pwmPins: number[];
  servoPins: number[];
  buzzerPins: number[];
  buttonPins: number[];
  analogPins: AnalogPinName[];
  rgbConfigs: Array<{ rPin: number; gPin: number; bPin: number }>;
  motorConfigs: Array<{ dirPin: number; pwmPin: number }>;
  ultrasonicPairs: Array<{ trigPin: number; echoPin: number }>;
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
