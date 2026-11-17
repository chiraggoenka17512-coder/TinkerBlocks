import { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Square, RotateCcw, Radio, Lightbulb, Gauge } from 'lucide-react';
import type {
  BooleanExpr,
  NumericExpr,
  PinSimulationState,
  ProgramAst,
  StatementNode,
} from '../arduino/types';

interface VirtualCircuitProps {
  ast: ProgramAst;
}

const DIGITAL_PIN_LIST = [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const PWM_CAPABLE = new Set([3, 5, 6, 9, 10, 11]);

export function VirtualCircuit({ ast }: VirtualCircuitProps) {
  const [isRunning, setIsRunning] = useState(true);
  const [ultrasonicCm, setUltrasonicCm] = useState(35);
  const [pinStates, setPinStates] = useState<Record<number, PinSimulationState>>({});
  const [stepLabel, setStepLabel] = useState('Ready to simulate your blocks');

  const runningRef = useRef(isRunning);
  runningRef.current = isRunning;

  const ultrasonicRef = useRef(ultrasonicCm);
  ultrasonicRef.current = ultrasonicCm;

  const runTokenRef = useRef(0);

  const resetPins = useCallback(() => {
    const initial: Record<number, PinSimulationState> = {};
    for (const p of DIGITAL_PIN_LIST) {
      initial[p] = { mode: 'idle', value: 0 };
    }
    setPinStates(initial);
    setStepLabel('Circuit reset');
  }, []);

  useEffect(() => {
    const token = ++runTokenRef.current;
    resetPins();

    if (!isRunning) {
      setStepLabel('Simulation paused');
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
      if (expr.kind === 'ultrasonic') return ultrasonicRef.current;
      return expr.value;
    };

    const evalBool = (expr: BooleanExpr): boolean => {
      if (expr.kind === 'boolean') return expr.value;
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
            setStepLabel(`Pin ${stmt.pin} -> ${stmt.state}`);
            break;
          }

          case 'pwm_write': {
            const val = Math.max(0, Math.min(255, Math.round(evalNumeric(stmt.value))));
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'pwm', value: val },
            }));
            setStepLabel(`PWM Pin ${stmt.pin} -> ${val}/255`);
            break;
          }

          case 'servo_move': {
            const angle = Math.max(0, Math.min(180, Math.round(evalNumeric(stmt.angle))));
            setPinStates((prev) => ({
              ...prev,
              [stmt.pin]: { mode: 'servo', value: angle },
            }));
            setStepLabel(`Servo Pin ${stmt.pin} -> ${angle}°`);
            break;
          }

          case 'wait_sec': {
            const secs = Math.max(0.05, evalNumeric(stmt.seconds));
            setStepLabel(`Waiting ${secs}s...`);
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
            setStepLabel(
              result
                ? `Condition TRUE (${ultrasonicRef.current} cm) -> Then branch`
                : `Condition FALSE (${ultrasonicRef.current} cm) -> Else branch`,
            );
            await execStatements(result ? stmt.thenBody : stmt.elseBody);
            break;
          }
        }
      }
    };

    const runLoop = async () => {
      if (ast.setupStatements.length > 0) {
        await execStatements(ast.setupStatements);
      }

      if (ast.loopStatements.length === 0) {
        if (ast.setupStatements.length === 0) {
          setStepLabel('Add blocks inside "Forever (loop)" to simulate');
        } else {
          setStepLabel('Setup complete');
        }
        return;
      }

      while (!cancelled()) {
        await execStatements(ast.loopStatements);
        // Safety yield so tight loops without a Wait block stay responsive
        await sleepInterruptible(35);
      }
    };

    void runLoop();

    return () => {
      runTokenRef.current++;
    };
  }, [ast, isRunning, resetPins]);

  const activePins = new Set<number>([
    ...ast.digitalOutputPins,
    ...ast.pwmPins,
    ...ast.servoPins,
  ]);
  const primaryServoPin = ast.servoPins[0] ?? null;
  const servoAngle =
    primaryServoPin !== null && pinStates[primaryServoPin]?.mode === 'servo'
      ? pinStates[primaryServoPin].value
      : 0;

  return (
    <div className="flex flex-col h-full bg-[#FAF8F4] overflow-auto p-4 gap-4">
      {/* Simulator Playback Header */}
      <div className="flex items-center justify-between gap-3 bg-white border border-[#E2DDD3] rounded-xl px-4 py-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#64748B]">Virtual Breadboard</div>
          <div className="text-sm font-semibold text-[#1E293B] truncate">{stepLabel}</div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isRunning
                ? 'bg-[#FEF3C7] text-[#B45309] hover:bg-[#FDE68A]'
                : 'bg-[#059669] text-white hover:bg-[#047857]'
            }`}
          >
            {isRunning ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#F3EFE6] hover:bg-[#E7E0D3] text-[#1E293B] transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Digital & PWM Pins LED Array */}
      <div className="bg-white border border-[#E2DDD3] rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-[#F59E0B]" />
            <h3 className="font-display text-sm font-semibold text-[#1E293B]">
              Digital &amp; PWM Pins (2–13)
            </h3>
          </div>
          <span className="text-xs text-[#64748B]">
            {activePins.size > 0
              ? `${activePins.size} active pin${activePins.size > 1 ? 's' : ''}`
              : 'All pins idle'}
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
          {DIGITAL_PIN_LIST.map((pin) => {
            const st = pinStates[pin] ?? { mode: 'idle', value: 0 };
            const isUsed = activePins.has(pin);
            const brightness =
              st.mode === 'digital'
                ? st.value
                : st.mode === 'pwm'
                  ? st.value / 255
                  : 0;

            const ledColor =
              pin === 11
                ? '#10B981'
                : pin === 12
                  ? '#F59E0B'
                  : pin === 13
                    ? '#EF4444'
                    : '#0284C7';

            return (
              <div
                key={pin}
                className={`flex flex-col items-center justify-between rounded-xl border p-2.5 transition-colors ${
                  isUsed
                    ? 'border-[#CBD5E1] bg-[#F8FAFC]'
                    : 'border-[#EAE4D7] bg-[#FAF8F4]/70 opacity-75'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-mono font-semibold text-[#475569] tabular-nums">
                  <span>D{pin}</span>
                  {PWM_CAPABLE.has(pin) && <span className="text-[#0284C7]">~</span>}
                </div>

                {/* LED Diode Visual */}
                <div
                  className="my-2 w-7 h-7 rounded-full border-2 transition-all duration-150 flex items-center justify-center"
                  style={{
                    borderColor: brightness > 0.05 ? ledColor : '#CBD5E1',
                    backgroundColor: brightness > 0.05 ? ledColor : '#E2E8F0',
                    opacity: brightness > 0.05 ? 0.35 + brightness * 0.65 : 0.45,
                    boxShadow:
                      brightness > 0.05
                        ? `0 0 ${Math.round(14 * brightness)}px ${ledColor}`
                        : 'none',
                  }}
                >
                  <div className="w-2 h-2 rounded-full bg-white/70" />
                </div>

                <span className="text-[11px] font-mono font-medium text-[#475569] tabular-nums">
                  {st.mode === 'pwm'
                    ? `${Math.round((st.value / 255) * 100)}%`
                    : st.mode === 'servo'
                      ? `${st.value}°`
                      : st.value === 1
                        ? 'HIGH'
                        : 'LOW'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Sensors & Motors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Ultrasonic Distance Slider */}
        <div className="bg-white border border-[#E2DDD3] rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#059669]" />
              <h3 className="font-display text-sm font-semibold text-[#1E293B]">
                HC-SR04 Ultrasonic
              </h3>
            </div>
            <span className="font-mono text-sm font-semibold text-[#059669] tabular-nums">
              {ultrasonicCm} cm
            </span>
          </div>

          <div className="space-y-2">
            <input
              type="range"
              min={2}
              max={200}
              value={ultrasonicCm}
              onChange={(e) => setUltrasonicCm(Number(e.target.value))}
              aria-label="Simulated ultrasonic obstacle distance in centimeters"
              className="w-full accent-[#059669] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#64748B] tabular-nums">
              <span>2 cm (Near)</span>
              <span>100 cm</span>
              <span>200 cm (Far)</span>
            </div>
          </div>

          <p className="text-xs text-[#64748B]">
            Drag slider to simulate an object approaching your ultrasonic sensor.
          </p>
        </div>

        {/* Servo Motor Dial */}
        <div className="bg-white border border-[#E2DDD3] rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#0284C7]" />
              <h3 className="font-display text-sm font-semibold text-[#1E293B]">
                Servo Motor {primaryServoPin ? `(Pin ${primaryServoPin})` : ''}
              </h3>
            </div>
            <span className="font-mono text-sm font-semibold text-[#0284C7] tabular-nums">
              {servoAngle}°
            </span>
          </div>

          <div className="flex items-center justify-center py-1">
            <svg width="140" height="80" viewBox="0 0 140 80" aria-label={`Servo angle ${servoAngle} degrees`}>
              {/* Protractor Arc */}
              <path
                d="M 16 70 A 54 54 0 0 1 124 70"
                fill="none"
                stroke="#E2DDD3"
                strokeWidth="8"
                strokeLinecap="round"
              />
              {/* Servo Hub */}
              <circle cx="70" cy="70" r="10" fill="#1E293B" />
              {/* Rotating Arm (0 deg = left, 90 deg = up, 180 deg = right) */}
              <g
                style={{
                  transform: `rotate(${servoAngle - 90}deg)`,
                  transformOrigin: '70px 70px',
                  transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <rect x="65" y="18" width="10" height="52" rx="5" fill="#0284C7" />
                <circle cx="70" cy="24" r="2.5" fill="#FFFFFF" />
              </g>
            </svg>
          </div>

          <p className="text-xs text-[#64748B] text-center">
            {primaryServoPin
              ? `Listening on Pin ${primaryServoPin} (0° – 180°)`
              : 'Add a "Move Servo" block to animate'}
          </p>
        </div>
      </div>
    </div>
  );
}
