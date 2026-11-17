import type {
  BooleanExpr,
  CompareOperator,
  MathOperator,
  NumericExpr,
  ProgramAst,
  StatementNode,
} from './types';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 0, g: 229, b: 255 };
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function formatMathOp(op: MathOperator): string {
  switch (op) {
    case 'ADD':
      return '+';
    case 'SUB':
      return '-';
    case 'MUL':
      return '*';
    case 'DIV':
      return '/';
  }
}

function formatNumericExpr(
  expr: NumericExpr,
  clamp?: [number, number],
  usesRandomRef?: { value: boolean },
): string {
  switch (expr.kind) {
    case 'ultrasonic':
      return `readUltrasonicCm(${expr.trigPin}, ${expr.echoPin})`;
    case 'analog_read':
      return `analogRead(${expr.pin})`;
    case 'map_range':
      return `map(${formatNumericExpr(expr.value, undefined, usesRandomRef)}, ${expr.fromLow}, ${expr.fromHigh}, ${expr.toLow}, ${expr.toHigh})`;
    case 'math_op':
      return `(${formatNumericExpr(expr.left, undefined, usesRandomRef)} ${formatMathOp(expr.op)} ${formatNumericExpr(expr.right, undefined, usesRandomRef)})`;
    case 'random':
      if (usesRandomRef) usesRandomRef.value = true;
      return `random(${formatNumericExpr(expr.min, undefined, usesRandomRef)}, (${formatNumericExpr(expr.max, undefined, usesRandomRef)}) + 1)`;
    case 'var_get':
      return expr.name;
    case 'number': {
      const num = clamp
        ? Math.max(clamp[0], Math.min(clamp[1], Math.round(expr.value)))
        : expr.value;
      return String(num);
    }
  }
}

function formatOperator(op: CompareOperator): string {
  switch (op) {
    case 'LT':
      return '<';
    case 'LTE':
      return '<=';
    case 'GT':
      return '>';
    case 'GTE':
      return '>=';
    case 'EQ':
      return '==';
    case 'NEQ':
      return '!=';
  }
}

function formatBooleanExpr(
  expr: BooleanExpr,
  usesRandomRef?: { value: boolean },
): string {
  switch (expr.kind) {
    case 'boolean':
      return expr.value ? 'true' : 'false';
    case 'button_pressed':
      return `(digitalRead(${expr.pin}) == LOW)`;
    case 'logic_op':
      return `(${formatBooleanExpr(expr.left, usesRandomRef)} ${
        expr.op === 'AND' ? '&&' : '||'
      } ${formatBooleanExpr(expr.right, usesRandomRef)})`;
    case 'logic_not':
      return `!(${formatBooleanExpr(expr.operand, usesRandomRef)})`;
    case 'compare':
      return `(${formatNumericExpr(expr.left, undefined, usesRandomRef)} ${formatOperator(
        expr.op,
      )} ${formatNumericExpr(expr.right, undefined, usesRandomRef)})`;
  }
}

function emitStatements(
  stmts: StatementNode[],
  indentLevel: number,
  loopVarDepth: number,
  usesRandomRef: { value: boolean },
): string[] {
  const pad = '  '.repeat(indentLevel);
  const lines: string[] = [];

  for (const stmt of stmts) {
    switch (stmt.kind) {
      case 'led_digital':
        lines.push(`${pad}digitalWrite(${stmt.pin}, ${stmt.state});`);
        break;

      case 'pwm_write': {
        const val = formatNumericExpr(stmt.value, [0, 255], usesRandomRef);
        lines.push(`${pad}analogWrite(${stmt.pin}, constrain(${val}, 0, 255));`);
        break;
      }

      case 'rgb_led': {
        const { r, g, b } = hexToRgb(stmt.colorHex);
        lines.push(`${pad}analogWrite(${stmt.rPin}, ${r});`);
        lines.push(`${pad}analogWrite(${stmt.gPin}, ${g});`);
        lines.push(`${pad}analogWrite(${stmt.bPin}, ${b});`);
        break;
      }

      case 'dc_motor': {
        const speed = formatNumericExpr(stmt.speed, [0, 255], usesRandomRef);
        lines.push(
          `${pad}digitalWrite(${stmt.dirPin}, ${
            stmt.direction === 'FORWARD' ? 'HIGH' : 'LOW'
          });`,
        );
        lines.push(`${pad}analogWrite(${stmt.pwmPin}, constrain(${speed}, 0, 255));`);
        break;
      }

      case 'servo_move': {
        const angle = formatNumericExpr(stmt.angle, [0, 180], usesRandomRef);
        lines.push(`${pad}servo_pin${stmt.pin}.write(constrain(${angle}, 0, 180));`);
        break;
      }

      case 'buzzer_tone': {
        const freq = formatNumericExpr(stmt.frequency, [50, 4000], usesRandomRef);
        if (stmt.durationSec === null) {
          lines.push(`${pad}tone(${stmt.pin}, ${freq});`);
        } else {
          const msExpr =
            stmt.durationSec.kind === 'number'
              ? String(Math.max(20, Math.round(stmt.durationSec.value * 1000)))
              : `(unsigned long)(${formatNumericExpr(stmt.durationSec, undefined, usesRandomRef)} * 1000)`;
          lines.push(`${pad}tone(${stmt.pin}, ${freq}, ${msExpr});`);
          lines.push(`${pad}delay(${msExpr});`);
        }
        break;
      }

      case 'buzzer_stop':
        lines.push(`${pad}noTone(${stmt.pin});`);
        break;

      case 'var_set':
        lines.push(
          `${pad}${stmt.name} = ${formatNumericExpr(stmt.value, undefined, usesRandomRef)};`,
        );
        break;

      case 'var_change':
        lines.push(
          `${pad}${stmt.name} += ${formatNumericExpr(stmt.delta, undefined, usesRandomRef)};`,
        );
        break;

      case 'serial_print': {
        const safeLabel = stmt.label.replace(/"/g, '\\"');
        lines.push(`${pad}Serial.print("${safeLabel}: ");`);
        lines.push(
          `${pad}Serial.println(${formatNumericExpr(stmt.value, undefined, usesRandomRef)});`,
        );
        break;
      }

      case 'wait_sec': {
        if (stmt.seconds.kind === 'number') {
          const ms = Math.max(0, Math.round(stmt.seconds.value * 1000));
          lines.push(`${pad}delay(${ms});`);
        } else {
          lines.push(
            `${pad}delay((unsigned long)(${formatNumericExpr(
              stmt.seconds,
              undefined,
              usesRandomRef,
            )} * 1000));`,
          );
        }
        break;
      }

      case 'repeat': {
        const varNames = ['i', 'j', 'k', 'm', 'n'];
        const varName = varNames[loopVarDepth] ?? `idx_${loopVarDepth}`;
        const count =
          stmt.times.kind === 'number'
            ? String(Math.max(0, Math.round(stmt.times.value)))
            : formatNumericExpr(stmt.times, undefined, usesRandomRef);
        lines.push(`${pad}for (int ${varName} = 0; ${varName} < ${count}; ${varName}++) {`);
        lines.push(...emitStatements(stmt.body, indentLevel + 1, loopVarDepth + 1, usesRandomRef));
        lines.push(`${pad}}`);
        break;
      }

      case 'if_else': {
        lines.push(`${pad}if ${formatBooleanExpr(stmt.condition, usesRandomRef)} {`);
        lines.push(...emitStatements(stmt.thenBody, indentLevel + 1, loopVarDepth, usesRandomRef));
        if (stmt.elseBody.length > 0) {
          lines.push(`${pad}} else {`);
          lines.push(...emitStatements(stmt.elseBody, indentLevel + 1, loopVarDepth, usesRandomRef));
        }
        lines.push(`${pad}}`);
        break;
      }
    }
  }

  return lines;
}

export function generateArduinoCpp(ast: ProgramAst): string {
  const lines: string[] = [];
  const usesRandomRef = { value: false };

  const setupLines = emitStatements(ast.setupStatements, 1, 0, usesRandomRef);
  const loopLines = emitStatements(ast.loopStatements, 1, 0, usesRandomRef);

  if (ast.servoPins.length > 0) {
    lines.push('#include <Servo.h>');
    lines.push('');
    for (const pin of ast.servoPins) {
      lines.push(`Servo servo_pin${pin};`);
    }
    lines.push('');
  }

  if (ast.variables.length > 0) {
    for (const v of ast.variables) {
      lines.push(`int ${v} = 0;`);
    }
    lines.push('');
  }

  if (ast.ultrasonicPairs.length > 0) {
    lines.push('long readUltrasonicCm(int trigPin, int echoPin) {');
    lines.push('  digitalWrite(trigPin, LOW);');
    lines.push('  delayMicroseconds(2);');
    lines.push('  digitalWrite(trigPin, HIGH);');
    lines.push('  delayMicroseconds(10);');
    lines.push('  digitalWrite(trigPin, LOW);');
    lines.push('  long duration = pulseIn(echoPin, HIGH, 30000);');
    lines.push('  if (duration == 0) return 400;');
    lines.push('  return duration / 58;');
    lines.push('}');
    lines.push('');
  }

  lines.push('void setup() {');
  const setupPinsDone = new Set<string>();

  if (ast.usesSerial) {
    lines.push('  Serial.begin(115200);');
  }
  if (usesRandomRef.value) {
    lines.push('  randomSeed(analogRead(A0));');
  }

  for (const pin of ast.digitalOutputPins) {
    lines.push(`  pinMode(${pin}, OUTPUT);`);
    setupPinsDone.add(`OUT:${pin}`);
  }
  for (const pin of ast.pwmPins) {
    if (!setupPinsDone.has(`OUT:${pin}`)) {
      lines.push(`  pinMode(${pin}, OUTPUT);`);
      setupPinsDone.add(`OUT:${pin}`);
    }
  }
  for (const pin of ast.buzzerPins) {
    if (!setupPinsDone.has(`OUT:${pin}`)) {
      lines.push(`  pinMode(${pin}, OUTPUT);`);
      setupPinsDone.add(`OUT:${pin}`);
    }
  }
  for (const pin of ast.buttonPins) {
    if (!setupPinsDone.has(`INP:${pin}`)) {
      lines.push(`  pinMode(${pin}, INPUT_PULLUP);`);
      setupPinsDone.add(`INP:${pin}`);
    }
  }
  for (const pair of ast.ultrasonicPairs) {
    if (!setupPinsDone.has(`OUT:${pair.trigPin}`)) {
      lines.push(`  pinMode(${pair.trigPin}, OUTPUT);`);
      setupPinsDone.add(`OUT:${pair.trigPin}`);
    }
    if (!setupPinsDone.has(`IN:${pair.echoPin}`)) {
      lines.push(`  pinMode(${pair.echoPin}, INPUT);`);
      setupPinsDone.add(`IN:${pair.echoPin}`);
    }
  }
  for (const pin of ast.servoPins) {
    lines.push(`  servo_pin${pin}.attach(${pin});`);
  }

  if (setupLines.length > 0) {
    if (
      setupPinsDone.size > 0 ||
      ast.servoPins.length > 0 ||
      ast.usesSerial ||
      usesRandomRef.value
    ) {
      lines.push('');
    }
    lines.push(...setupLines);
  }
  lines.push('}');
  lines.push('');

  lines.push('void loop() {');
  if (loopLines.length > 0) {
    lines.push(...loopLines);
  } else {
    lines.push('  // Drag blocks inside "Forever (loop)" to run continuously');
  }
  lines.push('}');

  return lines.join('\n');
}
