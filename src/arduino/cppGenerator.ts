import type {
  BooleanExpr,
  CompareOperator,
  NumericExpr,
  ProgramAst,
  StatementNode,
} from './types';

function formatNumericExpr(expr: NumericExpr, clamp?: [number, number]): string {
  if (expr.kind === 'ultrasonic') {
    return `readUltrasonicCm(${expr.trigPin}, ${expr.echoPin})`;
  }
  const num = clamp
    ? Math.max(clamp[0], Math.min(clamp[1], Math.round(expr.value)))
    : expr.value;
  return String(num);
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

function formatBooleanExpr(expr: BooleanExpr): string {
  if (expr.kind === 'boolean') return expr.value ? 'true' : 'false';
  return `${formatNumericExpr(expr.left)} ${formatOperator(expr.op)} ${formatNumericExpr(expr.right)}`;
}

function emitStatements(
  stmts: StatementNode[],
  indentLevel: number,
  loopVarDepth: number,
): string[] {
  const pad = '  '.repeat(indentLevel);
  const lines: string[] = [];

  for (const stmt of stmts) {
    switch (stmt.kind) {
      case 'led_digital':
        lines.push(`${pad}digitalWrite(${stmt.pin}, ${stmt.state});`);
        break;

      case 'pwm_write': {
        const val = formatNumericExpr(stmt.value, [0, 255]);
        lines.push(`${pad}analogWrite(${stmt.pin}, ${val});`);
        break;
      }

      case 'servo_move': {
        const angle = formatNumericExpr(stmt.angle, [0, 180]);
        lines.push(`${pad}servo_pin${stmt.pin}.write(${angle});`);
        break;
      }

      case 'wait_sec': {
        if (stmt.seconds.kind === 'number') {
          const ms = Math.max(0, Math.round(stmt.seconds.value * 1000));
          lines.push(`${pad}delay(${ms});`);
        } else {
          lines.push(`${pad}delay((unsigned long)(${formatNumericExpr(stmt.seconds)} * 1000));`);
        }
        break;
      }

      case 'repeat': {
        const varNames = ['i', 'j', 'k', 'm', 'n'];
        const varName = varNames[loopVarDepth] ?? `idx_${loopVarDepth}`;
        const count =
          stmt.times.kind === 'number'
            ? String(Math.max(0, Math.round(stmt.times.value)))
            : formatNumericExpr(stmt.times);
        lines.push(`${pad}for (int ${varName} = 0; ${varName} < ${count}; ${varName}++) {`);
        lines.push(...emitStatements(stmt.body, indentLevel + 1, loopVarDepth + 1));
        lines.push(`${pad}}`);
        break;
      }

      case 'if_else': {
        lines.push(`${pad}if (${formatBooleanExpr(stmt.condition)}) {`);
        lines.push(...emitStatements(stmt.thenBody, indentLevel + 1, loopVarDepth));
        if (stmt.elseBody.length > 0) {
          lines.push(`${pad}} else {`);
          lines.push(...emitStatements(stmt.elseBody, indentLevel + 1, loopVarDepth));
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

  if (ast.servoPins.length > 0) {
    lines.push('#include <Servo.h>');
    lines.push('');
    for (const pin of ast.servoPins) {
      lines.push(`Servo servo_pin${pin};`);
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

  if (ast.setupStatements.length > 0) {
    if (setupPinsDone.size > 0 || ast.servoPins.length > 0) {
      lines.push('');
    }
    lines.push(...emitStatements(ast.setupStatements, 1, 0));
  }
  lines.push('}');
  lines.push('');

  lines.push('void loop() {');
  if (ast.loopStatements.length > 0) {
    lines.push(...emitStatements(ast.loopStatements, 1, 0));
  } else {
    lines.push('  // Drag blocks inside "Forever (loop)" to run continuously');
  }
  lines.push('}');

  return lines.join('\n');
}
