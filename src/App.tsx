import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bluetooth,
  BluetoothConnected,
  ChevronDown,
  Code2,
  Cpu,
  FolderOpen,
  LogIn,
  LogOut,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { parseWorkspaceToAst } from './arduino/ast';
import { compileAstToAtmega328pHex } from './arduino/avrHexCompiler';
import { generateArduinoCpp } from './arduino/cppGenerator';
import {
  connectHardware,
  disconnectHardware,
  uploadHexToHardware,
  type HardwareConnection,
  type UploadProgress,
} from './arduino/flasher';
import { STARTER_PROJECTS } from './arduino/starterProjects';
import {
  BOARD_PROFILES,
  type BoardId,
  type ProgramAst,
  type SavedProject,
} from './arduino/types';
import { BlocklyEditor } from './components/BlocklyEditor';
import { CodePreviewPanel } from './components/CodePreviewPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BluetoothErrorModal, UploadProgressModal } from './components/HardwareModals';
import { ProjectLibraryModal } from './components/ProjectLibraryModal';
import { VirtualCircuit } from './components/VirtualCircuit';
import {
  auth,
  deleteCloudProject,
  ensureUserAccount,
  saveCloudProject,
  signInWithGoogle,
  signOutUser,
  subscribeCloudProjects,
} from './firebase';
import {
  deleteLocalProject,
  loadLocalProjects,
  saveLocalProject,
} from './utils/projectStorage';

const EMPTY_AST: ProgramAst = {
  setupStatements: [],
  loopStatements: [],
  digitalOutputPins: [],
  pwmPins: [],
  servoPins: [],
  ultrasonicPairs: [],
};

function TinkerBlocksStudio() {
  const [selectedBoard, setSelectedBoard] = useState<BoardId>('uno-hc05');
  const [rightTab, setRightTab] = useState<'code' | 'circuit'>('code');
  const [mobileStage, setMobileStage] = useState<'blocks' | 'output'>('blocks');

  // Blockly workspace state & compiled outputs
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const [workspaceLoadSignal, setWorkspaceLoadSignal] = useState<{
    version: number;
    state: Record<string, unknown>;
    clearHistory?: boolean;
  }>({
    version: 1,
    state: STARTER_PROJECTS[0].workspaceState,
    clearHistory: true,
  });

  const [programAst, setProgramAst] = useState<ProgramAst>(EMPTY_AST);
  const [cppCode, setCppCode] = useState<string>('');

  const compiledHex = useMemo(() => compileAstToAtmega328pHex(programAst), [programAst]);

  const handleWorkspaceChange = useCallback((workspace: Blockly.WorkspaceSvg) => {
    workspaceRef.current = workspace;
    const ast = parseWorkspaceToAst(workspace);
    setProgramAst(ast);
    setCppCode(generateArduinoCpp(ast));
  }, []);

  // Starter Projects Menu
  const [startersOpen, setStartersOpen] = useState(false);
  const startersMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (startersMenuRef.current && !startersMenuRef.current.contains(e.target as Node)) {
        setStartersOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLoadStarter = (starterId: string) => {
    const starter = STARTER_PROJECTS.find((s) => s.id === starterId);
    if (!starter) return;
    setSelectedBoard(starter.recommendedBoard);
    setWorkspaceLoadSignal((prev) => ({
      version: prev.version + 1,
      state: starter.workspaceState,
      clearHistory: false,
    }));
    setStartersOpen(false);
  };

  // Firebase Auth & Project Library (Cloud Firestore + localStorage)
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudProjects, setCloudProjects] = useState<SavedProject[]>([]);
  const [localProjects, setLocalProjects] = useState<SavedProject[]>(() =>
    loadLocalProjects(),
  );
  const [projectModalOpen, setProjectModalOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void ensureUserAccount(firebaseUser).catch((err) => {
          console.error('Could not sync user account:', err);
        });
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setCloudProjects([]);
      return;
    }
    const unsub = subscribeCloudProjects(
      user.uid,
      (projects) => setCloudProjects(projects),
      (err) => console.error('Cloud projects sync error:', err),
    );
    return () => unsub();
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled.';
      setBtErrorModal({
        open: true,
        title: 'Google Sign-In Notice',
        message: msg,
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProject = async (name: string) => {
    const ws = workspaceRef.current;
    const rawState = ws
      ? (Blockly.serialization.workspaces.save(ws) as Record<string, unknown>)
      : workspaceLoadSignal.state;

    // Always save locally for instant offline access
    saveLocalProject({
      name,
      boardId: selectedBoard,
      workspaceState: rawState,
    });
    setLocalProjects(loadLocalProjects());

    // Also persist to Cloud Firestore if signed in
    if (user) {
      await saveCloudProject(user, {
        name,
        boardId: selectedBoard,
        workspaceState: rawState,
      });
    }
  };

  const handleLoadSavedProject = (proj: SavedProject) => {
    if (proj.boardId && BOARD_PROFILES[proj.boardId]) {
      setSelectedBoard(proj.boardId);
    }
    setWorkspaceLoadSignal((prev) => ({
      version: prev.version + 1,
      state: proj.workspaceState,
      clearHistory: false,
    }));
  };

  const handleDeleteSavedProject = async (proj: SavedProject) => {
    if (proj.source === 'cloud' && user) {
      await deleteCloudProject(user, proj.id);
    } else {
      setLocalProjects(deleteLocalProject(proj.id));
    }
  };

  // Bluetooth / Serial Hardware Connection & Upload State
  const [connection, setConnection] = useState<HardwareConnection | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  const [btErrorModal, setBtErrorModal] = useState<{
    open: boolean;
    title: string;
    message: string;
  }>({ open: false, title: '', message: '' });

  const [uploadModal, setUploadModal] = useState<{
    open: boolean;
    progress: UploadProgress | null;
    error: string | null;
  }>({ open: false, progress: null, error: null });

  const handleConnectBluetooth = async () => {
    if (connection) {
      await disconnectHardware(connection);
      setConnection(null);
      return;
    }

    setIsConnecting(true);
    try {
      const conn = await connectHardware(selectedBoard, () => {
        setConnection(null);
        setBtErrorModal({
          open: true,
          title: 'Bluetooth Disconnected',
          message:
            'Your Arduino or Bluetooth connection was unplugged or turned off. Reconnect your board before uploading.',
        });
      });
      setConnection(conn);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const isUserCancel =
        rawMsg.toLowerCase().includes('no port selected') ||
        rawMsg.toLowerCase().includes('user cancelled');

      setBtErrorModal({
        open: true,
        title: isUserCancel ? 'No Device Selected' : 'Could Not Connect Bluetooth',
        message: isUserCancel
          ? 'You closed the device picker before choosing your Arduino or HC-05 port. Click Connect Bluetooth to pick a port.'
          : rawMsg,
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const runUpload = async () => {
    if (!connection) {
      setBtErrorModal({
        open: true,
        title: 'Bluetooth Is Disconnected',
        message:
          'Connect your Arduino via HC-05 Bluetooth, USB Serial, or ESP32 BLE first—or download the compiled .hex file to flash manually.',
      });
      return;
    }

    setUploadModal({
      open: true,
      progress: {
        step: 'packaging',
        progressPct: 10,
        message: 'Packaging your Blockly blocks into ATmega328P .hex instructions...',
      },
      error: null,
    });

    try {
      await uploadHexToHardware(connection, compiledHex.hex, (prog) => {
        setUploadModal({
          open: true,
          progress: prog,
          error: null,
        });
      });
    } catch (err) {
      setUploadModal((prev) => ({
        open: true,
        progress: prev.progress,
        error: err instanceof Error ? err.message : 'Upload failed unexpectedly.',
      }));
    }
  };

  const boardProfile = BOARD_PROFILES[selectedBoard];

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#FAF8F4] text-[#1E293B]">
      {/* Top Navigation Bar */}
      <header className="shrink-0 bg-white border-b border-[#E2DDD3] px-4 py-2.5 flex items-center justify-between gap-3 z-30 overflow-x-auto">
        {/* Zone 1: Brand Title */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center text-white shadow-xs">
            <Cpu className="w-5 h-5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#1E293B] whitespace-nowrap">
            TinkerBlocks
          </span>
        </div>

        {/* Zone 2: Starter Projects, Save/Load, Board Selector */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Starter Projects Menu */}
          <div className="relative" ref={startersMenuRef}>
            <button
              type="button"
              onClick={() => setStartersOpen((o) => !o)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAF8F4] hover:bg-[#F3EFE6] border border-[#E2DDD3] text-xs font-semibold text-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#F59E0B]" />
              <span>Starter Projects</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
            </button>

            {startersOpen && (
              <div className="absolute left-0 mt-2 w-72 bg-white border border-[#E2DDD3] rounded-2xl shadow-lg p-2 z-50">
                {STARTER_PROJECTS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    onClick={() => handleLoadStarter(starter.id)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-[#1E293B]">{starter.name}</div>
                    <div className="text-xs text-[#64748B] mt-0.5">{starter.subtitle}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Save / Load Project Button */}
          <button
            type="button"
            onClick={() => setProjectModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAF8F4] hover:bg-[#F3EFE6] border border-[#E2DDD3] text-xs font-semibold text-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[#0284C7]" />
            <span>Save / Load</span>
          </button>

          {/* Board Selector Dropdown */}
          <label className="sr-only" htmlFor="board-selector">
            Select Arduino Board
          </label>
          <select
            id="board-selector"
            value={selectedBoard}
            onChange={async (e) => {
              const nextBoard = e.target.value as BoardId;
              if (connection) {
                await disconnectHardware(connection);
                setConnection(null);
              }
              setSelectedBoard(nextBoard);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F4] hover:bg-[#F3EFE6] border border-[#E2DDD3] text-xs font-semibold text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#0284C7] cursor-pointer whitespace-nowrap shrink-0"
          >
            <option value="uno-hc05">Arduino Uno (HC-05 Bluetooth)</option>
            <option value="nano">Arduino Nano</option>
            <option value="esp32-ble">ESP32 (BLE)</option>
          </select>
        </div>

        {/* Zone 3: Hardware Connection, Upload CTA, Google Sign-In */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleConnectBluetooth()}
            disabled={isConnecting}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              connection
                ? 'bg-[#ECFDF5] border border-[#6EE7B7] text-[#059669] hover:bg-[#D1FAE5]'
                : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
            }`}
          >
            {connection ? (
              <>
                <BluetoothConnected className="w-4 h-4" />
                <span>Connected · Disconnect</span>
              </>
            ) : (
              <>
                <Bluetooth className="w-4 h-4" />
                <span>{isConnecting ? 'Connecting...' : 'Connect Bluetooth'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void runUpload()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload to Arduino</span>
          </button>

          {/* Google Sign-In / Student Profile */}
          {user ? (
            <div className="flex items-center gap-2 pl-2 border-l border-[#E2DDD3] shrink-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Student'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border border-[#E2DDD3] object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#EEF6FF] text-[#0284C7] flex items-center justify-center text-xs font-bold">
                  {(user.displayName || 'S')[0].toUpperCase()}
                </div>
              )}
              <span className="hidden xl:inline text-xs font-semibold text-[#1E293B] max-w-[110px] truncate">
                {user.displayName?.split(' ')[0] || 'Student'}
              </span>
              <button
                type="button"
                onClick={() => void signOutUser()}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F3EFE6] hover:text-[#1E293B] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#FAF8F4] border border-[#CBD5E1] text-xs font-semibold text-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-[#0284C7]" />
              <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile Stage Switcher (< lg) */}
      <div className="lg:hidden flex items-center gap-2 px-4 py-2 bg-white border-b border-[#E2DDD3]">
        <button
          type="button"
          onClick={() => setMobileStage('blocks')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            mobileStage === 'blocks'
              ? 'bg-[#1E293B] text-white'
              : 'bg-[#FAF8F4] text-[#475569]'
          }`}
        >
          Blocks Canvas
        </button>
        <button
          type="button"
          onClick={() => setMobileStage('output')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            mobileStage === 'output'
              ? 'bg-[#1E293B] text-white'
              : 'bg-[#FAF8F4] text-[#475569]'
          }`}
        >
          C++ Code &amp; Circuit
        </button>
      </div>

      {/* Main Split Coding Workspace */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Side: Scratch-style Blockly Drag-and-Drop Canvas */}
        <section
          aria-label="Visual Blockly Coding Canvas"
          className={`lg:w-[58%] h-full min-h-0 border-r border-[#E2DDD3] ${
            mobileStage === 'blocks' ? 'flex-1 lg:flex-none' : 'hidden lg:block'
          }`}
        >
          <BlocklyEditor
            workspaceLoadSignal={workspaceLoadSignal}
            onWorkspaceChange={handleWorkspaceChange}
          />
        </section>

        {/* Right Side: Toggleable Read-Only C++ Code & Virtual Circuit Simulator */}
        <section
          aria-label="Live C++ Preview and Virtual Circuit"
          className={`lg:w-[42%] h-full min-h-0 flex flex-col bg-white ${
            mobileStage === 'output' ? 'flex-1 lg:flex-none' : 'hidden lg:flex'
          }`}
        >
          {/* Segmented Switcher */}
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 bg-[#FAF8F4] border-b border-[#E2DDD3]">
            <div className="inline-flex items-center gap-1 p-1 bg-[#EAE4D7]/70 rounded-xl">
              <button
                type="button"
                onClick={() => setRightTab('code')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  rightTab === 'code'
                    ? 'bg-white text-[#1E293B] shadow-xs'
                    : 'text-[#475569] hover:text-[#1E293B]'
                }`}
              >
                <Code2 className="w-4 h-4 text-[#0284C7]" />
                <span>Arduino C++ Code</span>
              </button>

              <button
                type="button"
                onClick={() => setRightTab('circuit')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  rightTab === 'circuit'
                    ? 'bg-white text-[#1E293B] shadow-xs'
                    : 'text-[#475569] hover:text-[#1E293B]'
                }`}
              >
                <Zap className="w-4 h-4 text-[#F97316]" />
                <span>Virtual Circuit</span>
              </button>
            </div>

            <span className="text-xs text-[#64748B] truncate">
              {connection ? connection.deviceName : boardProfile.shortLabel}
            </span>
          </div>

          <div className="flex-1 min-h-0">
            {rightTab === 'code' ? (
              <CodePreviewPanel
                cppCode={cppCode}
                compiledHex={compiledHex}
                boardLabel={boardProfile.shortLabel}
              />
            ) : (
              <VirtualCircuit ast={programAst} />
            )}
          </div>
        </section>
      </main>

      {/* Modals */}
      <ProjectLibraryModal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        user={user}
        onSignIn={handleGoogleSignIn}
        currentBoardId={selectedBoard}
        cloudProjects={cloudProjects}
        localProjects={localProjects}
        onSaveProject={handleSaveProject}
        onLoadProject={handleLoadSavedProject}
        onDeleteProject={handleDeleteSavedProject}
      />

      <UploadProgressModal
        isOpen={uploadModal.open}
        boardLabel={boardProfile.label}
        progress={uploadModal.progress}
        error={uploadModal.error}
        hexContent={compiledHex.hex}
        byteSize={compiledHex.byteSize}
        onClose={() => setUploadModal({ open: false, progress: null, error: null })}
        onRetry={() => void runUpload()}
      />

      <BluetoothErrorModal
        isOpen={btErrorModal.open}
        title={btErrorModal.title}
        message={btErrorModal.message}
        hexContent={compiledHex.hex}
        onClose={() => setBtErrorModal({ open: false, title: '', message: '' })}
        onReconnect={() => void handleConnectBluetooth()}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TinkerBlocksStudio />
    </ErrorBoundary>
  );
}
