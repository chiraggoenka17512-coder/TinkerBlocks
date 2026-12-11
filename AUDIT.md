# TinkerBlocks — Feature & Architecture Audit

## 1. Currently Implemented Features, Boards, Components & UI Controls

### Views & Application Modes (`src/App.tsx`)
- **Landing Page (`LandingPage.tsx`)**: Marketing/entry view with 3D procedural hero (`landing3d/`), falling Blockly hero, guest mode entry, and Circuit Lab entry.
- **Detachable Auth (`src/modules/auth/`)**: Controlled by `ENABLE_AUTH` (`VITE_ENABLE_AUTH=true` to enable; `false` by default). When disabled, bypasses `ClassroomAuthPortal` and loads `MOCK_GUEST_USER` + `MOCK_GUEST_STUDENT_PROFILE`.
- **Projects Dashboard (`ProjectsDashboard.tsx`)**: Project & circuit library (localStorage + Cloud Firestore when auth is enabled), starter templates, search/rename/duplicate/delete.
- **Teacher Classroom Console (`TeacherDashboard.tsx`)**: Classroom management, student activity & challenge progress (when `ENABLE_AUTH=true` and teacher role).
- **Hardware Engineering Studio (`editor` view)**: 3-column studio with Blockly visual editor (`BlocklyEditor.tsx`), live C++ code preview (`CodePreviewPanel.tsx`), 3D/2D virtual circuit (`VirtualCircuit.tsx`), AI Coding Buddy (`AiCodingBuddy.tsx`), Serial/Build drawer (`SerialBuildDrawer.tsx`), Wiring Guide (`WiringGuideModal.tsx`), and Hardware Modals (`HardwareModals.tsx` for Web Serial / BLE flashing via `avrHexCompiler.ts` & `flasher.ts`).
- **3D Circuit Lab (`circuit_lab` view)**: Full-screen 3D workbench (`Workbench3DCanvas.tsx`) with parts tray (`PartsTray.tsx`), schematic viewer (`SchematicViewerModal.tsx`), oscilloscope HUD (`ScopeHud.tsx`), lab guide HUD (`LabGuideHud.tsx`), circuit challenges (`circuitChallenges.ts`), and robotics arena (`roboticsArenaPhysics.ts`, `roboticsChassis3D.ts`, `robotPresets.ts`).

### Supported Boards (`src/arduino/types.ts`)
- **Arduino**: `uno-hc05`, `nano`
- **ESP32**: `esp32-ble`, `esp32-s3`, `esp32-c3`
- **Raspberry Pi**: `rpi-pico`, `rpi-pico-w`, `rpi-zero-2w`, `rpi-4b`, `rpi-5`

### 3D Workbench Components (`src/components/workbench3d/studentCircuitTypes.ts`)
- **Boards & Prototyping**: `arduino`, `breadboard`
- **Power & Instruments**: `battery9v`, `battery_aa`, `lipo_battery`, `psu` (3.3V/5V/9V/12V), `multimeter` (DCV/DCA/OHM/CONT/OFF)
- **Passive & Semiconductors**: `resistor`, `capacitor`, `ceramic_cap`, `inductor`, `diode`, `transistor`, `mosfet`, `vreg7805`, `ic555`, `relay5v`
- **Switches & Inputs / Sensors**: `button`, `slideswitch`, `toggleswitch`, `pot`, `joystick`, `ldr`, `dht11`, `dht22`, `ultrasonic`, `gas_mq2`, `flame_sensor`, `pir_motion`, `gyro_mpu6050`, `soil_moisture`, `sound_sensor`, `ir_obstacle`
- **Outputs, Displays & Motion**: `led`, `rgb`, `led_bargraph`, `bulb`, `buzzer`, `lcd1602`, `oled`, `sevenseg`, `servo`, `stepper`, `dcmotor`, `l298n`

---

## 2. Core Subsystems: How They Currently Work

### Breadboard Pin Snapping (`socketRegistry.ts`, `interactionManager3D.ts`)
- `socketRegistry.ts` registers 3D socket positions and metadata (board pins, breadboard tie-point rows/rails) into a spatial lookup.
- `interactionManager3D.ts` handles pointer raycasting in the Three.js scene, snapping dragged components and wire endpoints to the nearest valid socket within a snap radius.

### Wire Routing (`manhattanRouter.ts`, `wireMeshes3D.ts`)
- `manhattanRouter.ts` (`routeManhattanWaypoints`) computes orthogonal/Manhattan 3D waypoints between two socket positions, avoiding board/component bounding boxes and lifting wires above the breadboard plane.
- `wireMeshes3D.ts` converts those waypoints into Three.js tube/curve meshes with color-coded insulation.

### Circuit Simulation (`breadboardNetSolver.ts`, `mnaSolver.ts`, `circuitContinuity.ts`)
- `breadboardNetSolver.ts` resolves electrical nets across breadboard tie-points (5-hole strips, power rails) and placed wires/components.
- `mnaSolver.ts` runs Modified Nodal Analysis (MNA) to solve node voltages and branch currents across resistors, voltage sources, diodes/LEDs, switches, and active pins.
- `circuitContinuity.ts` checks continuity/short-circuits and drives visual feedback (`MagicSmokeOverlay.tsx`, `simulationEffects3D.ts`, `ScopeHud.tsx`).

### Blockly & Code Execution (`src/arduino/`)
- `blocks.ts` defines custom Blockly blocks for Arduino/ESP32/RPi I/O, sensors, displays, and control flow.
- `ast.ts` parses the Blockly workspace into an intermediate AST, which `cppGenerator.ts` compiles to Arduino C++ for preview/flashing, and `VirtualCircuit.tsx` / `Workbench3DCanvas.tsx` interpret in real time to drive virtual pin states (`digitalWrite`, `analogWrite`, `analogRead`, `servo`, etc.).

---

## 3. TypeScript/Three.js vs. Rust/WASM Candidates

### Keep in TypeScript / Three.js (Pure UI & 3D Rendering)
- **React UI & Routing**: `App.tsx`, `ProjectsDashboard.tsx`, `PartsTray.tsx`, modals, HUDs (`ScopeHud.tsx`, `LabGuideHud.tsx`), `BlocklyEditor.tsx`, `CodePreviewPanel.tsx`.
- **Three.js Scene & Procedural Geometry**: `workbenchScene.ts`, `Workbench3DCanvas.tsx`, `boardModels3D.ts`, `breadboardModel3D.ts`, `unoModel3D.ts`, `raspberryPiModels3D.ts`, `parts3D.ts`, `pcbDetailKit.ts`, `wireMeshes3D.ts`, `simulationEffects3D.ts`, `hoverLabelSprite.ts`.
- **Pointer Interaction**: `interactionManager3D.ts` (raycasting, OrbitControls, drag-and-drop).

### Candidates for Rust / WASM (Compute-Heavy Simulation Logic)
- **Modified Nodal Analysis (`mnaSolver.ts`)**: Dense/sparse linear system solving (`G * v = i`) and nonlinear Newton-Raphson iterations for diodes, LEDs, transistors, and MOSFETs—ideal for Rust (`nalgebra` / `faer` or custom sparse LU) compiled to WASM for deterministic, sub-millisecond transient/DC stepping.
- **Breadboard Netlist & Continuity Solver (`breadboardNetSolver.ts`, `circuitContinuity.ts`)**: Union-Find / graph traversal over hundreds of sockets and wires on every edit.
- **3D Manhattan Wire Router (`manhattanRouter.ts`)**: A* / grid-based obstacle-avoidance pathfinding for multi-wire bundles.
- **Robotics Arena Physics (`roboticsArenaPhysics.ts`)**: Collision detection and rigid-body stepping (already partially using `@dimforge/rapier3d-compat`, which is itself Rust/WASM).
