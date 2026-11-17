import { useEffect, useRef, useState, useCallback } from 'react';
import * as Blockly from 'blockly';
import { Undo2, Redo2, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { registerArduinoBlocks, TOOLBOX_CONFIG } from '../arduino/blocks';
import { soundEffects } from '../utils/soundEffects';

interface BlocklyEditorProps {
  workspaceLoadSignal: {
    version: number;
    state: Record<string, unknown>;
    clearHistory?: boolean;
  };
  onWorkspaceChange: (workspace: Blockly.WorkspaceSvg) => void;
}

interface HistoryStack {
  past: Record<string, unknown>[];
  present: Record<string, unknown> | null;
  future: Record<string, unknown>[];
}

export function BlocklyEditor({
  workspaceLoadSignal,
  onWorkspaceChange,
}: BlocklyEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const isRestoringRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const onWorkspaceChangeRef = useRef(onWorkspaceChange);
  onWorkspaceChangeRef.current = onWorkspaceChange;

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundEffects.isEnabled());
  const [history, setHistory] = useState<HistoryStack>({
    past: [],
    present: null,
    future: [],
  });
  const historyRef = useRef<HistoryStack>(history);
  historyRef.current = history;

  const commitSnapshot = useCallback((ws: Blockly.WorkspaceSvg, clearFuture = true) => {
    const nextState = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
    const nextJson = JSON.stringify(nextState);
    const curr = historyRef.current;
    if (curr.present && JSON.stringify(curr.present) === nextJson) {
      return;
    }

    const nextHistory: HistoryStack = {
      past: curr.present ? [...curr.past.slice(-39), curr.present] : curr.past,
      present: nextState,
      future: clearFuture ? [] : curr.future,
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }, []);

  const applySnapshot = useCallback((snapshot: Record<string, unknown>) => {
    const ws = workspaceRef.current;
    if (!ws) return;
    isRestoringRef.current = true;
    try {
      Blockly.Events.disable();
      ws.clear();
      Blockly.serialization.workspaces.load(snapshot, ws);
      Blockly.Events.enable();
      onWorkspaceChangeRef.current(ws);
    } finally {
      window.setTimeout(() => {
        isRestoringRef.current = false;
      }, 40);
    }
  }, []);

  const handleUndo = useCallback(() => {
    const curr = historyRef.current;
    if (curr.past.length === 0 || !curr.present) return;
    const previous = curr.past[curr.past.length - 1];
    const nextHistory: HistoryStack = {
      past: curr.past.slice(0, -1),
      present: previous,
      future: [curr.present, ...curr.future].slice(0, 40),
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    applySnapshot(previous);
    soundEffects.playDisconnect();
  }, [applySnapshot]);

  const handleRedo = useCallback(() => {
    const curr = historyRef.current;
    if (curr.future.length === 0 || !curr.present) return;
    const next = curr.future[0];
    const nextHistory: HistoryStack = {
      past: [...curr.past, curr.present].slice(-40),
      present: next,
      future: curr.future.slice(1),
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    applySnapshot(next);
    soundEffects.playConnect();
  }, [applySnapshot]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEffects.setEnabled(next);
    if (next) {
      soundEffects.playConnect();
    }
  };

  const handleResetZoom = () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    ws.setScale(0.95);
    ws.scrollCenter();
  };

  // Initialize Blockly workspace once
  useEffect(() => {
    if (!containerRef.current) return;
    registerArduinoBlocks();

    const workspace = Blockly.inject(containerRef.current, {
      toolbox: TOOLBOX_CONFIG,
      renderer: 'zelos',
      grid: {
        spacing: 24,
        length: 0,
        colour: '#E5E0D5',
        snap: true,
      },
      zoom: {
        controls: true,
        wheel: true,
        startScale: 0.92,
        maxScale: 1.6,
        minScale: 0.5,
        scaleSpeed: 1.1,
      },
      trashcan: true,
      move: {
        scrollbars: true,
        drag: true,
        wheel: true,
      },
    });

    workspaceRef.current = workspace;

    const listener = (event: Blockly.Events.Abstract) => {
      if (isRestoringRef.current) return;

      // Playful Sound Effects on Drag, Connect, Disconnect
      if (event.type === Blockly.Events.BLOCK_DRAG) {
        const dragEvent = event as Blockly.Events.BlockDrag;
        if (dragEvent.isStart) {
          isDraggingRef.current = true;
          soundEffects.playDrag();
        } else {
          isDraggingRef.current = false;
          if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = window.setTimeout(() => {
            if (!isRestoringRef.current && workspaceRef.current) {
              commitSnapshot(workspaceRef.current);
              onWorkspaceChangeRef.current(workspaceRef.current);
            }
          }, 60);
        }
        return;
      }

      if (event.type === Blockly.Events.BLOCK_MOVE) {
        const moveEvent = event as Blockly.Events.BlockMove;
        const hadParent = Boolean(moveEvent.oldParentId);
        const hasParent = Boolean(moveEvent.newParentId);

        if (!hadParent && hasParent) {
          soundEffects.playConnect();
        } else if (hadParent && !hasParent) {
          soundEffects.playDisconnect();
        } else if (
          hadParent &&
          hasParent &&
          (moveEvent.oldParentId !== moveEvent.newParentId ||
            moveEvent.oldInputName !== moveEvent.newInputName)
        ) {
          soundEffects.playConnect();
        }
      }

      if (
        event.type === Blockly.Events.BLOCK_CREATE ||
        event.type === Blockly.Events.BLOCK_DELETE ||
        event.type === Blockly.Events.BLOCK_CHANGE ||
        event.type === Blockly.Events.BLOCK_MOVE
      ) {
        if (!isDraggingRef.current) {
          if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = window.setTimeout(() => {
            if (!isRestoringRef.current && workspaceRef.current) {
              commitSnapshot(workspaceRef.current);
              onWorkspaceChangeRef.current(workspaceRef.current);
            }
          }, 90);
        } else {
          onWorkspaceChangeRef.current(workspace);
        }
      }
    };

    workspace.addChangeListener(listener);

    const resizeObserver = new ResizeObserver(() => {
      Blockly.svgResize(workspace);
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      resizeObserver.disconnect();
      workspace.removeChangeListener(listener);
      workspace.dispose();
      workspaceRef.current = null;
    };
  }, [commitSnapshot]);

  // Load workspace state when starter or saved project changes
  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;

    isRestoringRef.current = true;
    try {
      Blockly.Events.disable();
      ws.clear();
      Blockly.serialization.workspaces.load(workspaceLoadSignal.state, ws);
      Blockly.Events.enable();
      ws.setScale(0.92);
      onWorkspaceChangeRef.current(ws);

      const savedSnapshot = Blockly.serialization.workspaces.save(ws) as Record<string, unknown>;
      if (workspaceLoadSignal.clearHistory) {
        const fresh: HistoryStack = { past: [], present: savedSnapshot, future: [] };
        historyRef.current = fresh;
        setHistory(fresh);
      } else {
        const curr = historyRef.current;
        const nextHistory: HistoryStack = {
          past: curr.present ? [...curr.past.slice(-39), curr.present] : curr.past,
          present: savedSnapshot,
          future: [],
        };
        historyRef.current = nextHistory;
        setHistory(nextHistory);
      }
    } finally {
      window.setTimeout(() => {
        isRestoringRef.current = false;
      }, 60);
    }
  }, [workspaceLoadSignal]);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;

      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        e.key.toLowerCase() === 'y' ||
        (e.key.toLowerCase() === 'z' && e.shiftKey)
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  return (
    <div className="relative h-full w-full flex flex-col workshop-grid-bg overflow-hidden">
      {/* Floating Workshop Canvas Controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-[#E2DDD3] rounded-xl p-1.5 shadow-sm">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.past.length === 0}
          title="Undo block change (Ctrl+Z)"
          aria-label="Undo"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#1E293B] hover:bg-[#F3EFE6] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Undo2 className="w-4 h-4 text-[#475569]" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={handleRedo}
          disabled={history.future.length === 0}
          title="Redo block change (Ctrl+Y)"
          aria-label="Redo"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#1E293B] hover:bg-[#F3EFE6] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Redo2 className="w-4 h-4 text-[#475569]" />
          <span>Redo</span>
        </button>

        <div className="w-px h-5 bg-[#E2DDD3] mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={handleToggleSound}
          title={soundEnabled ? 'Mute block sound effects' : 'Enable block sound effects'}
          aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            soundEnabled
              ? 'bg-[#EEF6FF] text-[#0284C7] hover:bg-[#E0F0FF]'
              : 'text-[#64748B] hover:bg-[#F3EFE6]'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span>{soundEnabled ? 'SFX On' : 'Muted'}</span>
        </button>

        <button
          type="button"
          onClick={handleResetZoom}
          title="Center and reset workspace zoom"
          aria-label="Center workspace"
          className="inline-flex items-center justify-center p-2 rounded-lg text-[#475569] hover:bg-[#F3EFE6] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Blockly Mount Container */}
      <div ref={containerRef} className="flex-1 w-full h-full min-h-0" />
    </div>
  );
}
