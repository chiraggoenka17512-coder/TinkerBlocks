import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bluetooth,
  BluetoothConnected,
  Bot,
  Cable,
  Check,
  ChevronDown,
  Code2,
  Cpu,
  Download,
  FolderOpen,
  Home,
  Save,
  Sparkles,
  Upload,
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
import { AiCodingBuddy } from './components/AiCodingBuddy';
import { BlocklyEditor } from './components/BlocklyEditor';
import { CodePreviewPanel } from './components/CodePreviewPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BluetoothErrorModal, UploadProgressModal } from './components/HardwareModals';
import { LandingPage } from './components/LandingPage';
import { ProjectLibraryModal } from './components/ProjectLibraryModal';
import { ProjectsDashboard } from './components/ProjectsDashboard';
import { SerialBuildDrawer } from './components/SerialBuildDrawer';
import { VirtualCircuit, type SerialLogEntry } from './components/VirtualCircuit';
import { WiringGuideModal } from './components/WiringGuideModal';
import {
  auth,
  bulkDeleteCloudProjects,
  deleteCloudProject,
  duplicateCloudProject,
  ensureUserAccount,
  renameCloudProject,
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
  buzzerPins: [],
  buttonPins: [],
  analogPins: [],
  rgbConfigs: [],
  motorConfigs: [],
  ultrasonicPairs: [],
  variables: [],
  usesSerial: false,
};

const BLANK_WORKSPACE_STATE: Record<string, unknown> = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'arduino_on_start',
        id: 'blank_start',
        x: 42,
        y: 36,
      },
      {
        type: 'arduino_forever',
        id: 'blank_forever',
        x: 42,
        y: 174,
      },
    ],
  },
};

type AppView = 'landing' | 'dashboard' | 'editor';

function TinkerBlocksStudio() {
  const [view, setView] = useState<AppView>('landing');
  const [selectedBoard, setSelectedBoard] = useState<BoardId>('uno-hc05');
  const [rightTab, setRightTab] = useState<'code' | 'tutor'>('code');
  const [mobileStage, setMobileStage] = useState<'hardware' | 'blocks' | 'inspector'>('blocks');

  // Inline editable project title + Saved status
  const [projectTitle, setProjectTitle] = useState('Blinking LED');
  const [activeLocalId, setActiveLocalId] = useState<string>('active_workspace_draft');
  const [activeCloudId, setActiveCloudId] = useState<string | undefined>(undefined);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');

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
  const autoSaveTimerRef = useRef<number | null>(null);

  const compiledHex = useMemo(() => compileAstToAtmega328pHex(programAst), [programAst]);

  // Unified Serial Monitor logs shared between Hardware Bench (left) and Serial & Build Drawer (right)
  const [serialLogs, setSerialLogs] = useState<SerialLogEntry[]>([]);
  const serialIdRef = useRef(1);

  const handleAppendSerialLog = useCallback((direction: 'TX' | 'RX' | 'SIM', text: string) => {
    const time = new Date().toTimeString().slice(0, 8);
    setSerialLogs((prev) => [
      ...prev.slice(-79),
      { id: serialIdRef.current++, time, direction, text },
    ]);
  }, []);

  // Header Menus (File ▾, Templates ▾) & Wiring Modal
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [wiringOpen, setWiringOpen] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const templatesMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
      if (templatesMenuRef.current && !templatesMenuRef.current.contains(e.target as Node)) {
        setTemplatesOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Firebase Auth & Project Library (Cloud Firestore + localStorage)
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudProjects, setCloudProjects] = useState<SavedProject[]>([]);
  const [localProjects, setLocalProjects] = useState<SavedProject[]>(() =>
    loadLocalProjects(),
  );
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const isGuestSessionRef = useRef(false);

  const getCurrentWorkspaceJson = useCallback((): Record<string, unknown> => {
    const ws = workspaceRef.current;
    if (ws) {
      return Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
    }
    return workspaceLoadSignal.state;
  }, [workspaceLoadSignal.state]);

  const persistActiveWorkspace = useCallback(
    async (titleOverride?: string, forceCreateCloud = false) => {
      const rawState = getCurrentWorkspaceJson();
      const cleanName = (titleOverride ?? projectTitle).trim() || 'Untitled Sketch';

      setSaveStatus('saving');

      if (user) {
        if (activeCloudId || forceCreateCloud) {
          try {
            const savedId = await saveCloudProject(user, {
              id: activeCloudId,
              name: cleanName,
              boardId: selectedBoard,
              workspaceJson: rawState,
            });
            setActiveCloudId(savedId);
            setSaveStatus('saved');
            return;
          } catch (err) {
            console.error('Cloud save failed:', err);
            setSaveStatus('unsaved');
            return;
          }
        }
        setSaveStatus('unsaved');
        return;
      }

      const savedLocal = saveLocalProject({
        id: activeLocalId,
        name: cleanName,
        boardId: selectedBoard,
        workspaceState: rawState,
      });
      setActiveLocalId(savedLocal.id);
      setLocalProjects(loadLocalProjects());
      setSaveStatus('saved');
    },
    [
      activeCloudId,
      activeLocalId,
      getCurrentWorkspaceJson,
      projectTitle,
      selectedBoard,
      user,
    ],
  );

  const handleExplicitSave = async () => {
    setFileMenuOpen(false);
    await persistActiveWorkspace(projectTitle, true);
  };

  const handleWorkspaceChange = useCallback(
    (workspace: Blockly.WorkspaceSvg) => {
      workspaceRef.current = workspace;
      const ast = parseWorkspaceToAst(workspace);
      setProgramAst(ast);
      setCppCode(generateArduinoCpp(ast));

      setSaveStatus('unsaved');
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = window.setTimeout(() => {
        void persistActiveWorkspace();
      }, 950);
    },
    [persistActiveWorkspace],
  );

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  const loadStarterIntoEditor = (starterId: string) => {
    const starter = STARTER_PROJECTS.find((s) => s.id === starterId);
    if (!starter) return;
    setSelectedBoard(starter.recommendedBoard);
    setProjectTitle(starter.name);
    setActiveCloudId(undefined);
    setSaveStatus(user ? 'unsaved' : 'saved');
    setWorkspaceLoadSignal((prev) => ({
      version: prev.version + 1,
      state: starter.workspaceState,
      clearHistory: true,
    }));
    setTemplatesOpen(false);
  };

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFileMenuOpen(false);
  };

  // Auth listener: routes signed-in user to My Projects Dashboard, signed-out user to Landing Page
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        isGuestSessionRef.current = false;
        void ensureUserAccount(firebaseUser).catch((err) => {
          console.error('Could not sync user account:', err);
        });
        setView((prev) => (prev === 'landing' ? 'dashboard' : prev));
      } else {
        setActiveCloudId(undefined);
        setCloudProjects([]);
        setView((prev) => (isGuestSessionRef.current && prev === 'editor' ? 'editor' : 'landing'));
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setCloudProjects([]);
      setCloudLoading(false);
      return;
    }
    setCloudLoading(true);
    const unsub = subscribeCloudProjects(
      user.uid,
      (projects) => {
        setCloudProjects(projects);
        setCloudLoading(false);
      },
      (err) => {
        console.error('Cloud projects sync error:', err);
        setCloudLoading(false);
      },
    );
    return () => unsub();
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      isGuestSessionRef.current = false;
      setView('dashboard');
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

  const handleSignOut = async () => {
    isGuestSessionRef.current = false;
    setActiveCloudId(undefined);
    await signOutUser();
    setView('landing');
  };

  const handleEnterGuestMode = (starterId?: string) => {
    isGuestSessionRef.current = true;
    const starter = starterId
      ? STARTER_PROJECTS.find((s) => s.id === starterId) ?? STARTER_PROJECTS[0]
      : STARTER_PROJECTS[0];
    setSelectedBoard(starter.recommendedBoard);
    setProjectTitle(starter.name);
    setActiveCloudId(undefined);
    setActiveLocalId(`guest_${starter.id}_${Date.now()}`);
    setSaveStatus('saved');
    setWorkspaceLoadSignal((prev) => ({
      version: prev.version + 1,
      state: starter.workspaceState,
      clearHistory: true,
    }));
    setView('editor');
  };

  // Dashboard Actions
  const handleDashboardNewProject = (starterId?: string) => {
    const starter = starterId ? STARTER_PROJECTS.find((s) => s.id === starterId) : undefined;
    setSelectedBoard(starter?.recommendedBoard ?? 'uno-hc05');
    setProjectTitle(starter?.name ?? 'Untitled Arduino Project');
    setActiveCloudId(undefined);
    setSaveStatus('unsaved');
    setWorkspaceLoadSignal((prev) => ({
      version: prev.version + 1,
      state: starter ? starter.workspaceState : BLANK_WORKSPACE_STATE,
      clearHistory: true,
    }));
    setView('editor');
  };

  const handleDashboardOpenProject = (proj: SavedProject) => {
    if (proj.boardId && BOARD_PROFILES[proj.boardId]) {
      setSelectedBoard(proj.boardId);
    }
    setProjectTitle(proj.name);
    if (proj.source === 'cloud') {
      setActiveCloudId(proj.id);
    } else {
      setActiveLocalId(proj.id);
      setActiveCloudId(undefined);
    }
    setSaveStatus('saved');
    setWorkspaceLoadSignal((prev) => ({
      version: prev.version + 1,
      state: proj.workspaceState,
      clearHistory: true,
    }));
    setView('editor');
  };

  const handleRenameCloudProject = async (projectId: string, newName: string) => {
    if (!user) return;
    await renameCloudProject(user, projectId, newName);
  };

  const handleDuplicateCloudProject = async (proj: SavedProject) => {
    if (!user) return;
    await duplicateCloudProject(user, proj);
  };

  const handleDeleteCloudProjectById = async (projectId: string) => {
    if (!user) return;
    await deleteCloudProject(user, projectId);
    if (activeCloudId === projectId) {
      setActiveCloudId(undefined);
    }
  };

  const handleBulkDeleteCloud = async (projectIds: string[]) => {
    if (!user) return;
    await bulkDeleteCloudProjects(user, projectIds);
    if (activeCloudId && projectIds.includes(activeCloudId)) {
      setActiveCloudId(undefined);
    }
  };

  const handleSaveProjectFromModal = async (name: string) => {
    const rawState = getCurrentWorkspaceJson();
    const cleanName = name.trim() || 'Untitled Sketch';
    setProjectTitle(cleanName);
    setSaveStatus('saving');

    const localRec = saveLocalProject({
      name: cleanName,
      boardId: selectedBoard,
      workspaceState: rawState,
    });
    setActiveLocalId(localRec.id);
    setLocalProjects(loadLocalProjects());

    if (user) {
      const cloudId = await saveCloudProject(user, {
        id: activeCloudId,
        name: cleanName,
        boardId: selectedBoard,
        workspaceJson: rawState,
      });
      setActiveCloudId(cloudId);
    }
    setSaveStatus('saved');
  };

  const handleDeleteSavedProjectFromModal = async (proj: SavedProject) => {
    if (proj.source === 'cloud' && user) {
      await deleteCloudProject(user, proj.id);
      if (activeCloudId === proj.id) setActiveCloudId(undefined);
    } else {
      setLocalProjects(deleteLocalProject(proj.id));
    }
  };

  const handleReturnHome = async () => {
    setFileMenuOpen(false);
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    if (user && activeCloudId) {
      await persistActiveWorkspace(projectTitle, false);
    } else if (!user) {
      await persistActiveWorkspace(projectTitle, false);
    }

    if (user) {
      setView('dashboard');
    } else {
      isGuestSessionRef.current = false;
      setView('landing');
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
          ? 'You closed the device picker before choosing your Arduino or HC-05 port. Click Connect to pick a port.'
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
          'Connect your Arduino via HC-05 Bluetooth, USB Serial, or ESP32 BLE first—or use File -> Download .hex to flash manually.',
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

  // VIEW 1: Landing Page (when signed out)
  if (view === 'landing' && !user) {
    return (
      <>
        <LandingPage
          authBusy={authBusy}
          onSignInWithGoogle={handleGoogleSignIn}
          onEnterGuestMode={handleEnterGuestMode}
        />
        <BluetoothErrorModal
          isOpen={btErrorModal.open}
          title={btErrorModal.title}
          message={btErrorModal.message}
          hexContent={compiledHex.hex}
          onClose={() => setBtErrorModal({ open: false, title: '', message: '' })}
          onReconnect={() => void handleConnectBluetooth()}
        />
      </>
    );
  }

  // VIEW 2: My Projects Dashboard (after signing in)
  if (view === 'dashboard' && user) {
    return (
      <ProjectsDashboard
        user={user}
        projects={cloudProjects}
        loading={cloudLoading}
        onSignOut={handleSignOut}
        onNewProject={handleDashboardNewProject}
        onOpenProject={handleDashboardOpenProject}
        onRenameProject={handleRenameCloudProject}
        onDuplicateProject={handleDuplicateCloudProject}
        onDeleteProject={handleDeleteCloudProjectById}
        onBulkDeleteProjects={handleBulkDeleteCloud}
      />
    );
  }

  // VIEW 3: Authentic 3-Column Hardware Engineering Studio
  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* 1. Authentic Arduino Studio Header (#005F6B, 52px height) */}
      <header className="h-[52px] shrink-0 bg-[#005F6B] border-b border-[#004650] px-4 sm:px-5 flex items-center justify-between gap-3 z-30">
        {/* Left Zone: Brand + Inline Editable Project Name + File ▾ + Templates ▾ + Wiring */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Brand */}
          <div className="flex items-center gap-2 shrink-0 pr-1">
            <div className="w-7 h-7 rounded-[6px] bg-[#00878F] border border-white/20 flex items-center justify-center text-white">
              <Cpu className="w-4 h-4" />
            </div>
            <span className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap hidden md:inline">
              TinkerBlocks
            </span>
          </div>

          {/* Inline Editable Project Name */}
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => {
                setProjectTitle(e.target.value);
                setSaveStatus('unsaved');
              }}
              onBlur={() => void persistActiveWorkspace()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              maxLength={80}
              aria-label="Project name"
              className="w-32 sm:w-40 px-2.5 py-1 rounded-[6px] bg-[#004E58] border border-white/15 hover:border-white/30 focus:border-[#38BDF8] focus:bg-[#00444D] text-xs font-semibold text-white placeholder:text-white/60 focus:outline-none transition-colors truncate"
            />
            {saveStatus === 'saved' && (
              <span
                title="Saved"
                className="hidden xl:inline-flex items-center gap-0.5 text-[11px] font-medium text-[#A7F3D0] whitespace-nowrap"
              >
                <Check className="w-3 h-3" />
                <span>Saved</span>
              </span>
            )}
          </div>

          <div className="w-px h-5 bg-white/20 mx-0.5 hidden sm:block" aria-hidden="true" />

          {/* Compact File ▾ Dropdown */}
          <div className="relative shrink-0" ref={fileMenuRef}>
            <button
              type="button"
              onClick={() => {
                setFileMenuOpen((o) => !o);
                setTemplatesOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#004E58] hover:bg-[#00444D] border border-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>File</span>
              <ChevronDown className="w-3.5 h-3.5 text-white/75" />
            </button>

            {fileMenuOpen && (
              <div className="absolute left-0 mt-1.5 w-52 bg-white border border-[#CBD5E1] rounded-[6px] shadow-lg py-1 z-50 text-[#0F172A]">
                <button
                  type="button"
                  onClick={() => void handleReturnHome()}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-[#005F6B]" />
                  <span>{user ? 'Home / My Projects' : 'Home'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExplicitSave()}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{user ? 'Save to Cloud' : 'Save Locally'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFileMenuOpen(false);
                    setProjectModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#475569]" />
                  <span>Load Project...</span>
                </button>

                <div className="my-1 border-t border-[#E2E8F0]" />

                <button
                  type="button"
                  onClick={() => triggerDownload('tinkerblocks_sketch.ino', cppCode)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Download .ino</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload('tinkerblocks_firmware.hex', compiledHex.hex)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Download .hex</span>
                </button>
              </div>
            )}
          </div>

          {/* Compact Templates ▾ Dropdown */}
          <div className="relative shrink-0" ref={templatesMenuRef}>
            <button
              type="button"
              onClick={() => {
                setTemplatesOpen((o) => !o);
                setFileMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#004E58] hover:bg-[#00444D] border border-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FDE047]" />
              <span>Templates</span>
              <ChevronDown className="w-3.5 h-3.5 text-white/75" />
            </button>

            {templatesOpen && (
              <div className="absolute left-0 mt-1.5 w-68 bg-white border border-[#CBD5E1] rounded-[6px] shadow-lg py-1 z-50 text-[#0F172A]">
                {STARTER_PROJECTS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    onClick={() => loadStarterIntoEditor(starter.id)}
                    className="w-full text-left px-3 py-2 hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[#0F172A]">{starter.name}</div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">{starter.subtitle}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Wiring Button */}
          <button
            type="button"
            onClick={() => setWiringOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#004E58] hover:bg-[#00444D] border border-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cable className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Wiring</span>
          </button>
        </div>

        {/* Right Zone: Compact Board Selector + Connect + Bold Upload (Generous Right Padding) */}
        <div className="flex items-center gap-2 shrink-0 pr-1">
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
            className="px-2.5 py-1.5 rounded-[6px] bg-[#004E58] hover:bg-[#00444D] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8] cursor-pointer whitespace-nowrap"
          >
            <option value="uno-hc05" className="text-[#0F172A] bg-white">
              Arduino Uno · HC-05
            </option>
            <option value="nano" className="text-[#0F172A] bg-white">
              Arduino Nano
            </option>
            <option value="esp32-ble" className="text-[#0F172A] bg-white">
              ESP32 · BLE
            </option>
          </select>

          <button
            type="button"
            onClick={() => void handleConnectBluetooth()}
            disabled={isConnecting}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              connection
                ? 'bg-[#059669] border-[#34D399] text-white hover:bg-[#047857]'
                : 'bg-[#004E58] border-white/20 text-white hover:bg-[#00444D]'
            }`}
          >
            {connection ? (
              <>
                <BluetoothConnected className="w-3.5 h-3.5" />
                <span>Connected</span>
              </>
            ) : (
              <>
                <Bluetooth className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{isConnecting ? 'Pairing...' : 'Connect'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void runUpload()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Pane Switcher (< lg) */}
      <div className="lg:hidden shrink-0 grid grid-cols-3 gap-1.5 px-3 py-1.5 bg-white border-b border-[#CBD5E1]">
        <button
          type="button"
          onClick={() => setMobileStage('hardware')}
          className={`py-1.5 rounded-[6px] text-xs font-semibold border cursor-pointer ${
            mobileStage === 'hardware'
              ? 'bg-[#005F6B] border-[#005F6B] text-white'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
          }`}
        >
          Hardware
        </button>
        <button
          type="button"
          onClick={() => setMobileStage('blocks')}
          className={`py-1.5 rounded-[6px] text-xs font-semibold border cursor-pointer ${
            mobileStage === 'blocks'
              ? 'bg-[#005F6B] border-[#005F6B] text-white'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
          }`}
        >
          Blocks
        </button>
        <button
          type="button"
          onClick={() => setMobileStage('inspector')}
          className={`py-1.5 rounded-[6px] text-xs font-semibold border cursor-pointer ${
            mobileStage === 'inspector'
              ? 'bg-[#005F6B] border-[#005F6B] text-white'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
          }`}
        >
          Code &amp; AI
        </button>
      </div>

      {/* 2. Three-Column Workbench Layout (Zero Overlapping Elements) */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Pane (324px — Interactive Hardware Bench) */}
        <section
          aria-label="Interactive Hardware Bench"
          className={`lg:w-[324px] lg:shrink-0 h-full min-h-0 border-r border-[#CBD5E1] ${
            mobileStage === 'hardware' ? 'flex-1 lg:flex-none' : 'hidden lg:block'
          }`}
        >
          <VirtualCircuit ast={programAst} onSerialLog={handleAppendSerialLog} />
        </section>

        {/* Center Pane (Fluid — Category Rail + Dotted Blockly Canvas) */}
        <section
          aria-label="Visual Blockly Canvas"
          className={`flex-1 min-w-0 h-full min-h-0 ${
            mobileStage === 'blocks' ? 'block' : 'hidden lg:block'
          }`}
        >
          <BlocklyEditor
            workspaceLoadSignal={workspaceLoadSignal}
            onWorkspaceChange={handleWorkspaceChange}
          />
        </section>

        {/* Right Pane (360px — Tabbed C++ / AI Tutor Inspector + Serial & Build Drawer) */}
        <aside
          aria-label="Code and AI Inspector"
          className={`lg:w-[360px] lg:shrink-0 h-full min-h-0 border-l border-[#CBD5E1] flex flex-col bg-white ${
            mobileStage === 'inspector' ? 'flex-1 lg:flex-none' : 'hidden lg:flex'
          }`}
        >
          {/* Top Tabs: C++ Code | AI Tutor */}
          <div className="shrink-0 flex items-center bg-[#F8FAFC] border-b border-[#CBD5E1] px-2 pt-1.5 gap-1">
            <button
              type="button"
              onClick={() => setRightTab('code')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-[6px] text-xs font-semibold border-t border-x transition-colors whitespace-nowrap cursor-pointer ${
                rightTab === 'code'
                  ? 'bg-white border-[#CBD5E1] text-[#0F172A] -mb-px pb-[9px]'
                  : 'bg-transparent border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>C++ Code</span>
            </button>

            <button
              type="button"
              onClick={() => setRightTab('tutor')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-[6px] text-xs font-semibold border-t border-x transition-colors whitespace-nowrap cursor-pointer ${
                rightTab === 'tutor'
                  ? 'bg-white border-[#CBD5E1] text-[#0F172A] -mb-px pb-[9px]'
                  : 'bg-transparent border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Bot className="w-3.5 h-3.5 text-[#005F6B]" />
              <span>AI Tutor</span>
            </button>
          </div>

          {/* Active Inspector Tab */}
          <div className="flex-1 min-h-0">
            {rightTab === 'code' ? (
              <CodePreviewPanel cppCode={cppCode} boardLabel={boardProfile.shortLabel} />
            ) : (
              <AiCodingBuddy
                cppCode={cppCode}
                boardLabel={boardProfile.label}
                projectTitle={projectTitle}
              />
            )}
          </div>

          {/* Bottom Collapsible Serial Monitor & Build Info Drawer */}
          <SerialBuildDrawer
            compiledHex={compiledHex}
            serialLogs={serialLogs}
            onClearLogs={() => setSerialLogs([])}
            onSendSerial={(text) => handleAppendSerialLog('RX', text)}
          />
        </aside>
      </main>

      {/* Modals */}
      <WiringGuideModal
        isOpen={wiringOpen}
        onClose={() => setWiringOpen(false)}
        ast={programAst}
        boardId={selectedBoard}
      />

      <ProjectLibraryModal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        user={user}
        onSignIn={handleGoogleSignIn}
        currentBoardId={selectedBoard}
        cloudProjects={cloudProjects}
        localProjects={localProjects}
        onSaveProject={handleSaveProjectFromModal}
        onLoadProject={handleDashboardOpenProject}
        onDeleteProject={handleDeleteSavedProjectFromModal}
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
