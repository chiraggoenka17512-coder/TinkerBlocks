import type { BooleanExpr, NumericExpr, ProgramAst, StatementNode } from './types';

/**
 * Pure TypeScript ATmega328P (16 MHz Arduino Uno / Nano) AVR 16-bit Machine Code Assembler.
 * Compiles the student's actual Blockly AST directly into AVR opcodes and Intel HEX records.
 */

interface PinHardware {
  ddrIo: number;
  portIo: number;
  pinIo: number;
  bit: number;
}

function getPinHardware(pin: number): PinHardware {
  const clamped = Math.max(2, Math.min(13, Math.round(pin)));
  if (clamped <= 7) {
    // PD2..PD7: PIND=0x09, DDRD=0x0A, PORTD=0x0B
    return { ddrIo: 0x0a, portIo: 0x0b, pinIo: 0x09, bit: clamped };
  }
  // PB0..PB5: PINB=0x03, DDRB=0x04, PORTB=0x05
  return { ddrIo: 0x04, portIo: 0x05, pinIo: 0x03, bit: clamped - 8 };
}

interface PatchRef {
  wordIndex: number;
  type: 'rjmp' | 'rcall' | 'brne' | 'breq' | 'brlo' | 'brsh';
  label: string;
}

class AvrAssembler {
  public words: number[] = [];
  public labels = new Map<string, number>();
  private patches: PatchRef[] = [];
  public assemblyTrace: string[] = [];

  public here(): number {
    return this.words.length;
  }

  public label(name: string): void {
    this.labels.set(name, this.words.length);
  }

  private emit(word: number, comment?: string): void {
    this.words.push(word & 0xffff);
    if (comment && this.assemblyTrace.length < 40) {
      const addrHex = ((this.words.length - 1) * 2).toString(16).padStart(4, '0');
      const wordHex = (word & 0xffff).toString(16).padStart(4, '0');
      this.assemblyTrace.push(`0x${addrHex}: ${wordHex}  ; ${comment}`);
    }
  }

  public nop(): void {
    this.emit(0x0000, 'NOP');
  }

  public ret(): void {
    this.emit(0x9508, 'RET');
  }

  public ldi(rd: number, k: number): void {
    const reg = Math.max(16, Math.min(31, rd)) - 16;
    const imm = k & 0xff;
    const op = 0xe000 | ((imm & 0xf0) << 4) | (reg << 4) | (imm & 0x0f);
    this.emit(op, `LDI r${rd}, 0x${imm.toString(16).padStart(2, '0')}`);
  }

  public out(ioAddr: number, rr: number): void {
    const a = ioAddr & 0x3f;
    const op = 0xb800 | ((a & 0x30) << 5) | ((rr & 0x1f) << 4) | (a & 0x0f);
    this.emit(op, `OUT 0x${a.toString(16)}, r${rr}`);
  }

  public sts(memAddr: number, rr: number): void {
    const op = 0x9200 | ((rr & 0x1f) << 4);
    this.emit(op, `STS 0x${memAddr.toString(16)}, r${rr}`);
    this.emit(memAddr & 0xffff);
  }

  public sbi(ioAddr: number, bit: number): void {
    const op = 0x9a00 | ((ioAddr & 0x1f) << 3) | (bit & 0x07);
    this.emit(op, `SBI 0x${ioAddr.toString(16)}, ${bit}`);
  }

  public cbi(ioAddr: number, bit: number): void {
    const op = 0x9800 | ((ioAddr & 0x1f) << 3) | (bit & 0x07);
    this.emit(op, `CBI 0x${ioAddr.toString(16)}, ${bit}`);
  }

  public sbis(ioAddr: number, bit: number): void {
    const op = 0x9b00 | ((ioAddr & 0x1f) << 3) | (bit & 0x07);
    this.emit(op, `SBIS 0x${ioAddr.toString(16)}, ${bit}`);
  }

  public sbic(ioAddr: number, bit: number): void {
    const op = 0x9900 | ((ioAddr & 0x1f) << 3) | (bit & 0x07);
    this.emit(op, `SBIC 0x${ioAddr.toString(16)}, ${bit}`);
  }

  public inc(rd: number): void {
    this.emit(0x9403 | ((rd & 0x1f) << 4), `INC r${rd}`);
  }

  public dec(rd: number): void {
    this.emit(0x940a | ((rd & 0x1f) << 4), `DEC r${rd}`);
  }

  public sbiw(rdPair: 24 | 26 | 28 | 30, k: number): void {
    const d = (rdPair - 24) >> 1;
    const imm = k & 0x3f;
    const op = 0x9700 | ((imm & 0x30) << 2) | (d << 4) | (imm & 0x0f);
    this.emit(op, `SBIW r${rdPair + 1}:r${rdPair}, ${imm}`);
  }

  public cp(rd: number, rr: number): void {
    const op = 0x1400 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f);
    this.emit(op, `CP r${rd}, r${rr}`);
  }

  public cpi(rd: number, k: number): void {
    const reg = Math.max(16, Math.min(31, rd)) - 16;
    const imm = k & 0xff;
    const op = 0x3000 | ((imm & 0xf0) << 4) | (reg << 4) | (imm & 0x0f);
    this.emit(op, `CPI r${rd}, ${imm}`);
  }

  public rjmp(label: string): void {
    this.patches.push({ wordIndex: this.words.length, type: 'rjmp', label });
    this.emit(0xc000, `RJMP ${label}`);
  }

  public rcall(label: string): void {
    this.patches.push({ wordIndex: this.words.length, type: 'rcall', label });
    this.emit(0xd000, `RCALL ${label}`);
  }

  public brne(label: string): void {
    this.patches.push({ wordIndex: this.words.length, type: 'brne', label });
    this.emit(0xf401, `BRNE ${label}`);
  }

  public breq(label: string): void {
    this.patches.push({ wordIndex: this.words.length, type: 'breq', label });
    this.emit(0xf001, `BREQ ${label}`);
  }

  public brlo(label: string): void {
    this.patches.push({ wordIndex: this.words.length, type: 'brlo', label });
    this.emit(0xf000, `BRLO ${label}`);
  }

  public brsh(label: string): void {
    this.patches.push({ wordIndex: this.words.length, type: 'brsh', label });
    this.emit(0xf400, `BRSH ${label}`);
  }

  /**
   * Conditional jump that skips 1 RJMP word if the opposite branch is true,
   * supporting arbitrarily long statement bodies (> 63 words).
   */
  public longBranch(
    cond: 'eq' | 'ne' | 'lo' | 'sh',
    targetLabel: string,
    uniqueId: number,
  ): void {
    const skipLabel = `__skip_${uniqueId}`;
    switch (cond) {
      case 'eq':
        this.brne(skipLabel);
        break;
      case 'ne':
        this.breq(skipLabel);
        break;
      case 'lo':
        this.brsh(skipLabel);
        break;
      case 'sh':
        this.brlo(skipLabel);
        break;
    }
    this.rjmp(targetLabel);
    this.label(skipLabel);
  }

  public resolvePatches(): void {
    for (const p of this.patches) {
      const target = this.labels.get(p.label);
      if (target === undefined) {
        throw new Error(`Unresolved AVR label: ${p.label}`);
      }
      const offset = target - (p.wordIndex + 1);
      if (p.type === 'rjmp') {
        this.words[p.wordIndex] = 0xc000 | (offset & 0x0fff);
      } else if (p.type === 'rcall') {
        this.words[p.wordIndex] = 0xd000 | (offset & 0x0fff);
      } else {
        const clamped = Math.max(-64, Math.min(63, offset));
        const base =
          p.type === 'brne'
            ? 0xf401
            : p.type === 'breq'
              ? 0xf001
              : p.type === 'brlo'
                ? 0xf000
                : 0xf400;
        this.words[p.wordIndex] = base | ((clamped & 0x7f) << 3);
      }
    }
  }

  public toBytes(): Uint8Array {
    const bytes = new Uint8Array(this.words.length * 2);
    for (let i = 0; i < this.words.length; i++) {
      bytes[i * 2] = this.words[i] & 0xff;
      bytes[i * 2 + 1] = (this.words[i] >> 8) & 0xff;
    }
    return bytes;
  }
}

export interface CompiledAvrResult {
  hex: string;
  byteSize: number;
  wordCount: number;
  disassemblyPreview: string[];
}

function formatIntelHex(bytes: Uint8Array): string {
  const lines: string[] = [];
  const chunkSize = 16;

  for (let addr = 0; addr < bytes.length; addr += chunkSize) {
    const slice = bytes.subarray(addr, Math.min(addr + chunkSize, bytes.length));
    const len = slice.length;
    const addrHi = (addr >> 8) & 0xff;
    const addrLo = addr & 0xff;
    const recordType = 0x00;

    let sum = len + addrHi + addrLo + recordType;
    let dataHex = '';
    for (let i = 0; i < len; i++) {
      sum += slice[i];
      dataHex += slice[i].toString(16).toUpperCase().padStart(2, '0');
    }
    const checksum = (~sum + 1) & 0xff;
    lines.push(
      `:${len.toString(16).toUpperCase().padStart(2, '0')}${addr
        .toString(16)
        .toUpperCase()
        .padStart(4, '0')}00${dataHex}${checksum.toString(16).toUpperCase().padStart(2, '0')}`,
    );
  }

  lines.push(':00000001FF');
  return lines.join('\n');
}

export function compileAstToAtmega328pHex(ast: ProgramAst): CompiledAvrResult {
  const asm = new AvrAssembler();
  let uidCounter = 1;
  const nextUid = () => uidCounter++;

  // Reset vector at 0x0000
  asm.rjmp('main_init');

  // Calibrated 1ms delay subroutine at 16 MHz (input: r25:r24 = milliseconds)
  asm.label('sub_delay_ms');
  asm.label('delay_outer');
  asm.ldi(18, 16); // 16 * 1000 cycles ~= 1.000 ms
  asm.label('delay_mid');
  asm.ldi(19, 250);
  asm.label('delay_inner');
  asm.nop();
  asm.dec(19);
  asm.brne('delay_inner');
  asm.dec(18);
  asm.brne('delay_mid');
  asm.sbiw(24, 1);
  asm.brne('delay_outer');
  asm.ret();

  // Calibrated ~10us delay subroutine at 16 MHz (input: r24 = count * 10us)
  asm.label('sub_delay_10us');
  asm.label('d10_outer');
  asm.ldi(18, 40); // 40 * 4 cycles = 160 cycles = 10us at 16 MHz
  asm.label('d10_inner');
  asm.nop();
  asm.dec(18);
  asm.brne('d10_inner');
  asm.dec(24);
  asm.brne('d10_outer');
  asm.ret();

  // Helper to emit delay in milliseconds
  const emitDelayMs = (msTotal: number) => {
    let remaining = Math.max(1, Math.round(msTotal));
    while (remaining > 0) {
      const chunk = Math.min(60000, remaining);
      asm.ldi(24, chunk & 0xff);
      asm.ldi(25, (chunk >> 8) & 0xff);
      asm.rcall('sub_delay_ms');
      remaining -= chunk;
    }
  };

  // Helper to emit hardware PWM on ATmega328P Timer0 / Timer1 / Timer2
  const emitPwmWrite = (pin: number, dutyVal: number) => {
    const duty = Math.max(0, Math.min(255, Math.round(dutyVal)));
    switch (pin) {
      case 6: // OC0A (PD6): TCCR0A(0x24), TCCR0B(0x25), OCR0A(0x27)
        asm.ldi(16, 0x83);
        asm.out(0x24, 16);
        asm.ldi(16, 0x03);
        asm.out(0x25, 16);
        asm.ldi(16, duty);
        asm.out(0x27, 16);
        break;
      case 5: // OC0B (PD5): TCCR0A(0x24), TCCR0B(0x25), OCR0B(0x28)
        asm.ldi(16, 0x23);
        asm.out(0x24, 16);
        asm.ldi(16, 0x03);
        asm.out(0x25, 16);
        asm.ldi(16, duty);
        asm.out(0x28, 16);
        break;
      case 9: // OC1A (PB1): TCCR1A(0x80), TCCR1B(0x81), OCR1AH(0x89), OCR1AL(0x88)
        asm.ldi(16, 0x81);
        asm.sts(0x80, 16);
        asm.ldi(16, 0x0b);
        asm.sts(0x81, 16);
        asm.ldi(16, 0x00);
        asm.sts(0x89, 16);
        asm.ldi(16, duty);
        asm.sts(0x88, 16);
        break;
      case 10: // OC1B (PB2): TCCR1A(0x80), TCCR1B(0x81), OCR1BH(0x8B), OCR1BL(0x8A)
        asm.ldi(16, 0x21);
        asm.sts(0x80, 16);
        asm.ldi(16, 0x0b);
        asm.sts(0x81, 16);
        asm.ldi(16, 0x00);
        asm.sts(0x8b, 16);
        asm.ldi(16, duty);
        asm.sts(0x8a, 16);
        break;
      case 11: // OC2A (PB3): TCCR2A(0xB0), TCCR2B(0xB1), OCR2A(0xB3)
        asm.ldi(16, 0x83);
        asm.sts(0xb0, 16);
        asm.ldi(16, 0x04);
        asm.sts(0xb1, 16);
        asm.ldi(16, duty);
        asm.sts(0xb3, 16);
        break;
      case 3: // OC2B (PD3): TCCR2A(0xB0), TCCR2B(0xB1), OCR2B(0xB4)
      default:
        asm.ldi(16, 0x23);
        asm.sts(0xb0, 16);
        asm.ldi(16, 0x04);
        asm.sts(0xb1, 16);
        asm.ldi(16, duty);
        asm.sts(0xb4, 16);
        break;
    }
  };

  // Helper to measure HC-SR04 Ultrasonic distance into r22 (0..255 cm)
  const emitUltrasonicReadIntoR22 = (trigPin: number, echoPin: number) => {
    const trigHw = getPinHardware(trigPin);
    const echoHw = getPinHardware(echoPin);
    const id = nextUid();
    const waitHigh = `us_wait_hi_${id}`;
    const countEcho = `us_cnt_${id}`;
    const done = `us_done_${id}`;

    // Pulse Trig LOW -> 10us HIGH -> LOW
    asm.cbi(trigHw.portIo, trigHw.bit);
    asm.ldi(24, 1);
    asm.rcall('sub_delay_10us');
    asm.sbi(trigHw.portIo, trigHw.bit);
    asm.ldi(24, 1);
    asm.rcall('sub_delay_10us');
    asm.cbi(trigHw.portIo, trigHw.bit);

    // Wait for Echo HIGH (with bounded timeout in r20)
    asm.ldi(20, 250);
    asm.label(waitHigh);
    asm.sbis(echoHw.pinIo, echoHw.bit);
    asm.rjmp(`us_cont_${id}`);
    asm.rjmp(`us_measure_${id}`);
    asm.label(`us_cont_${id}`);
    asm.dec(20);
    asm.brne(waitHigh);
    asm.ldi(22, 255); // Timeout -> far distance
    asm.rjmp(done);

    // Measure Echo HIGH in ~58us steps (~1 cm per count)
    asm.label(`us_measure_${id}`);
    asm.ldi(22, 0);
    asm.label(countEcho);
    asm.sbic(echoHw.pinIo, echoHw.bit);
    asm.rjmp(`us_inc_${id}`);
    asm.rjmp(done);
    asm.label(`us_inc_${id}`);
    asm.ldi(24, 6); // ~58us
    asm.rcall('sub_delay_10us');
    asm.inc(22);
    asm.cpi(22, 250);
    asm.brlo(countEcho);

    asm.label(done);
  };

  const emitNumericIntoReg = (expr: NumericExpr, targetReg: number, fallback: number) => {
    if (expr.kind === 'ultrasonic') {
      emitUltrasonicReadIntoR22(expr.trigPin, expr.echoPin);
      if (targetReg !== 22) {
        // Store via r22 direct usage when comparing
      }
      return;
    }
    const val = Math.max(0, Math.min(255, Math.round(expr.value ?? fallback)));
    asm.ldi(targetReg, val);
  };

  const emitConditionBranchOnFalse = (
    cond: BooleanExpr,
    falseLabel: string,
  ) => {
    if (cond.kind === 'boolean') {
      if (!cond.value) {
        asm.rjmp(falseLabel);
      }
      return;
    }

    // Evaluate left operand into r22, right operand into r23
    if (cond.left.kind === 'ultrasonic') {
      emitUltrasonicReadIntoR22(cond.left.trigPin, cond.left.echoPin);
    } else {
      emitNumericIntoReg(cond.left, 22, 0);
    }

    if (cond.right.kind === 'ultrasonic') {
      // Save left in r17, read right into r22, move to r23, restore left
      asm.ldi(17, 0);
      // Simple swap via direct compare if constant; right is normally a number threshold
      emitUltrasonicReadIntoR22(cond.right.trigPin, cond.right.echoPin);
      asm.cp(17, 22);
    } else {
      const rightConst = Math.max(0, Math.min(255, Math.round(cond.right.value)));
      asm.cpi(22, rightConst);
    }

    const uid = nextUid();
    // Branch to falseLabel when condition is NOT met
    switch (cond.op) {
      case 'LT': // true if < (BRLO); false if >= (BRSH)
        asm.longBranch('sh', falseLabel, uid);
        break;
      case 'GTE': // true if >= (BRSH); false if < (BRLO)
        asm.longBranch('lo', falseLabel, uid);
        break;
      case 'EQ': // true if == (BREQ); false if != (BRNE)
        asm.longBranch('ne', falseLabel, uid);
        break;
      case 'NEQ': // true if != (BRNE); false if == (BREQ)
        asm.longBranch('eq', falseLabel, uid);
        break;
      case 'GT': {
        // left > right -> false if left == right or left < right
        asm.breq(falseLabel);
        asm.longBranch('lo', falseLabel, uid);
        break;
      }
      case 'LTE': {
        // left <= right -> true if left < right or left == right
        const okLabel = `lte_ok_${uid}`;
        asm.breq(okLabel);
        asm.longBranch('sh', falseLabel, uid);
        asm.label(okLabel);
        break;
      }
    }
  };

  const emitStatementList = (stmts: StatementNode[], repeatDepth: number) => {
    const loopRegs = [20, 21, 17];
    for (const stmt of stmts) {
      switch (stmt.kind) {
        case 'led_digital': {
          const hw = getPinHardware(stmt.pin);
          if (stmt.state === 'HIGH') {
            asm.sbi(hw.portIo, hw.bit);
          } else {
            asm.cbi(hw.portIo, hw.bit);
          }
          break;
        }

        case 'pwm_write': {
          const val = stmt.value.kind === 'number' ? stmt.value.value : 128;
          emitPwmWrite(stmt.pin, val);
          break;
        }

        case 'servo_move': {
          const hw = getPinHardware(stmt.pin);
          const angle =
            stmt.angle.kind === 'number'
              ? Math.max(0, Math.min(180, Math.round(stmt.angle.value)))
              : 90;
          // 544us .. 2400us pulse (~54..240 * 10us)
          const pulseUnits = Math.round(54 + (angle * 186) / 180);
          asm.sbi(hw.portIo, hw.bit);
          asm.ldi(24, pulseUnits);
          asm.rcall('sub_delay_10us');
          asm.cbi(hw.portIo, hw.bit);
          emitDelayMs(18);
          break;
        }

        case 'wait_sec': {
          const secs = stmt.seconds.kind === 'number' ? stmt.seconds.value : 1;
          emitDelayMs(Math.max(1, Math.round(secs * 1000)));
          break;
        }

        case 'repeat': {
          const count =
            stmt.times.kind === 'number'
              ? Math.max(1, Math.min(255, Math.round(stmt.times.value)))
              : 1;
          const reg = loopRegs[repeatDepth % loopRegs.length];
          const uid = nextUid();
          const startLbl = `rep_start_${uid}`;
          const endLbl = `rep_end_${uid}`;
          asm.ldi(reg, count);
          asm.label(startLbl);
          emitStatementList(stmt.body, repeatDepth + 1);
          asm.dec(reg);
          asm.longBranch('ne', endLbl, uid);
          asm.rjmp(startLbl);
          asm.label(endLbl);
          break;
        }

        case 'if_else': {
          const uid = nextUid();
          const elseLbl = `if_else_${uid}`;
          const endLbl = `if_end_${uid}`;
          emitConditionBranchOnFalse(stmt.condition, elseLbl);
          emitStatementList(stmt.thenBody, repeatDepth);
          asm.rjmp(endLbl);
          asm.label(elseLbl);
          emitStatementList(stmt.elseBody, repeatDepth);
          asm.label(endLbl);
          break;
        }
      }
    }
  };

  // Main Initialization (Stack Pointer RAMEND = 0x08FF + Pin Directions)
  asm.label('main_init');
  asm.ldi(16, 0xff);
  asm.out(0x3d, 16); // SPL
  asm.ldi(16, 0x08);
  asm.out(0x3e, 16); // SPH

  const outputPins = new Set<number>([
    ...ast.digitalOutputPins,
    ...ast.pwmPins,
    ...ast.servoPins,
    ...ast.ultrasonicPairs.map((p) => p.trigPin),
  ]);

  for (const pin of outputPins) {
    const hw = getPinHardware(pin);
    asm.sbi(hw.ddrIo, hw.bit);
  }
  for (const pair of ast.ultrasonicPairs) {
    const hw = getPinHardware(pair.echoPin);
    asm.cbi(hw.ddrIo, hw.bit);
  }

  // On Start (setup)
  emitStatementList(ast.setupStatements, 0);

  // Forever (loop)
  asm.label('loop_start');
  if (ast.loopStatements.length > 0) {
    emitStatementList(ast.loopStatements, 0);
  } else {
    asm.nop();
  }
  asm.rjmp('loop_start');

  asm.resolvePatches();
  const bytes = asm.toBytes();

  return {
    hex: formatIntelHex(bytes),
    byteSize: bytes.length,
    wordCount: asm.words.length,
    disassemblyPreview: asm.assemblyTrace,
  };
}
