import {
  Blocks,
  Bluetooth,
  Cpu,
  LogIn,
  Play,
  Sparkles,
  Zap,
  ArrowRight,
  Code2,
} from 'lucide-react';
import { STARTER_PROJECTS } from '../arduino/starterProjects';

interface LandingPageProps {
  authBusy: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onEnterGuestMode: (starterId?: string) => void;
}

export function LandingPage({
  authBusy,
  onSignInWithGoogle,
  onEnterGuestMode,
}: LandingPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1E293B]">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2DDD3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center text-white shadow-xs">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-[#1E293B] whitespace-nowrap">
              TinkerBlocks
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#475569]">
            <a href="#features" className="hover:text-[#1E293B] transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#boards" className="hover:text-[#1E293B] transition-colors whitespace-nowrap">
              Supported Boards
            </a>
            <a href="#starters" className="hover:text-[#1E293B] transition-colors whitespace-nowrap">
              Starter Projects
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onEnterGuestMode()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF8F4] hover:bg-[#F3EFE6] border border-[#E2DDD3] text-xs font-semibold text-[#1E293B] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Guest Mode</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignInWithGoogle()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Marketing & Workshop Stage */}
      <main className="flex-1">
        {/* Hero Section */}
        <section className="workshop-grid-bg border-b border-[#E2DDD3]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
                Visual Arduino Studio for Students
              </div>

              <h1
                className="font-display font-bold text-[#1E293B] tracking-tight leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                  textWrap: 'balance',
                }}
              >
                Code real Arduinos with colorful blocks—right in your browser.
              </h1>

              <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl">
                Snap Scratch-style blocks together, test circuits on an interactive virtual Uno
                with real sound and sensors, and upload wirelessly over Bluetooth or USB with no
                backend server needed.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void onSignInWithGoogle()}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm sm:text-base font-bold shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-5 h-5" />
                  <span>{authBusy ? 'Opening Google Sign-In...' : 'Sign in with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEnterGuestMode()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white hover:bg-[#F3EFE6] border border-[#CBD5E1] text-[#1E293B] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 text-[#0284C7]" />
                  <span>Try Without Signing In (Guest Mode)</span>
                </button>
              </div>

              <p className="text-xs text-[#64748B]">
                Sign in with Google to keep your own private project folder in the cloud across
                school computers, or jump straight into Guest Mode.
              </p>
            </div>

            {/* Interactive Visual Workshop Showcase Card */}
            <div className="lg:col-span-6">
              <div className="bg-white border border-[#E2DDD3] rounded-3xl shadow-md overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 bg-[#FAF8F4] border-b border-[#E2DDD3]">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1E293B]">
                    <Cpu className="w-4 h-4 text-[#F97316]" />
                    <span>TinkerBlocks Workspace Preview</span>
                  </div>
                  <span className="text-xs font-mono text-[#64748B]">ATmega328P · 115200 baud</span>
                </div>

                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8F4]/60">
                  {/* Mock Colorful Blocks Stack */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-2">
                      1. Snap Blocks
                    </div>
                    <div className="rounded-xl bg-[#F59E0B] text-white px-3.5 py-2.5 text-xs font-bold shadow-xs">
                      Forever (loop)
                    </div>
                    <div className="ml-3 space-y-1.5">
                      <div className="rounded-xl bg-[#0284C7] text-white px-3 py-2 text-xs font-semibold shadow-xs">
                        Turn LED on Pin 13 HIGH
                      </div>
                      <div className="rounded-xl bg-[#8B5CF6] text-white px-3 py-2 text-xs font-semibold shadow-xs">
                        Play Musical Note C4 on Pin 8
                      </div>
                      <div className="rounded-xl bg-[#EC4899] text-white px-3 py-2 text-xs font-semibold shadow-xs">
                        Move Servo Pin 6 to 90°
                      </div>
                      <div className="rounded-xl bg-[#EA580C] text-white px-3 py-2 text-xs font-semibold shadow-xs">
                        Wait 0.5 seconds
                      </div>
                    </div>
                  </div>

                  {/* Mock Live C++ + Circuit */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      2. Live C++ &amp; Simulator
                    </div>
                    <div className="rounded-xl bg-[#1E293B] p-3 font-mono text-[11px] leading-relaxed text-[#E2E8F0]">
                      <div>
                        <span className="text-[#F59E0B]">void</span>{' '}
                        <span className="text-[#38BDF8]">loop</span>() {'{'}
                      </div>
                      <div className="pl-3">
                        <span className="text-[#38BDF8]">digitalWrite</span>(13,{' '}
                        <span className="text-[#34D399]">HIGH</span>);
                      </div>
                      <div className="pl-3">
                        <span className="text-[#38BDF8]">tone</span>(8,{' '}
                        <span className="text-[#FB923C]">262</span>);
                      </div>
                      <div className="pl-3">
                        <span className="text-[#38BDF8]">delay</span>(
                        <span className="text-[#FB923C]">500</span>);
                      </div>
                      <div>{'}'}</div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#E2DDD3] p-3 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[#1E293B]">Arduino Uno R3</div>
                        <div className="text-[11px] text-[#64748B]">
                          Pushbuttons · Dial · Buzzer · RGB
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-[#FEF3C7] border border-[#F59E0B] flex items-center justify-center text-[#D97706]">
                        <Zap className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Highlights */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E293B]">
              Everything students need to invent with electronics
            </h2>
            <p className="text-sm sm:text-base text-[#475569] mt-2">
              Designed for classrooms and makerspaces—clear readable blocks, safe circuit testing,
              and real compiled machine code.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EEF6FF] text-[#0284C7] flex items-center justify-center">
                <Blocks className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1E293B]">Block Coding</h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Color-coded categories for Pins &amp; LEDs, Inputs &amp; Sensors, Musical Sound,
                Motors &amp; RGB, Logic &amp; Math, and Variables—paired with a live read-only
                Arduino C++ preview.
              </p>
            </div>

            <div className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF7ED] text-[#F97316] flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1E293B]">
                Virtual Circuit Simulator
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Test programs before wiring hardware! Click pushbuttons, turn analog dials (A0–A5),
                hear real Piezo buzzer notes, spin DC &amp; Servo motors, and read Serial Monitor
                logs.
              </p>
            </div>

            <div className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] text-[#059669] flex items-center justify-center">
                <Bluetooth className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1E293B]">
                Wireless Bluetooth Upload
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Compiles your blocks into real ATmega328P `.hex` machine instructions right inside
                the browser and streams firmware via Web Serial (HC-05 / USB) or Web Bluetooth
                (BLE).
              </p>
            </div>
          </div>
        </section>

        {/* Supported Boards & Starter Projects */}
        <section id="boards" className="bg-white border-y border-[#E2DDD3] py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-2xl bg-[#FAF8F4] border border-[#E2DDD3]">
              <div className="text-xs font-bold text-[#0284C7] uppercase tracking-wider">
                Classic Classroom Board
              </div>
              <h3 className="font-display text-base font-bold text-[#1E293B] mt-1">
                Arduino Uno (HC-05 Bluetooth)
              </h3>
              <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                115200 baud STK500 serial flashing over HC-05 / HC-06 Bluetooth or USB cable.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#FAF8F4] border border-[#E2DDD3]">
              <div className="text-xs font-bold text-[#F97316] uppercase tracking-wider">
                Breadboard Ready
              </div>
              <h3 className="font-display text-base font-bold text-[#1E293B] mt-1">Arduino Nano</h3>
              <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                Compact ATmega328P with automatic DTR/RTS reset pulse over Web Serial.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#FAF8F4] border border-[#E2DDD3]">
              <div className="text-xs font-bold text-[#059669] uppercase tracking-wider">
                Wireless BLE
              </div>
              <h3 className="font-display text-base font-bold text-[#1E293B] mt-1">ESP32 (BLE)</h3>
              <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                Connects via browser Web Bluetooth GATT characteristics for wireless programming.
              </p>
            </div>
          </div>
        </section>

        {/* Starter Projects Preview */}
        <section id="starters" className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1E293B]">
                Start fast with 5 classroom starter projects
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Open any template immediately in Guest Mode, or sign in with Google to save your
                modifications.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {STARTER_PROJECTS.map((starter) => (
              <button
                key={starter.id}
                type="button"
                onClick={() => onEnterGuestMode(starter.id)}
                className="text-left p-4 rounded-2xl bg-white border border-[#E2DDD3] hover:border-[#0284C7] hover:shadow-sm transition-all flex flex-col justify-between gap-4 cursor-pointer group"
              >
                <div>
                  <div className="w-8 h-8 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center mb-3">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#1E293B]">
                    {starter.name}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    {starter.subtitle}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] group-hover:translate-x-0.5 transition-transform">
                  <span>Try in Editor</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2DDD3] bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#F97316]" />
            <span className="font-semibold text-[#1E293B]">TinkerBlocks</span>
            <span>· Visual Arduino Coding &amp; Virtual Circuit Lab</span>
          </div>
          <div>Works offline-capable in browser · Web Serial &amp; Web Bluetooth</div>
        </div>
      </footer>
    </div>
  );
}
