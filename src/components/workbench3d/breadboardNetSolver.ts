import type { AnalogPinName, BoardId, PinSimulationState } from '../../arduino/types';
import { formatResistorLabel } from './parts3D';
import { formatSocketShortLabel, getBbCols, getBbRailHoleCount } from './socketRegistry';
import type {
  CircuitDiagnostic,
  ElectricalNetSolveResult,
  StudentPart,
  StudentPartBinding,
  StudentWire,
} from './studentCircuitTypes';

class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    let p = this.parent.get(x);
    if (!p) {
      this.parent.set(x, x);
      return x;
    }
    if (p !== x) {
      p = this.find(p);
      this.parent.set(x, p);
    }
    return p;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(ra, rb);
    }
  }
}

/**
 * Maps any socket ID to its canonical internal breadboard/board copper bus key.
 * - 5-hole vertical terminal strips (a-e, f-j) share a bus per column half.
 * - Each of the 4 horizontal power rails shares a single bus across the board.
 * - All board GND headers are internally tied together on the PCB.
 */
export function canonicalBusForSocket(socketId: string): string {
  if (socketId === 'uno:GND_TOP' || socketId === 'uno:GND_BOT' || socketId === 'uno:GND_BOT2') {
    return 'uno:GND';
  }
  const mainMatch = /^bb:([a-j]):(\d+)$/.exec(socketId);
  if (mainMatch) {
    const half = mainMatch[1] <= 'e' ? 'top' : 'bot';
    return `bb:strip:${half}:${mainMatch[2]}`;
  }
  const railMatch = /^bb:(topVcc|topGnd|botVcc|botGnd):(\d+)$/.exec(socketId);
  if (railMatch) {
    return `bb:rail:${railMatch[1]}`;
  }
  return socketId;
}

function sourceTagForBus(bus: string): string | null {
  if (bus === 'uno:5V') return '5V';
  if (bus === 'uno:3.3V') return '3.3V';
  if (bus === 'uno:GND') return 'GND';
  if (bus === 'uno:SDA') return 'SDA';
  if (bus === 'uno:SCL') return 'SCL';
  const dig = /^uno:(\d+)$/.exec(bus);
  if (dig) return `D${dig[1]}`;
  const ana = /^uno:(A[0-5])$/.exec(bus);
  if (ana) return ana[1];
  return null;
}

function parseDigitalPinTag(tag: string): number | null {
  const m = /^D(\d+)$/.exec(tag);
  return m ? Number(m[1]) : null;
}

function parseAnalogPinTag(tag: string): AnalogPinName | null {
  if (/^A[0-5]$/.test(tag)) return tag as AnalogPinName;
  return null;
}

interface ReachableSource {
  tag: string;
  viaResistor: boolean;
  totalOhms: number;
}

/**
 * Full Breadboard Electrical Net Solver (Ohm-aware & multi-board compatible).
 * Builds a two-tier graph:
 * 1) Direct zero-ohm copper nets (breadboard strips, rails, jumper wires, closed pushbuttons/slide switches).
 * 2) Resistive edges across placed resistors with real Ohm values (100Ω..10kΩ).
 * Detects short circuits, missing/undersized series resistors, reversed LED/buzzer polarity,
 * unpowered rails, and binds all 15 student part families live to microcontroller pins.
 */
export function solveBreadboardCircuit(params: {
  parts: StudentPart[];
  wires: StudentWire[];
  pinStates: Record<number, PinSimulationState>;
  isRunning: boolean;
  buzzerActive: boolean;
  pressedCustomButtons: Record<string, boolean>;
  slideSwitchStates?: Record<string, boolean>;
  sevenSegDigit?: string;
  boardId?: BoardId;
}): ElectricalNetSolveResult {
  const {
    parts,
    wires,
    pinStates,
    isRunning,
    buzzerActive,
    pressedCustomButtons,
    slideSwitchStates = {},
    sevenSegDigit = '8',
    boardId = 'uno-hc05',
  } = params;

  const ufDirect = new UnionFind();

  // Register all known board header buses
  const knownUnoBuses = [
    'uno:5V',
    'uno:3.3V',
    'uno:GND',
    'uno:SDA',
    'uno:SCL',
    ...Array.from({ length: 14 }, (_, i) => `uno:${i}`),
    'uno:A0',
    'uno:A1',
    'uno:A2',
    'uno:A3',
    'uno:A4',
    'uno:A5',
  ];
  knownUnoBuses.forEach((b) => ufDirect.find(b));

  // Register breadboard rails
  const railBuses = ['bb:rail:topVcc', 'bb:rail:topGnd', 'bb:rail:botVcc', 'bb:rail:botGnd'];
  railBuses.forEach((r) => ufDirect.find(r));

  // Union all student jumper wires
  for (const w of wires) {
    const ba = canonicalBusForSocket(w.fromSocketId);
    const bb = canonicalBusForSocket(w.toSocketId);
    ufDirect.union(ba, bb);
  }

  // Pushbuttons bridge all 4 legs only while pressed; slide switches bridge common (pin 1) to left (pin 0) or right (pin 2)
  for (const part of parts) {
    if (part.kind === 'button' && part.socketIds.length >= 4) {
      if (pressedCustomButtons[part.id]) {
        const b0 = canonicalBusForSocket(part.socketIds[0]);
        for (let i = 1; i < 4; i++) {
          ufDirect.union(b0, canonicalBusForSocket(part.socketIds[i]));
        }
      }
    } else if (part.kind === 'slideswitch' && part.socketIds.length >= 3) {
      const isOn = Boolean(slideSwitchStates[part.id]);
      const commonBus = canonicalBusForSocket(part.socketIds[1]);
      const activeThrowBus = canonicalBusForSocket(isOn ? part.socketIds[2] : part.socketIds[0]);
      ufDirect.union(commonBus, activeThrowBus);
    }
  }

  // Map every direct root -> set of board sources (5V, 3.3V, GND, SDA, SCL, D0..D13, A0..A5)
  const netSources = new Map<string, Set<string>>();
  const addSource = (root: string, tag: string) => {
    let s = netSources.get(root);
    if (!s) {
      s = new Set();
      netSources.set(root, s);
    }
    s.add(tag);
  };

  for (const bus of knownUnoBuses) {
    const tag = sourceTagForBus(bus);
    if (tag) addSource(ufDirect.find(bus), tag);
  }

  // Build quick socket -> net map for UI & diagnostics
  const socketToNet = new Map<string, string>();
  const registerSocket = (sid: string) => {
    socketToNet.set(sid, ufDirect.find(canonicalBusForSocket(sid)));
  };
  for (const w of wires) {
    registerSocket(w.fromSocketId);
    registerSocket(w.toSocketId);
  }
  for (const p of parts) {
    p.socketIds.forEach(registerSocket);
  }
  const cols = getBbCols();
  const railCount = getBbRailHoleCount(cols);
  for (let i = 0; i < railCount; i++) {
    registerSocket(`bb:topVcc:${i}`);
    registerSocket(`bb:topGnd:${i}`);
    registerSocket(`bb:botVcc:${i}`);
    registerSocket(`bb:botGnd:${i}`);
  }

  const netOf = (socketId: string) => ufDirect.find(canonicalBusForSocket(socketId));
  const sourcesOf = (net: string): Set<string> => netSources.get(net) ?? new Set();

  // Check power rail status (accept either 5V or 3.3V as rail supply)
  const topVccSources = sourcesOf(ufDirect.find('bb:rail:topVcc'));
  const botVccSources = sourcesOf(ufDirect.find('bb:rail:botVcc'));
  const topGndSources = sourcesOf(ufDirect.find('bb:rail:topGnd'));
  const botGndSources = sourcesOf(ufDirect.find('bb:rail:botGnd'));
  const hasPowerTag = (s: Set<string>) => s.has('5V') || s.has('3.3V');
  const has5vRail = hasPowerTag(topVccSources) || hasPowerTag(botVccSources);
  const hasGndRail = topGndSources.has('GND') || botGndSources.has('GND');

  // Build resistor adjacency graph with Ohm values between direct copper nets
  const resistorAdj = new Map<string, Array<{ net: string; ohms: number }>>();
  const addResEdge = (na: string, nb: string, ohms: number) => {
    let la = resistorAdj.get(na);
    if (!la) {
      la = [];
      resistorAdj.set(na, la);
    }
    la.push({ net: nb, ohms });
  };

  const diagnostics: CircuitDiagnostic[] = [];
  const shortSocketIds = new Set<string>();
  let hasShortCircuit = false;

  // 1. Detect direct copper Short Circuits (5V <-> GND, 3.3V <-> GND, or active HIGH digital output <-> GND)
  const gndNet = ufDirect.find('uno:GND');
  const v5Net = ufDirect.find('uno:5V');
  const v33Net = ufDirect.find('uno:3.3V');

  const collectWiresOnNet = (targetNet: string): string[] => {
    const out: string[] = [];
    for (const w of wires) {
      if (netOf(w.fromSocketId) === targetNet || netOf(w.toSocketId) === targetNet) {
        out.push(w.fromSocketId, w.toSocketId);
      }
    }
    return out;
  };

  if (v5Net === gndNet) {
    hasShortCircuit = true;
    collectWiresOnNet(gndNet).forEach((s) => shortSocketIds.add(s));
    diagnostics.push({
      id: 'short-5v-gnd',
      severity: 'error',
      title: 'Short Circuit: 5V connected directly to GND',
      detail: 'Remove the jumper bridging 5V and GND before powering the board.',
      socketIds: ['uno:5V', 'uno:GND_BOT'],
    });
  } else if (v33Net === gndNet) {
    hasShortCircuit = true;
    collectWiresOnNet(gndNet).forEach((s) => shortSocketIds.add(s));
    diagnostics.push({
      id: 'short-3v3-gnd',
      severity: 'error',
      title: 'Short Circuit: 3.3V connected directly to GND',
      detail: 'Disconnect the direct wire between 3.3V and Ground.',
      socketIds: ['uno:3.3V', 'uno:GND_BOT'],
    });
  }

  // Check if any actively driven HIGH digital pin is directly shorted to GND (without a resistor)
  for (let pin = 2; pin <= 13; pin++) {
    const pinNet = ufDirect.find(`uno:${pin}`);
    const st = pinStates[pin];
    const isDrivingHigh =
      isRunning &&
      st &&
      ((st.mode === 'digital' && st.value > 0) ||
        (st.mode === 'pwm' && st.value > 0) ||
        (st.mode === 'buzzer' && buzzerActive));
    if (pinNet === gndNet && isDrivingHigh) {
      hasShortCircuit = true;
      shortSocketIds.add(`uno:${pin}`);
      diagnostics.push({
        id: `short-pin-${pin}-gnd`,
        severity: 'error',
        title: `Short Circuit on Pin D${pin}`,
        detail: `D${pin} is driving HIGH directly into GND with no load or resistor.`,
        socketIds: [`uno:${pin}`, 'uno:GND_TOP'],
      });
    }
  }

  // Register resistor edges & check for resistors plugged into the same 5-hole strip
  const partBindings: Record<string, StudentPartBinding> = {};
  for (const part of parts) {
    if (part.kind !== 'resistor' || part.socketIds.length < 2) continue;
    const ohms = part.resistorOhms ?? 220;
    const na = netOf(part.socketIds[0]);
    const nb = netOf(part.socketIds[1]);
    const shortedAcrossSameStrip = na === nb;
    if (!shortedAcrossSameStrip) {
      addResEdge(na, nb, ohms);
      addResEdge(nb, na, ohms);
    } else {
      diagnostics.push({
        id: `res-same-strip-${part.id}`,
        severity: 'warning',
        title: 'Resistor legs share the same breadboard strip',
        detail: `Rotate or move the ${formatResistorLabel(ohms)} at ${formatSocketShortLabel(part.socketIds[0])} so its two legs sit in separate columns or across the center gap.`,
        partId: part.id,
        socketIds: part.socketIds,
      });
    }
    partBindings[part.id] = {
      kind: 'resistor',
      shortedAcrossSameStrip,
      connected: !shortedAcrossSameStrip && (sourcesOf(na).size > 0 || sourcesOf(nb).size > 0),
      ohms,
    };
  }

  // Helper: BFS from a direct net through 0 or more resistor edges to find reachable voltage/pin sources
  const findReachableSources = (startNet: string, maxResHops = 2): ReachableSource[] => {
    const visited = new Map<string, number>();
    const queue: Array<{ net: string; hops: number; ohms: number }> = [
      { net: startNet, hops: 0, ohms: 0 },
    ];
    visited.set(startNet, 0);

    const bestByTag = new Map<string, { hops: number; ohms: number }>();

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const tag of sourcesOf(cur.net)) {
        const prev = bestByTag.get(tag);
        if (!prev || cur.hops < prev.hops) {
          bestByTag.set(tag, { hops: cur.hops, ohms: cur.ohms });
        }
      }
      if (cur.hops >= maxResHops) continue;
      const neighbors = resistorAdj.get(cur.net);
      if (!neighbors) continue;
      for (const edge of neighbors) {
        const prevHops = visited.get(edge.net);
        if (prevHops === undefined || cur.hops + 1 < prevHops) {
          visited.set(edge.net, cur.hops + 1);
          queue.push({ net: edge.net, hops: cur.hops + 1, ohms: cur.ohms + edge.ohms });
        }
      }
    }

    const res: ReachableSource[] = [];
    bestByTag.forEach(({ hops, ohms }, tag) =>
      res.push({ tag, viaResistor: hops > 0, totalOhms: ohms }),
    );
    return res;
  };

  // Pick best positive/signal source from reachable list (Digital pin preferred over 5V)
  const pickSignalSource = (
    list: ReachableSource[],
  ): { pin: number | '5V'; viaResistor: boolean; ohms: number } | null => {
    let bestDig: { pin: number; viaResistor: boolean; ohms: number } | null = null;
    let best5v: { pin: '5V'; viaResistor: boolean; ohms: number } | null = null;
    for (const item of list) {
      const d = parseDigitalPinTag(item.tag);
      if (d !== null) {
        if (!bestDig || (item.viaResistor && !bestDig.viaResistor)) {
          bestDig = { pin: d, viaResistor: item.viaResistor, ohms: item.totalOhms };
        }
      } else if (item.tag === '5V' || item.tag === '3.3V') {
        if (!best5v || (item.viaResistor && !best5v.viaResistor)) {
          best5v = { pin: '5V', viaResistor: item.viaResistor, ohms: item.totalOhms };
        }
      }
    }
    return bestDig ?? best5v;
  };

  const findGroundSource = (
    list: ReachableSource[],
  ): { viaResistor: boolean; ohms: number } | null => {
    for (const item of list) {
      if (item.tag === 'GND') return { viaResistor: item.viaResistor, ohms: item.totalOhms };
    }
    return null;
  };

  const hasSupplySource = (list: ReachableSource[]) =>
    list.some((s) => s.tag === '5V' || s.tag === '3.3V');

  const evalPinDriveLevel = (pin: number | '5V'): number => {
    if (hasShortCircuit || !isRunning) return 0;
    if (pin === '5V') return 1;
    const st = pinStates[pin];
    if (!st) return 0;
    if (st.mode === 'digital') return st.value > 0 ? 1 : 0;
    if (st.mode === 'pwm') return Math.max(0, Math.min(1, st.value / 255));
    if (st.mode === 'buzzer' && buzzerActive) return 1;
    return 0;
  };

  const buttonPinMap: Record<number, string> = {};
  const slideSwitchPinMap: Record<number, string> = {};
  const potPinMap: Partial<Record<AnalogPinName, string>> = {};
  const ldrPinMap: Partial<Record<AnalogPinName, string>> = {};
  const dhtPinMap: Record<number, string> = {};
  let ultrasonicBinding: { partId: string; trigPin: number; echoPin: number } | null = null;
  let buzzerActiveAny = false;

  // 2. Evaluate Every Placed Student Component
  for (const part of parts) {
    if (part.kind === 'led' && part.socketIds.length >= 2) {
      const anodeSock = part.reversed ? part.socketIds[1] : part.socketIds[0];
      const cathodeSock = part.reversed ? part.socketIds[0] : part.socketIds[1];
      const anodeNet = netOf(anodeSock);
      const cathodeNet = netOf(cathodeSock);
      const cName =
        (part.colorName ?? 'red').charAt(0).toUpperCase() + (part.colorName ?? 'red').slice(1);

      const anodeReach = findReachableSources(anodeNet);
      const cathodeReach = findReachableSources(cathodeNet);

      const fwdSig = pickSignalSource(anodeReach);
      const fwdGnd = findGroundSource(cathodeReach);

      const revSig = pickSignalSource(cathodeReach);
      const revGnd = findGroundSource(anodeReach);

      const sameStrip = anodeNet === cathodeNet;

      if (sameStrip) {
        partBindings[part.id] = {
          kind: 'led',
          signalPin: null,
          grounded: false,
          hasResistor: false,
          reversed: false,
          energized: false,
          brightness: 0,
        };
        diagnostics.push({
          id: `led-short-${part.id}`,
          severity: 'warning',
          title: `${cName} LED legs are shorted in the same strip`,
          detail: 'Place LED legs across two different columns so current flows through the LED.',
          partId: part.id,
          socketIds: part.socketIds,
        });
      } else if (fwdSig && fwdGnd) {
        const hasResistor = fwdSig.viaResistor || fwdGnd.viaResistor;
        const totalOhms = (fwdSig.viaResistor ? fwdSig.ohms : 0) + (fwdGnd.viaResistor ? fwdGnd.ohms : 0);
        const rawDrive = evalPinDriveLevel(fwdSig.pin);
        // Subtle Ohm's Law brightness scaling: 100-330Ω full bright, 1kΩ ~78%, 4.7kΩ ~42%, 10kΩ ~28%
        const ohmFactor = !hasResistor
          ? 1
          : totalOhms <= 470
            ? 1
            : totalOhms <= 1500
              ? 0.78
              : totalOhms <= 5000
                ? 0.44
                : 0.28;
        const brightness = rawDrive * ohmFactor;
        partBindings[part.id] = {
          kind: 'led',
          signalPin: fwdSig.pin,
          grounded: true,
          hasResistor,
          resistorOhms: hasResistor ? totalOhms : undefined,
          reversed: false,
          energized: brightness > 0.02,
          brightness,
        };
        if (!hasResistor) {
          diagnostics.push({
            id: `led-no-res-${part.id}`,
            severity: 'warning',
            title: `Missing Series Resistor on ${cName} LED`,
            detail: `Add a 220Ω resistor in series between ${fwdSig.pin === '5V' ? '5V' : `D${fwdSig.pin}`} and the LED to protect it from overcurrent.`,
            partId: part.id,
            socketIds: [anodeSock, cathodeSock],
          });
        } else if (totalOhms < 150 && boardId !== 'esp32-ble') {
          diagnostics.push({
            id: `led-low-res-${part.id}`,
            severity: 'warning',
            title: `High LED Current (${totalOhms}Ω on ${cName} LED)`,
            detail: '100Ω passes ~30mA at 5V — consider using 220Ω or 330Ω for longer LED life.',
            partId: part.id,
            socketIds: [anodeSock, cathodeSock],
          });
        }
      } else if (revSig && revGnd) {
        partBindings[part.id] = {
          kind: 'led',
          signalPin: revSig.pin,
          grounded: true,
          hasResistor: revSig.viaResistor || revGnd.viaResistor,
          reversed: true,
          energized: false,
          brightness: 0,
        };
        diagnostics.push({
          id: `led-rev-${part.id}`,
          severity: 'warning',
          title: `Reversed Polarity on ${cName} LED`,
          detail: `Anode (+) is on GND and Cathode (-) is on ${revSig.pin === '5V' ? '5V' : `D${revSig.pin}`}. Select the LED and click Flip +/-.`,
          partId: part.id,
          socketIds: [anodeSock, cathodeSock],
        });
      } else {
        partBindings[part.id] = {
          kind: 'led',
          signalPin: fwdSig?.pin ?? null,
          grounded: Boolean(fwdGnd),
          hasResistor: Boolean(fwdSig?.viaResistor || fwdGnd?.viaResistor),
          reversed: false,
          energized: false,
          brightness: 0,
        };
      }
    } else if (part.kind === 'rgb' && part.socketIds.length >= 4) {
      const rReach = findReachableSources(netOf(part.socketIds[0]));
      const cReach = findReachableSources(netOf(part.socketIds[1]));
      const gReach = findReachableSources(netOf(part.socketIds[2]));
      const bReach = findReachableSources(netOf(part.socketIds[3]));

      const cGnd = findGroundSource(cReach);
      const rSig = pickSignalSource(rReach);
      const gSig = pickSignalSource(gReach);
      const bSig = pickSignalSource(bReach);

      const missingRes: ('R' | 'G' | 'B')[] = [];
      if (rSig && cGnd && !rSig.viaResistor && !cGnd.viaResistor) missingRes.push('R');
      if (gSig && cGnd && !gSig.viaResistor && !cGnd.viaResistor) missingRes.push('G');
      if (bSig && cGnd && !bSig.viaResistor && !cGnd.viaResistor) missingRes.push('B');

      if (missingRes.length > 0) {
        diagnostics.push({
          id: `rgb-no-res-${part.id}`,
          severity: 'warning',
          title: `Missing 220Ω Resistor on RGB (${missingRes.join('/')})`,
          detail: 'Place a 220Ω resistor in series with each active RGB color leg to protect the LED.',
          partId: part.id,
          socketIds: part.socketIds,
        });
      }

      const rVal = cGnd && rSig ? Math.round(evalPinDriveLevel(rSig.pin) * 255) : 0;
      const gVal = cGnd && gSig ? Math.round(evalPinDriveLevel(gSig.pin) * 255) : 0;
      const bVal = cGnd && bSig ? Math.round(evalPinDriveLevel(bSig.pin) * 255) : 0;

      partBindings[part.id] = {
        kind: 'rgb',
        rPin: rSig?.pin ?? null,
        gPin: gSig?.pin ?? null,
        bPin: bSig?.pin ?? null,
        cathodeGrounded: Boolean(cGnd),
        missingResistorChannels: missingRes,
        r: rVal,
        g: gVal,
        b: bVal,
      };
    } else if (part.kind === 'button' && part.socketIds.length >= 4) {
      const topReach = [
        ...findReachableSources(netOf(part.socketIds[0]), 1),
        ...findReachableSources(netOf(part.socketIds[1]), 1),
      ];
      const botReach = [
        ...findReachableSources(netOf(part.socketIds[2]), 1),
        ...findReachableSources(netOf(part.socketIds[3]), 1),
      ];

      const findDig = (list: ReachableSource[]): number | null => {
        for (const r of list) {
          const d = parseDigitalPinTag(r.tag);
          if (d !== null) return d;
        }
        return null;
      };
      const findRef = (list: ReachableSource[]): 'GND' | '5V' | null => {
        if (list.some((r) => r.tag === 'GND')) return 'GND';
        if (list.some((r) => r.tag === '5V' || r.tag === '3.3V')) return '5V';
        return null;
      };

      let signalPin = findDig(topReach);
      let reference = findRef(botReach);
      if (signalPin === null || reference === null) {
        const altPin = findDig(botReach);
        const altRef = findRef(topReach);
        if (altPin !== null && altRef !== null) {
          signalPin = altPin;
          reference = altRef;
        } else {
          signalPin = signalPin ?? altPin;
          reference = reference ?? altRef;
        }
      }

      const valid = signalPin !== null && reference !== null;
      if (valid && signalPin !== null) {
        buttonPinMap[signalPin] = part.id;
      }
      partBindings[part.id] = {
        kind: 'button',
        signalPin,
        reference,
        valid,
      };
    } else if (part.kind === 'slideswitch' && part.socketIds.length >= 3) {
      // [Left/OFF, Common/Middle, Right/ON]
      const cSources = findReachableSources(netOf(part.socketIds[1]), 1);
      const lSources = findReachableSources(netOf(part.socketIds[0]), 1);
      const rSources = findReachableSources(netOf(part.socketIds[2]), 1);
      const allThrowSources = [...lSources, ...rSources];

      const digFrom = (list: ReachableSource[]) =>
        list.map((r) => parseDigitalPinTag(r.tag)).find((p) => p !== null) ?? null;
      const refFrom = (list: ReachableSource[]): 'GND' | '5V' | null => {
        if (list.some((r) => r.tag === 'GND')) return 'GND';
        if (list.some((r) => r.tag === '5V' || r.tag === '3.3V')) return '5V';
        return null;
      };

      let signalPin = digFrom(cSources);
      let reference = refFrom(allThrowSources);
      if (signalPin === null || reference === null) {
        const altPin = digFrom(allThrowSources);
        const altRef = refFrom(cSources);
        if (altPin !== null && altRef !== null) {
          signalPin = altPin;
          reference = altRef;
        } else {
          signalPin = signalPin ?? altPin;
          reference = reference ?? altRef;
        }
      }

      const valid = signalPin !== null && reference !== null;
      if (valid && signalPin !== null) {
        slideSwitchPinMap[signalPin] = part.id;
      }
      partBindings[part.id] = {
        kind: 'slideswitch',
        signalPin,
        reference,
        valid,
      };
    } else if (part.kind === 'pot' && part.socketIds.length >= 3) {
      const aSources = findReachableSources(netOf(part.socketIds[0]), 1);
      const wSources = findReachableSources(netOf(part.socketIds[1]), 1);
      const bSources = findReachableSources(netOf(part.socketIds[2]), 1);

      let analogPin: AnalogPinName | null = null;
      for (const s of wSources) {
        const a = parseAnalogPinTag(s.tag);
        if (a) {
          analogPin = a;
          break;
        }
      }
      const powered = hasSupplySource(aSources) || hasSupplySource(bSources);
      const grounded =
        aSources.some((s) => s.tag === 'GND') || bSources.some((s) => s.tag === 'GND');
      const valid = Boolean(analogPin && powered && grounded);
      if (valid && analogPin) {
        potPinMap[analogPin] = part.id;
      }
      partBindings[part.id] = {
        kind: 'pot',
        analogPin,
        powered,
        grounded,
        valid,
      };
    } else if (part.kind === 'ldr' && part.socketIds.length >= 2) {
      // 2-pin LDR light sensor: one leg to 5V/3.3V, other leg to Analog pin (with optional pull-down resistor to GND)
      const s0 = findReachableSources(netOf(part.socketIds[0]), 1);
      const s1 = findReachableSources(netOf(part.socketIds[1]), 1);
      const findAna = (list: ReachableSource[]) =>
        list.map((s) => parseAnalogPinTag(s.tag)).find((a) => a !== null) ?? null;

      const analogPin = findAna(s0) ?? findAna(s1);
      const powered = hasSupplySource(s0) || hasSupplySource(s1);
      const grounded = s0.some((s) => s.tag === 'GND') || s1.some((s) => s.tag === 'GND');
      const valid = Boolean(analogPin && powered);
      if (valid && analogPin) {
        ldrPinMap[analogPin] = part.id;
      }
      partBindings[part.id] = {
        kind: 'ldr',
        analogPin,
        powered,
        grounded,
        valid,
      };
    } else if (part.kind === 'dht11' && part.socketIds.length >= 3) {
      // [VCC, DATA, GND]
      const vccSources = findReachableSources(netOf(part.socketIds[0]), 0);
      const dataSources = findReachableSources(netOf(part.socketIds[1]), 1);
      const gndSources = findReachableSources(netOf(part.socketIds[2]), 0);

      const powered = hasSupplySource(vccSources);
      const grounded = gndSources.some((s) => s.tag === 'GND');
      const dataPin =
        dataSources.map((s) => parseDigitalPinTag(s.tag)).find((p) => p !== null) ?? null;
      const valid = powered && grounded && dataPin !== null;
      if (valid && dataPin !== null) {
        dhtPinMap[dataPin] = part.id;
      }
      partBindings[part.id] = {
        kind: 'dht11',
        dataPin,
        powered,
        grounded,
        valid,
      };
    } else if (part.kind === 'buzzer' && part.socketIds.length >= 2) {
      const posSock = part.reversed ? part.socketIds[1] : part.socketIds[0];
      const negSock = part.reversed ? part.socketIds[0] : part.socketIds[1];
      const posReach = findReachableSources(netOf(posSock), 1);
      const negReach = findReachableSources(netOf(negSock), 1);

      const fwdPin = posReach.map((r) => parseDigitalPinTag(r.tag)).find((p) => p !== null) ?? null;
      const fwdGnd = negReach.some((r) => r.tag === 'GND');

      const revPin = negReach.map((r) => parseDigitalPinTag(r.tag)).find((p) => p !== null) ?? null;
      const revGnd = posReach.some((r) => r.tag === 'GND');

      if (fwdPin !== null && fwdGnd) {
        const st = pinStates[fwdPin];
        const active =
          !hasShortCircuit &&
          isRunning &&
          Boolean(
            st &&
              ((st.mode === 'buzzer' && buzzerActive) || (st.mode === 'digital' && st.value > 0)),
          );
        if (active) buzzerActiveAny = true;
        partBindings[part.id] = {
          kind: 'buzzer',
          signalPin: fwdPin,
          grounded: true,
          reversed: false,
          active,
        };
      } else if (revPin !== null && revGnd) {
        partBindings[part.id] = {
          kind: 'buzzer',
          signalPin: revPin,
          grounded: true,
          reversed: true,
          active: false,
        };
        diagnostics.push({
          id: `buzzer-rev-${part.id}`,
          severity: 'warning',
          title: 'Reversed Polarity on Piezo Buzzer',
          detail: `Connect (+) to D${revPin} and (-) to GND, or select the buzzer and click Flip +/-.`,
          partId: part.id,
          socketIds: part.socketIds,
        });
      } else {
        partBindings[part.id] = {
          kind: 'buzzer',
          signalPin: fwdPin,
          grounded: fwdGnd,
          reversed: false,
          active: false,
        };
      }
    } else if (part.kind === 'servo' && part.socketIds.length >= 3) {
      const vccSources = findReachableSources(netOf(part.socketIds[0]), 0);
      const gndSources = findReachableSources(netOf(part.socketIds[1]), 0);
      const sigSources = findReachableSources(netOf(part.socketIds[2]), 1);

      const powered = hasSupplySource(vccSources);
      const grounded = gndSources.some((s) => s.tag === 'GND');
      const signalPin =
        sigSources.map((s) => parseDigitalPinTag(s.tag)).find((p) => p !== null) ?? null;

      const energized = !hasShortCircuit && isRunning && powered && grounded && signalPin !== null;
      const st = signalPin !== null ? pinStates[signalPin] : undefined;
      const angle = energized && st?.mode === 'servo' ? st.value : 0;

      partBindings[part.id] = {
        kind: 'servo',
        signalPin,
        powered,
        grounded,
        angle,
        energized,
      };
    } else if (part.kind === 'ultrasonic' && part.socketIds.length >= 4) {
      const vccSources = findReachableSources(netOf(part.socketIds[0]), 0);
      const trigSources = findReachableSources(netOf(part.socketIds[1]), 1);
      const echoSources = findReachableSources(netOf(part.socketIds[2]), 1);
      const gndSources = findReachableSources(netOf(part.socketIds[3]), 0);

      const powered = hasSupplySource(vccSources);
      const grounded = gndSources.some((s) => s.tag === 'GND');
      const trigPin =
        trigSources.map((s) => parseDigitalPinTag(s.tag)).find((p) => p !== null) ?? null;
      const echoPin =
        echoSources.map((s) => parseDigitalPinTag(s.tag)).find((p) => p !== null) ?? null;

      const valid =
        powered && grounded && trigPin !== null && echoPin !== null && trigPin !== echoPin;
      if (valid && trigPin !== null && echoPin !== null && !ultrasonicBinding) {
        ultrasonicBinding = { partId: part.id, trigPin, echoPin };
      }

      partBindings[part.id] = {
        kind: 'ultrasonic',
        trigPin,
        echoPin,
        powered,
        grounded,
        valid,
      };
    } else if ((part.kind === 'lcd1602' || part.kind === 'oled') && part.socketIds.length >= 4) {
      const findPinSock = (suffix: string, fallbackIdx: number) =>
        part.socketIds.find((s) => s.endsWith(`:${suffix}`)) ?? part.socketIds[fallbackIdx];
      const vccSources = findReachableSources(netOf(findPinSock('vcc', 0)), 0);
      const gndSources = findReachableSources(netOf(findPinSock('gnd', 1)), 0);
      const sdaSources = findReachableSources(netOf(findPinSock('sda', 2)), 1);
      const sclSources = findReachableSources(netOf(findPinSock('scl', 3)), 1);

      const grounded = gndSources.some((s) => s.tag === 'GND');
      const powered = hasSupplySource(vccSources);
      // Accept dedicated SDA/SCL pins OR A4/A5 on Uno/Nano
      const sdaConnected = sdaSources.some((s) => s.tag === 'SDA' || s.tag === 'A4');
      const sclConnected = sclSources.some((s) => s.tag === 'SCL' || s.tag === 'A5');
      const active =
        !hasShortCircuit && isRunning && powered && grounded && sdaConnected && sclConnected;

      partBindings[part.id] = {
        kind: part.kind,
        powered,
        grounded,
        sdaConnected,
        sclConnected,
        active,
      };
    } else if (part.kind === 'sevenseg' && part.socketIds.length >= 2) {
      // Simplified breadboard 7-seg module: pin 0 = Signal/Data, pin 1.. = GND / segment pins
      const allSources = part.socketIds.map((sid) => findReachableSources(netOf(sid), 1));
      const grounded = allSources.some((list) => list.some((s) => s.tag === 'GND'));
      let sig: { pin: number | '5V'; viaResistor: boolean; ohms: number } | null = null;
      for (const list of allSources) {
        const picked = pickSignalSource(list);
        if (picked) {
          sig = picked;
          break;
        }
      }
      const active = !hasShortCircuit && isRunning && grounded && sig !== null;
      partBindings[part.id] = {
        kind: 'sevenseg',
        signalPin: sig?.pin ?? null,
        grounded,
        active,
        digit: active ? sevenSegDigit : '',
      };
    } else if (part.kind === 'dcmotor' && part.socketIds.length >= 3) {
      // [dir, pwm, gnd]
      const dirSources = findReachableSources(netOf(part.socketIds[0]), 1);
      const pwmSources = findReachableSources(netOf(part.socketIds[1]), 1);
      const gndSources = findReachableSources(netOf(part.socketIds[2]), 0);

      const grounded = gndSources.some((s) => s.tag === 'GND');
      const dirPin =
        dirSources.map((s) => parseDigitalPinTag(s.tag)).find((p) => p !== null) ?? null;
      const pwmSig = pickSignalSource(pwmSources);
      const speed =
        !hasShortCircuit && isRunning && grounded && pwmSig
          ? Math.round(evalPinDriveLevel(pwmSig.pin) * 255)
          : 0;
      const dirSt = dirPin !== null ? pinStates[dirPin] : undefined;
      const direction: 'FORWARD' | 'BACKWARD' =
        dirSt && dirSt.mode === 'digital' && dirSt.value === 0 ? 'BACKWARD' : 'FORWARD';

      partBindings[part.id] = {
        kind: 'dcmotor',
        pwmPin: pwmSig?.pin ?? null,
        dirPin,
        grounded,
        speed,
        direction,
        active: speed > 0,
      };
    }
  }

  // 3. Detect floating/unpowered power rails if wires plug into a rail that isn't wired to 5V/3.3V/GND
  const railUsed = new Set<string>();
  for (const w of wires) {
    for (const sid of [w.fromSocketId, w.toSocketId]) {
      const m = /^bb:(topVcc|topGnd|botVcc|botGnd):/.exec(sid);
      if (m) railUsed.add(m[1]);
    }
  }
  if (
    (railUsed.has('topVcc') && !hasPowerTag(topVccSources)) ||
    (railUsed.has('botVcc') && !hasPowerTag(botVccSources))
  ) {
    diagnostics.push({
      id: 'rail-5v-unpowered',
      severity: 'warning',
      title: 'Red (+) Power Rail is not connected to 5V / 3.3V',
      detail: 'Run a red jumper wire from board 5V (or 3.3V) to any hole on the red (+) rail.',
      socketIds: ['uno:5V'],
    });
  }
  if (
    (railUsed.has('topGnd') && !topGndSources.has('GND')) ||
    (railUsed.has('botGnd') && !botGndSources.has('GND'))
  ) {
    diagnostics.push({
      id: 'rail-gnd-unpowered',
      severity: 'warning',
      title: 'Blue (-) Ground Rail is not connected to GND',
      detail: 'Run a black jumper wire from board GND to any hole on the blue (-) breadboard rail.',
      socketIds: ['uno:GND_TOP'],
    });
  }

  // Sort diagnostics: errors first, then warnings, then ok
  const severityRank = { error: 0, warning: 1, ok: 2 } as const;
  diagnostics.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  if (diagnostics.length === 0 && parts.length > 0 && wires.length > 0) {
    const boundLabels: string[] = [];
    parts.forEach((p) => {
      const b = partBindings[p.id];
      if (!b) return;
      if (b.kind === 'led' && b.signalPin !== null && b.grounded && b.hasResistor) {
        boundLabels.push(`LED→${b.signalPin === '5V' ? '5V' : `D${b.signalPin}`}`);
      } else if (b.kind === 'button' && b.valid && b.signalPin !== null) {
        boundLabels.push(`Button→D${b.signalPin}`);
      } else if (b.kind === 'slideswitch' && b.valid && b.signalPin !== null) {
        boundLabels.push(`Switch→D${b.signalPin}`);
      } else if (b.kind === 'pot' && b.valid && b.analogPin) {
        boundLabels.push(`Pot→${b.analogPin}`);
      } else if (b.kind === 'ldr' && b.valid && b.analogPin) {
        boundLabels.push(`LDR→${b.analogPin}`);
      } else if (b.kind === 'dht11' && b.valid && b.dataPin !== null) {
        boundLabels.push(`DHT11→D${b.dataPin}`);
      } else if (b.kind === 'buzzer' && b.signalPin !== null && b.grounded) {
        boundLabels.push(`Buzzer→D${b.signalPin}`);
      } else if (b.kind === 'rgb' && b.cathodeGrounded && (b.rPin || b.gPin || b.bPin)) {
        boundLabels.push('RGB Wired');
      } else if (b.kind === 'servo' && b.powered && b.grounded && b.signalPin !== null) {
        boundLabels.push(`Servo→D${b.signalPin}`);
      } else if (b.kind === 'ultrasonic' && b.valid) {
        boundLabels.push(`HC-SR04→D${b.trigPin}/D${b.echoPin}`);
      } else if (b.kind === 'lcd1602' && b.powered && b.grounded && b.sdaConnected && b.sclConnected) {
        boundLabels.push('LCD I2C OK');
      } else if (b.kind === 'oled' && b.powered && b.grounded && b.sdaConnected && b.sclConnected) {
        boundLabels.push('OLED I2C OK');
      } else if (b.kind === 'sevenseg' && b.grounded && b.signalPin !== null) {
        boundLabels.push('7-Seg OK');
      } else if (b.kind === 'dcmotor' && b.grounded && b.pwmPin !== null) {
        boundLabels.push('DC Fan OK');
      }
    });
    if (boundLabels.length > 0) {
      diagnostics.push({
        id: 'circuit-nominal',
        severity: 'ok',
        title: 'Circuit Verified — Safe & Connected',
        detail: boundLabels.join(' · '),
      });
    }
  }

  // 3. Determine which student jumper wires currently carry live voltage/signal current
  const energizedWireIds = new Set<string>();
  if (isRunning && !hasShortCircuit) {
    const isActiveSourceTag = (tag: string): boolean => {
      if (tag === '5V' || tag === '3.3V') return true;
      if (parseAnalogPinTag(tag) !== null) return true;
      const d = parseDigitalPinTag(tag);
      if (d !== null) {
        if (evalPinDriveLevel(d) > 0) return true;
        if (pinStates[d]?.mode === 'servo') return true;
      }
      return false;
    };

    for (const w of wires) {
      const wireNet = netOf(w.fromSocketId);
      const directSources = sourcesOf(wireNet);
      let live = false;

      for (const tag of directSources) {
        if (isActiveSourceTag(tag)) {
          live = true;
          break;
        }
      }

      // Also energize signal wires sitting directly downstream of a current-limiting resistor (non-GND nets)
      if (!live && !directSources.has('GND')) {
        const reachable = findReachableSources(wireNet, 1);
        for (const item of reachable) {
          if (isActiveSourceTag(item.tag)) {
            live = true;
            break;
          }
        }
      }

      if (live) {
        energizedWireIds.add(w.id);
      }
    }
  }

  return {
    socketToNet,
    netSources,
    hasShortCircuit,
    shortSocketIds: Array.from(shortSocketIds),
    has5vRail,
    hasGndRail,
    partBindings,
    buttonPinMap,
    slideSwitchPinMap,
    potPinMap,
    ldrPinMap,
    dhtPinMap,
    ultrasonicBinding,
    buzzerActiveAny,
    energizedWireIds,
    diagnostics,
  };
}
