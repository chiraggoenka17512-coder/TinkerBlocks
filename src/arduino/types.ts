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

export type NumericExpr =
  | { kind: 'number'; value: number }
  | { kind: 'ultrasonic'; trigPin: number; echoPin: number };

export type BooleanExpr =
  | { kind: 'compare'; left: NumericExpr; op: CompareOperator; right: NumericExpr }
  | { kind: 'boolean'; value: boolean };

export type StatementNode =
  | { kind: 'led_digital'; pin: number; state: 'HIGH' | 'LOW'; blockId?: string }
  | { kind: 'pwm_write'; pin: number; value: NumericExpr; blockId?: string }
  | { kind: 'servo_move'; pin: number; angle: NumericExpr; blockId?: string }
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
  ultrasonicPairs: Array<{ trigPin: number; echoPin: number }>;
}

export interface PinSimulationState {
  mode: 'idle' | 'digital' | 'pwm' | 'servo';
  value: number; // 0 or 1 for digital, 0-255 for pwm, 0-180 for servo
}

export interface SavedProject {
  id: string;
  name: string;
  boardId: BoardId;
  workspaceState: Record<string, unknown>;
  updatedAt: number;
  source: 'cloud' | 'local';
}
