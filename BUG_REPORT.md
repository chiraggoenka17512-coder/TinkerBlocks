# TinkerBlocks — Phase 3 QA Bug Report

## Summary
Tested on `http://localhost:3000` with `ENABLE_AUTH = false` (Local Guest mode).
Note: Browser session disconnected at Step 63 due to a system server restart (`conversation is not open in any Hub window`). Areas 0, 1, and partial Area 2 were verified in-browser; the remaining lifecycle & simulation stress tests are marked as **Untested (blocked by disconnect)**.

---

## 0. Auth Bypass & General UI Bugs

### BUG-01: `ProjectsDashboard` renders `undefined` for missing guest profile fields
- **Location**: `src/components/ProjectsDashboard.tsx` (header/profile subtitle), `src/modules/auth/index.ts` (`MOCK_GUEST_STUDENT_PROFILE`)
- **Repro**: Load `http://localhost:3000/` with `ENABLE_AUTH = false`.
- **Observed**: Renders `"Sandbox undefined · Roll undefined · ID GUEST-LOCAL"`.

### BUG-02: Unauthenticated Firestore Listen channel errors in Guest Mode
- **Location**: `src/App.tsx` / `src/firebase.ts`
- **Repro**: Load `http://localhost:3000/` with `ENABLE_AUTH = false`.
- **Observed**: Browser network HUD logs failed requests: `GET https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel?... -> ERROR (net::ERR_ABORTED)`.

### BUG-03: 3D Circuit Lab floating toolbars overlap Lab Guide & overflow horizontally
- **Location**: `src/components/workbench3d/Workbench3DCanvas.tsx`, `src/components/workbench3d/LabGuideHud.tsx`, `src/components/workbench3d/PartsTray.tsx`
- **Repro**: Open 3D Circuit Lab at ~862px effective CSS canvas width.
- **Observed**:
  - Floating `Pin # / X-Ray / 2D Schematic / Open in Coder / 5V ON / Iso` toolbar overlaps `Challenges / Sandbox` tabs and `Collapse Lab Guide` button.
  - `Electronics Parts` tray overlaps the bottom of the Lab Guide panel (`Show Wiring Hint` is occluded).
  - Top mode/action toolbar overflows horizontally, pushing `Select` and `Wire` offscreen left and `5V ON` / `Iso` offscreen right.
  - Clicking `Iso` camera button kept `Iso` active without switching views.

---

## 1. Pin & Slot Occupancy (`socketRegistry.ts`, `interactionManager3D.ts`)

### BUG-04: Two wires silently overlap in the exact same Arduino pin (`UNO R4 WIFI D13`)
- **Location**: `src/components/workbench3d/socketRegistry.ts`, `src/components/workbench3d/interactionManager3D.ts`
- **Repro**: Wire `UNO R4 D13 -> BB c12`, then wire `BB b14 -> UNO R4 D13`.
- **Observed**: Workbench increments to `2 parts · 2 wires`; both wires merge into the single `D13` socket with no occupancy block or warning.

### BUG-05: Two wires silently overlap in the exact same breadboard hole (`BB c12`)
- **Location**: `src/components/workbench3d/socketRegistry.ts`, `src/components/workbench3d/interactionManager3D.ts`
- **Repro**: With `BB c12` already occupied, hover `BB c12` (still shows `"BB c12 · Click to start wire"`) and wire `BB d9 -> BB c12`.
- **Observed**: Workbench increments to `2 parts · 3 wires`; two jumper pins overlap in `BB c12` with no block or warning.

### BUG-06: `Select` mode still initiates wiring when clicking a breadboard hole
- **Location**: `src/components/workbench3d/interactionManager3D.ts`, `src/components/workbench3d/Workbench3DCanvas.tsx`
- **Repro**: Click `Select` mode button (highlighted active blue), then click `BB c11`.
- **Observed**: Initiates `"Wiring from BB c11 — click destination pin"` instead of selecting.

### BUG-07: `BB` and `Hybrid` parts fail to add on click or drag-and-drop
- **Location**: `src/components/workbench3d/PartsTray.tsx`, `src/components/workbench3d/Workbench3DCanvas.tsx`, `src/components/workbench3d/interactionManager3D.ts`
- **Repro**: Click or drag-and-drop `BB` parts (`Red LED`, `Resistor`, `Pushbutton`) or `Hybrid` parts (`Potentiometer`, `HC-SR04 Sonar`) onto the breadboard/canvas.
- **Observed**: `Board` and `Desk` parts add on click, but `BB` and `Hybrid` parts do nothing on click (despite tooltip `"Drag Red LED (5mm) onto canvas or click to add"`) and fail to drop via drag-and-drop, leaving `On Workbench` unchanged with no error or toast.

---

## 2. Wire & Component Lifecycle (`manhattanRouter.ts`, `wireMeshes3D.ts`)

### BUG-08: Freestanding `Desk` parts spawn partially offscreen behind HUD panels
- **Location**: `src/components/workbench3d/Workbench3DCanvas.tsx`
- **Repro**: Click `L298N Driver`, `BO Geared Motor`, and `7.4V LiPo Pack` in `PartsTray`.
- **Observed**: Parts spawn to the right of the breadboard, partially offscreen/behind `Manual Pin Tester` and `Scope` until zoomed out and panned right.

### Untested (Blocked by Server Restart / Browser Disconnect at Step 63)
- Dragging resistor, deleting LED, and Undo/Redo orphan/netlist check.
- Switching boards mid-circuit (`uno-hc05` -> `rpi-5` -> `esp32-s3`).
- Completing freestanding part wiring clipping/snap check (`BB a23 -> L298N ENB`, `BO Geared Motor`, `7.4V LiPo Pack`).

---

## 3. Simulation & Robotics Stress Test (`mnaSolver.ts`, `circuitContinuity.ts`, `roboticsArenaPhysics.ts`)

### Untested (Blocked by Server Restart / Browser Disconnect at Step 63)
- Direct 5V-to-GND short (`MagicSmokeOverlay.tsx`, `ScopeHud.tsx`).
- Unresisted LED simulation behavior.
- Rapid Play/Stop toggle (5x), empty Blockly code run, and Robotics Arena presets.
