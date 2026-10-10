import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Home, BookOpen, Users } from "lucide-react";
import { NavBar } from "../components/NavBar";
import { PixelHero } from "../components/PixelHero";

export const HomePage = () => {
  const navigate = useNavigate();
  const [internalTab, setInternalTab] = useState("home");
  
  const navItems = [
    { name: "Home", view: "home", icon: Home },
    { name: "Docs", view: "docs", icon: BookOpen },
    { name: "About Us", view: "about", icon: Users }
  ];

  let content = null;

  if (internalTab === "home") {
    content = (
      <PixelHero
        word1="Build Right Studios"
        word2="- Pager"
        description="Interfaces with refined motion. Real-time dispatcher page system and team emergency alerts."
        primaryCta="Go to Login"
        primaryCtaMobile="Login"
        onPrimaryClick={() => navigate("/login")}
      />
    );
  } else if (internalTab === "docs") {
    content = (
      <div
        className="min-h-screen flex items-center justify-center font-light relative overflow-hidden w-full px-4 py-24 sm:py-32 bg-slate-950"
        style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.07) 0%, transparent 50%), radial-gradient(ellipse at bottom right, rgba(168,85,247,0.07) 0%, transparent 50%), #020617" }}
      >
        <div className="mx-auto max-w-4xl w-full z-10 my-12">
          <div className="rounded-[32px] p-8 md:p-12 w-full h-full text-white bg-slate-900/80 border border-slate-800 backdrop-blur-sm shadow-2xl">
            <div className="space-y-8">
              <div>
                <span className="text-xs uppercase tracking-[0.25em] text-cyan-400 font-semibold">Documentation</span>
                <h1 className="text-4xl font-extrabold mt-2">Dispatch System Operations</h1>
                <p className="text-slate-400 mt-2">Complete operating instructions, radio protocols, schema specifications and incident workflows.</p>
              </div>

              <div className="border-t border-white/10 pt-6 space-y-8 text-sm leading-relaxed text-slate-300">
                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <span>1. System Architecture & Core Objectives</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">System</span>
                  </h2>
                  <p>
                    The Build Right Studios Dispatch Dashboard is engineered for low-latency operational sync across squad crews. It coordinates real-time emergency events, voice dispatch requests, and direct messaging channels.
                  </p>
                  <p>
                    Using synchronous WebSocket pipelines, the application updates status states, active responder registries, and text alerts instantly. The visual presentation leverages GPU-accelerated WebGL noise rendering loops behind frosted glass filters to ensure high readability under demanding operations.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <span>2. Operational Role Responsibilities</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30">Registry</span>
                  </h2>
                  <p>
                    All active accounts select a specific operational role during registry. Roles dictate command permissions and response protocols:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                      <strong className="text-purple-300 flex items-center gap-1">Supervisor 🟣</strong>
                      <p className="text-xs text-slate-400">Maintains complete operational oversight. Coordinates high-level emergency alerts and performs regular response logging.</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                      <strong className="text-emerald-300 flex items-center gap-1">Radio Operator 🟢</strong>
                      <p className="text-xs text-slate-400">Responsible for active radio channel routing, call queue tracking, and live communications backup.</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                      <strong className="text-blue-300 flex items-center gap-1">Field Responder 🔵</strong>
                      <p className="text-xs text-slate-400">Active crews deployed on the ground. Updates location updates, status states, and triggers voice assist alerts.</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                      <strong className="text-red-300 flex items-center gap-1">Command Staff 🔴</strong>
                      <p className="text-xs text-slate-400">Directs incident command centers. Authorized to issue high-priority system-wide broadcast alerts.</p>
                    </div>
                  </div>
                </section>

                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <span>3. Paging, Acknowledgement &amp; Escalation</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">SOP</span>
                  </h2>
                  <ul className="list-decimal pl-5 space-y-2 mt-2">
                    <li><strong>Send a page</strong>: hit the red <span className="text-rose-400">Send a page</span> button, pick Everyone or specific people, and add a short message. Every recipient's device rings, including phones with notifications enabled while the app is closed.</li>
                    <li><strong>Acknowledge</strong>: tap Acknowledge on the full-screen alert or straight from the phone notification. The first acknowledgement stops the ringing for everyone and is recorded with a timestamp.</li>
                    <li><strong>Escalation</strong>: if nobody acknowledges within the timeout (60s by default), the page rings again. On the second escalation a targeted page widens to the whole team. Supervisors tune this in the console.</li>
                    <li><strong>Broadcasts</strong>: one-way announcements to everyone. They respect Do Not Disturb; emergencies do not.</li>
                  </ul>
                </section>

                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <span>4. Incidents</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">Workflow</span>
                  </h2>
                  <p>Open an incident for anything that takes more than one message: give it a priority, assign responders and track it Open, Acknowledged, In progress and Resolved. High and critical incidents page their assignees automatically, and every change lands on a shared timeline.</p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <span>5. Voice Channels &amp; Presence</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Sync</span>
                  </h2>
                  <p>Click a voice channel to join, just like Discord. Everyone sees who is in each channel, who is speaking, and who is muted or deafened. Your status (Available, Busy, Do Not Disturb) and online presence update for the whole team instantly, and sessions renew themselves quietly so you stay signed in.</p>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  } else if (internalTab === "about") {
    content = (
      <div
        className="min-h-screen flex items-center justify-center font-light relative overflow-hidden w-full px-4 py-24 sm:py-32"
        style={{ background: "radial-gradient(ellipse at top right, rgba(56,189,248,0.07) 0%, transparent 50%), radial-gradient(ellipse at bottom left, rgba(168,85,247,0.07) 0%, transparent 50%), #020617" }}
      >
        <div className="mx-auto max-w-4xl w-full z-10 my-12">
          <div className="rounded-[32px] p-8 md:p-12 w-full h-full text-white text-center bg-slate-900/80 border border-slate-800 backdrop-blur-sm shadow-2xl">
            <div className="space-y-8">
              <div className="flex flex-col items-center justify-center">
                <span className="text-xs uppercase tracking-[0.25em] text-cyan-400 font-semibold mb-2">Our Mission</span>
                <h1 className="text-4xl font-extrabold">Build Right Studios</h1>
                <p className="text-slate-300 mt-4 max-w-xl leading-relaxed text-sm md:text-base">
                  We engineer premium high-fidelity software platforms, leveraging glassmorphism designs, GPU-accelerated graphics loops, and low-latency synchronization channels for tactical operations.
                </p>
              </div>

              <div className="border-t border-white/10 pt-8 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-2">
                  <div className="text-lg font-bold text-white">Visual Excellence</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Custom WebGL shaders, math physics animation grids, and frosted glass layer properties are tailored to avoid standard browser aesthetics.
                  </p>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-2">
                  <div className="text-lg font-bold text-white">Low-Latency Core</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Powered by lightweight WebSocket broadcast servers that eliminate duplicate connection loops and ensure messages arrive instantly.
                  </p>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-2">
                  <div className="text-lg font-bold text-white">Mission-Ready</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Designed explicitly to withstand critical emergency dispatch room demands, featuring clear operational badges and typing status indicators.
                  </p>
                </div>
              </div>

              <div className="border-t border-white/10 pt-8 text-left space-y-4">
                <h3 className="text-lg font-bold text-white">Our Engineering Teams</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-400">
                  <div className="space-y-1">
                    <strong className="text-slate-200">Creative Direction & Shaders</strong>
                    <p>Designs WebGL particle layers, fluid backgrounds, and interactive framer-motion UI micro-interactions.</p>
                  </div>
                  <div className="space-y-1">
                    <strong className="text-slate-200">Real-Time Core Infra</strong>
                    <p>Maintains high-performance Python FastAPI websocket logic, connection registry maps, and state management.</p>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-6 text-xs text-slate-400">
                Copyright &copy; {new Date().getFullYear()} Build Right Studios. Built with precision and care.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-slate-950">
      <NavBar items={navItems} activeTab={internalTab} onTabChange={setInternalTab} />
      {content}
    </div>
  );
};
