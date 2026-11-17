import * as Blockly from 'blockly';
import type {
  AnalogPinName,
  BooleanExpr,
  CompareOperator,
  LogicOperator,
  MathOperator,
  NumericExpr,
  ProgramAst,
  StatementNode,
} from './types';

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeVarName(raw: unknown): string {
  const cleaned = String(raw ?? 'counter')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^(\d)/, '_$1')
    .slice(0, 32);
  return cleaned || 'counter';
}

interface AstCollectors {
  digitalPins: Set<number>;
  pwmPins: Set<number>;
  servoPins: Set<number>;
  buzzerPins: Set<number>;
  buttonPins: Set<number>;
  analogPins: Set<AnalogPinName>;
  rgbConfigs: Map<string, { rPin: number; gPin: number; bPin: number }>;
  motorConfigs: Map<string, { dirPin: number; pwmPin: number }>;
  ultrasonics: Map<string, { trigPin: number; echoPin: number }>;
  variables: Set<string>;
  usesSerial: boolean;
}

function parseNumericExpr(
  block: Blockly.Block | null,
  fallback: number,
  collectors: AstCollectors,
): NumericExpr {
  if (!block) return { kind: 'number', value: fallback };

  switch (block.type) {
    case 'math_number': {
      const raw = Number(block.getFieldValue('NUM'));
      return { kind: 'number', value: Number.isFinite(raw) ? raw : fallback };
    }

    case 'arduino_ultrasonic_read': {
      const trigPin = clampInt(block.getFieldValue('TRIG'), 9, 2, 13);
      const echoPin = clampInt(block.getFieldValue('ECHO'), 10, 2, 13);
      collectors.ultrasonics.set(`${trigPin}:${echoPin}`, { trigPin, echoPin });
      return { kind: 'ultrasonic', trigPin, echoPin };
    }

    case 'arduino_analog_read': {
      const rawPin = String(block.getFieldValue('PIN') || 'A0');
      const pin = (['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].includes(rawPin)
        ? rawPin
        : 'A0') as AnalogPinName;
      collectors.analogPins.add(pin);
      return { kind: 'analog_read', pin };
    }

    case 'arduino_map_range': {
      const value = parseNumericExpr(block.getInputTargetBlock('VALUE'), 0, collectors);
      const fromLow = Number(block.getFieldValue('FROM_LOW')) || 0;
      const fromHigh = Number(block.getFieldValue('FROM_HIGH')) || 1023;
      const toLow = Number(block.getFieldValue('TO_LOW')) || 0;
      const toHigh = Number(block.getFieldValue('TO_HIGH')) || 180;
      return { kind: 'map_range', value, fromLow, fromHigh, toLow, toHigh };
    }

    case 'arduino_map_analog': {
      const value = parseNumericExpr(block.getInputTargetBlock('VALUE'), 0, collectors);
      const maxOut = clampInt(block.getFieldValue('MAX_OUT'), 180, 1, 1023);
      return {
        kind: 'map_range',
        value,
        fromLow: 0,
        fromHigh: 1023,
        toLow: 0,
        toHigh: maxOut,
      };
    }

    case 'arduino_math_op': {
      const op = (block.getFieldValue('OP') as MathOperator) || 'ADD';
      const left = parseNumericExpr(block.getInputTargetBlock('LEFT'), 0, collectors);
      const right = parseNumericExpr(block.getInputTargetBlock('RIGHT'), 1, collectors);
      return { kind: 'math_op', left, op, right };
    }

    case 'arduino_random': {
      const min = parseNumericExpr(block.getInputTargetBlock('MIN'), 1, collectors);
      const max = parseNumericExpr(block.getInputTargetBlock('MAX'), 10, collectors);
      return { kind: 'random', min, max };
    }

    case 'arduino_var_get': {
      const name = sanitizeVarName(block.getFieldValue('VAR'));
      collectors.variables.add(name);
      return { kind: 'var_get', name };
    }

    default:
      return { kind: 'number', value: fallback };
  }
}

function parseBooleanExpr(
  block: Blockly.Block | null,
  collectors: AstCollectors,
): BooleanExpr {
  if (!block) return { kind: 'boolean', value: true };

  switch (block.type) {
    case 'arduino_compare': {
      const op = (block.getFieldValue('OP') as CompareOperator) || 'LT';
      const left = parseNumericExpr(block.getInputTargetBlock('LEFT'), 0, collectors);
      const right = parseNumericExpr(block.getInputTargetBlock('RIGHT'), 20, collectors);
      return { kind: 'compare', left, op, right };
    }

    case 'arduino_logic_op': {
      const op = (block.getFieldValue('OP') as LogicOperator) || 'AND';
      const left = parseBooleanExpr(block.getInputTargetBlock('LEFT'), collectors);
      const right = parseBooleanExpr(block.getInputTargetBlock('RIGHT'), collectors);
      return { kind: 'logic_op', left, op, right };
    }

    case 'arduino_logic_not': {
      const operand = parseBooleanExpr(block.getInputTargetBlock('OPERAND'), collectors);
      return { kind: 'logic_not', operand };
    }

    case 'arduino_button_pressed': {
      const pin = clampInt(block.getFieldValue('PIN'), 2, 2, 13);
      collectors.buttonPins.add(pin);
      return { kind: 'button_pressed', pin };
    }

    default:
      return { kind: 'boolean', value: true };
  }
}

function parseStatementChain(
  firstBlock: Blockly.Block | null,
  collectors: AstCollectors,
): StatementNode[] {
  const result: StatementNode[] = [];
  let current = firstBlock;

  while (current) {
    switch (current.type) {
      case 'arduino_led_digital': {
        const pin = clampInt(current.getFieldValue('PIN'), 13, 2, 13);
        const state = current.getFieldValue('STATE') === 'LOW' ? 'LOW' : 'HIGH';
        collectors.digitalPins.add(pin);
        result.push({ kind: 'led_digital', pin, state, blockId: current.id });
        break;
      }

      case 'arduino_pwm_write': {
        const pin = clampInt(current.getFieldValue('PIN'), 9, 3, 11);
        const value = parseNumericExpr(
          current.getInputTargetBlock('VALUE'),
          128,
          collectors,
        );
        collectors.pwmPins.add(pin);
        result.push({ kind: 'pwm_write', pin, value, blockId: current.id });
        break;
      }

      case 'arduino_rgb_led': {
        const rPin = clampInt(current.getFieldValue('R_PIN'), 9, 3, 11);
        const gPin = clampInt(current.getFieldValue('G_PIN'), 10, 3, 11);
        const bPin = clampInt(current.getFieldValue('B_PIN'), 11, 3, 11);
        const colorHex = String(current.getFieldValue('COLOR') || '#00E5FF');
        collectors.pwmPins.add(rPin);
        collectors.pwmPins.add(gPin);
        collectors.pwmPins.add(bPin);
        collectors.rgbConfigs.set(`${rPin}:${gPin}:${bPin}`, { rPin, gPin, bPin });
        result.push({
          kind: 'rgb_led',
          rPin,
          gPin,
          bPin,
          colorHex,
          blockId: current.id,
        });
        break;
      }

      case 'arduino_dc_motor': {
        const dirPin = clampInt(current.getFieldValue('DIR_PIN'), 4, 2, 13);
        const pwmPin = clampInt(current.getFieldValue('PWM_PIN'), 5, 3, 11);
        const direction =
          current.getFieldValue('DIRECTION') === 'BACKWARD' ? 'BACKWARD' : 'FORWARD';
        const speed = parseNumericExpr(
          current.getInputTargetBlock('SPEED'),
          200,
          collectors,
        );
        collectors.digitalPins.add(dirPin);
        collectors.pwmPins.add(pwmPin);
        collectors.motorConfigs.set(`${dirPin}:${pwmPin}`, { dirPin, pwmPin });
        result.push({
          kind: 'dc_motor',
          dirPin,
          pwmPin,
          direction,
          speed,
          blockId: current.id,
        });
        break;
      }

      case 'arduino_servo_move': {
        const pin = clampInt(current.getFieldValue('PIN'), 6, 2, 13);
        const angle = parseNumericExpr(
          current.getInputTargetBlock('ANGLE'),
          90,
          collectors,
        );
        collectors.servoPins.add(pin);
        result.push({ kind: 'servo_move', pin, angle, blockId: current.id });
        break;
      }

      case 'arduino_buzzer_note': {
        const pin = clampInt(current.getFieldValue('PIN'), 8, 2, 13);
        const freq = clampInt(current.getFieldValue('NOTE'), 262, 80, 4000);
        const durationSec = parseNumericExpr(
          current.getInputTargetBlock('DURATION'),
          0.5,
          collectors,
        );
        collectors.buzzerPins.add(pin);
        result.push({
          kind: 'buzzer_tone',
          pin,
          frequency: { kind: 'number', value: freq },
          durationSec,
          blockId: current.id,
        });
        break;
      }

      case 'arduino_buzzer_tone_continuous': {
        const pin = clampInt(current.getFieldValue('PIN'), 8, 2, 13);
        const frequency = parseNumericExpr(
          current.getInputTargetBlock('FREQ'),
          440,
          collectors,
        );
        collectors.buzzerPins.add(pin);
        result.push({
          kind: 'buzzer_tone',
          pin,
          frequency,
          durationSec: null,
          blockId: current.id,
        });
        break;
      }

      case 'arduino_buzzer_tone': {
        const pin = clampInt(current.getFieldValue('PIN'), 8, 2, 13);
        const frequency = parseNumericExpr(
          current.getInputTargetBlock('FREQ'),
          523,
          collectors,
        );
        const durationSec = parseNumericExpr(
          current.getInputTargetBlock('DURATION'),
          0.25,
          collectors,
        );
        collectors.buzzerPins.add(pin);
        result.push({
          kind: 'buzzer_tone',
          pin,
          frequency,
          durationSec,
          blockId: current.id,
        });
        break;
      }

      case 'arduino_buzzer_stop': {
        const pin = clampInt(current.getFieldValue('PIN'), 8, 2, 13);
        collectors.buzzerPins.add(pin);
        result.push({ kind: 'buzzer_stop', pin, blockId: current.id });
        break;
      }

      case 'arduino_var_set': {
        const name = sanitizeVarName(current.getFieldValue('VAR'));
        const value = parseNumericExpr(
          current.getInputTargetBlock('VALUE'),
          0,
          collectors,
        );
        collectors.variables.add(name);
        result.push({ kind: 'var_set', name, value, blockId: current.id });
        break;
      }

      case 'arduino_var_change': {
        const name = sanitizeVarName(current.getFieldValue('VAR'));
        const delta = parseNumericExpr(
          current.getInputTargetBlock('DELTA'),
          1,
          collectors,
        );
        collectors.variables.add(name);
        result.push({ kind: 'var_change', name, delta, blockId: current.id });
        break;
      }

      case 'arduino_serial_print': {
        const label = String(current.getFieldValue('LABEL') || 'Value').slice(0, 40);
        const value = parseNumericExpr(
          current.getInputTargetBlock('VALUE'),
          0,
          collectors,
        );
        collectors.usesSerial = true;
        result.push({ kind: 'serial_print', label, value, blockId: current.id });
        break;
      }

      case 'arduino_wait': {
        const seconds = parseNumericExpr(
          current.getInputTargetBlock('SECONDS'),
          1,
          collectors,
        );
        result.push({ kind: 'wait_sec', seconds, blockId: current.id });
        break;
      }

      case 'arduino_repeat': {
        const times = parseNumericExpr(
          current.getInputTargetBlock('TIMES'),
          5,
          collectors,
        );
        const body = parseStatementChain(current.getInputTargetBlock('DO'), collectors);
        result.push({ kind: 'repeat', times, body, blockId: current.id });
        break;
      }

      case 'arduino_if_else': {
        const condition = parseBooleanExpr(
          current.getInputTargetBlock('CONDITION'),
          collectors,
        );
        const thenBody = parseStatementChain(current.getInputTargetBlock('THEN'), collectors);
        const elseBody = parseStatementChain(current.getInputTargetBlock('ELSE'), collectors);
        result.push({
          kind: 'if_else',
          condition,
          thenBody,
          elseBody,
          blockId: current.id,
        });
        break;
      }

      default:
        break;
    }

    current = current.getNextBlock();
  }

  return result;
}

export function parseWorkspaceToAst(workspace: Blockly.Workspace): ProgramAst {
  const collectors: AstCollectors = {
    digitalPins: new Set<number>(),
    pwmPins: new Set<number>(),
    servoPins: new Set<number>(),
    buzzerPins: new Set<number>(),
    buttonPins: new Set<number>(),
    analogPins: new Set<AnalogPinName>(),
    rgbConfigs: new Map(),
    motorConfigs: new Map(),
    ultrasonics: new Map(),
    variables: new Set<string>(),
    usesSerial: false,
  };

  const setupStatements: StatementNode[] = [];
  const loopStatements: StatementNode[] = [];

  const topBlocks = workspace.getTopBlocks(true);
  for (const block of topBlocks) {
    if (block.type === 'arduino_on_start') {
      setupStatements.push(
        ...parseStatementChain(block.getInputTargetBlock('DO'), collectors),
      );
    } else if (block.type === 'arduino_forever') {
      loopStatements.push(
        ...parseStatementChain(block.getInputTargetBlock('DO'), collectors),
      );
    }
  }

  return {
    setupStatements,
    loopStatements,
    digitalOutputPins: Array.from(collectors.digitalPins).sort((a, b) => a - b),
    pwmPins: Array.from(collectors.pwmPins).sort((a, b) => a - b),
    servoPins: Array.from(collectors.servoPins).sort((a, b) => a - b),
    buzzerPins: Array.from(collectors.buzzerPins).sort((a, b) => a - b),
    buttonPins: Array.from(collectors.buttonPins).sort((a, b) => a - b),
    analogPins: Array.from(collectors.analogPins).sort(),
    rgbConfigs: Array.from(collectors.rgbConfigs.values()),
    motorConfigs: Array.from(collectors.motorConfigs.values()),
    ultrasonicPairs: Array.from(collectors.ultrasonics.values()),
    variables: Array.from(collectors.variables).sort(),
    usesSerial: collectors.usesSerial,
  };
}
