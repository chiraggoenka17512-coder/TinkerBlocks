import * as Blockly from 'blockly';
import type {
  BooleanExpr,
  CompareOperator,
  NumericExpr,
  ProgramAst,
  StatementNode,
} from './types';

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function parseNumericExpr(
  block: Blockly.Block | null,
  fallback: number,
  ultrasonics: Map<string, { trigPin: number; echoPin: number }>,
): NumericExpr {
  if (!block) return { kind: 'number', value: fallback };

  if (block.type === 'math_number') {
    const raw = Number(block.getFieldValue('NUM'));
    return { kind: 'number', value: Number.isFinite(raw) ? raw : fallback };
  }

  if (block.type === 'arduino_ultrasonic_read') {
    const trigPin = clampInt(block.getFieldValue('TRIG'), 9, 2, 13);
    const echoPin = clampInt(block.getFieldValue('ECHO'), 10, 2, 13);
    ultrasonics.set(`${trigPin}:${echoPin}`, { trigPin, echoPin });
    return { kind: 'ultrasonic', trigPin, echoPin };
  }

  return { kind: 'number', value: fallback };
}

function parseBooleanExpr(
  block: Blockly.Block | null,
  ultrasonics: Map<string, { trigPin: number; echoPin: number }>,
): BooleanExpr {
  if (!block) return { kind: 'boolean', value: true };

  if (block.type === 'arduino_compare') {
    const op = (block.getFieldValue('OP') as CompareOperator) || 'LT';
    const left = parseNumericExpr(block.getInputTargetBlock('LEFT'), 0, ultrasonics);
    const right = parseNumericExpr(block.getInputTargetBlock('RIGHT'), 20, ultrasonics);
    return { kind: 'compare', left, op, right };
  }

  return { kind: 'boolean', value: true };
}

function parseStatementChain(
  firstBlock: Blockly.Block | null,
  collectors: {
    digitalPins: Set<number>;
    pwmPins: Set<number>;
    servoPins: Set<number>;
    ultrasonics: Map<string, { trigPin: number; echoPin: number }>;
  },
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
          collectors.ultrasonics,
        );
        collectors.pwmPins.add(pin);
        result.push({ kind: 'pwm_write', pin, value, blockId: current.id });
        break;
      }

      case 'arduino_servo_move': {
        const pin = clampInt(current.getFieldValue('PIN'), 6, 2, 13);
        const angle = parseNumericExpr(
          current.getInputTargetBlock('ANGLE'),
          90,
          collectors.ultrasonics,
        );
        collectors.servoPins.add(pin);
        result.push({ kind: 'servo_move', pin, angle, blockId: current.id });
        break;
      }

      case 'arduino_wait': {
        const seconds = parseNumericExpr(
          current.getInputTargetBlock('SECONDS'),
          1,
          collectors.ultrasonics,
        );
        result.push({ kind: 'wait_sec', seconds, blockId: current.id });
        break;
      }

      case 'arduino_repeat': {
        const times = parseNumericExpr(
          current.getInputTargetBlock('TIMES'),
          5,
          collectors.ultrasonics,
        );
        const body = parseStatementChain(current.getInputTargetBlock('DO'), collectors);
        result.push({ kind: 'repeat', times, body, blockId: current.id });
        break;
      }

      case 'arduino_if_else': {
        const condition = parseBooleanExpr(
          current.getInputTargetBlock('CONDITION'),
          collectors.ultrasonics,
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
  const digitalPins = new Set<number>();
  const pwmPins = new Set<number>();
  const servoPins = new Set<number>();
  const ultrasonics = new Map<string, { trigPin: number; echoPin: number }>();

  const collectors = { digitalPins, pwmPins, servoPins, ultrasonics };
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
    digitalOutputPins: Array.from(digitalPins).sort((a, b) => a - b),
    pwmPins: Array.from(pwmPins).sort((a, b) => a - b),
    servoPins: Array.from(servoPins).sort((a, b) => a - b),
    ultrasonicPairs: Array.from(ultrasonics.values()),
  };
}
