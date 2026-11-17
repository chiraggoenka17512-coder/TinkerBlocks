import { useState, type ReactNode } from 'react';
import { Check, Copy, Download, FileCode2, Cpu, ChevronDown, ChevronUp } from 'lucide-react';
import type { CompiledAvrResult } from '../arduino/avrHexCompiler';

interface CodePreviewPanelProps {
  cppCode: string;
  compiledHex: CompiledAvrResult;
  boardLabel: string;
}

function highlightCppLine(line: string): ReactNode {
  const commentIdx = line.indexOf('//');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens = codePart.split(
    /(\b(?:void|int|long|unsigned|for|if|else|return|Servo|#include)\b|\b(?:setup|loop|pinMode|digitalWrite|analogWrite|delay|delayMicroseconds|pulseIn|readUltrasonicCm|write|attach)\b|\b(?:HIGH|LOW|OUTPUT|INPUT|true|false)\b|\b\d+(?:\.\d+)?\b|<Servo\.h>)/g,
  );

  return (
    <>
      {tokens.map((token, idx) => {
        if (!token) return null;
        if (/^(void|int|long|unsigned|for|if|else|return|Servo|#include)$/.test(token)) {
          return (
            <span key={idx} className="text-[#F59E0B] font-medium">
              {token}
            </span>
          );
        }
        if (
          /^(setup|loop|pinMode|digitalWrite|analogWrite|delay|delayMicroseconds|pulseIn|readUltrasonicCm|write|attach)$/.test(
            token,
          )
        ) {
          return (
            <span key={idx} className="text-[#38BDF8]">
              {token}
            </span>
          );
        }
        if (/^(HIGH|LOW|OUTPUT|INPUT|true|false)$/.test(token)) {
          return (
            <span key={idx} className="text-[#34D399] font-medium">
              {token}
            </span>
          );
        }
        if (/^\d+(?:\.\d+)?$/.test(token)) {
          return (
            <span key={idx} className="text-[#FB923C]">
              {token}
            </span>
          );
        }
        if (token === '<Servo.h>') {
          return (
            <span key={idx} className="text-[#A7F3D0]">
              {token}
            </span>
          );
        }
        return (
          <span key={idx} className="text-[#E2E8F0]">
            {token}
          </span>
        );
      })}
      {commentPart && <span className="text-[#64748B] italic">{commentPart}</span>}
    </>
  );
}

export function CodePreviewPanel({
  cppCode,
  compiledHex,
  boardLabel,
}: CodePreviewPanelProps) {
  const [copied, setCopied] = useState(false);
  const [showAvrPreview, setShowAvrPreview] = useState(false);

  const lines = cppCode.split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cppCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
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
  };

  return (
    <div className="flex flex-col h-full bg-[#1E293B] text-[#E2E8F0]">
      {/* Read-Only Code Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#0F172A] border-b border-[#334155]">
        <div className="flex items-center gap-2 text-xs text-[#94A3B8] min-w-0">
          <FileCode2 className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <span className="font-semibold text-[#F8FAFC] whitespace-nowrap">
            sketch.ino
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">Read-Only C++ · {boardLabel}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1E293B] hover:bg-[#334155] text-[#E2E8F0] transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#34D399]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#94A3B8]" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => triggerDownload('tinkerblocks_sketch.ino', cppCode)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1E293B] hover:bg-[#334155] text-[#E2E8F0] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>.ino</span>
          </button>

          <button
            type="button"
            onClick={() => triggerDownload('tinkerblocks_firmware.hex', compiledHex.hex)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1E293B] hover:bg-[#334155] text-[#E2E8F0] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#FB923C]" />
            <span>.hex</span>
          </button>
        </div>
      </div>

      {/* Read-Only Code Scrollable Surface */}
      <div className="flex-1 overflow-auto p-4 font-mono text-[13.5px] leading-6 select-text">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx} className="hover:bg-[#334155]/35">
                <td className="pr-4 text-right text-[#64748B] select-none tabular-nums w-9 align-top">
                  {idx + 1}
                </td>
                <td className="whitespace-pre font-mono">{highlightCppLine(line)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Collapsible ATmega328P Machine-Code / HEX Inspector */}
      <div className="border-t border-[#334155] bg-[#0F172A]">
        <button
          type="button"
          onClick={() => setShowAvrPreview((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1E293B] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5 text-[#FB923C]" />
            <span>Compiled ATmega328P Machine Code</span>
            <span className="text-[#64748B] tabular-nums">
              · {compiledHex.byteSize} bytes ({compiledHex.wordCount} AVR words)
            </span>
          </span>
          {showAvrPreview ? (
            <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
          ) : (
            <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
          )}
        </button>

        {showAvrPreview && (
          <div className="px-4 pb-3 pt-1 max-h-40 overflow-auto border-t border-[#1E293B] font-mono text-[11.5px] leading-5 text-[#94A3B8] space-y-0.5">
            {compiledHex.disassemblyPreview.map((entry, idx) => (
              <div key={idx} className="tabular-nums">
                {entry}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
