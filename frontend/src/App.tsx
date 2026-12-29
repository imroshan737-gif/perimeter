import { useState, useEffect, useRef } from 'react';
import buildingData from './config/building.json';
import ImageWalkthrough from './components/ImageWalkthrough';
import Building3DExplore from './components/Building3DExplore';

interface HardwareState {
  state: string;
  armed: boolean;
  alarm_active: boolean;
  cooldown_remaining: number;
  hardware: {
    green_led: { is_on: boolean; blink_active: boolean; pin: number; gpio_state: number };
    red_led: { is_on: boolean; blink_active: boolean; pin: number; gpio_state: number };
    buzzer: { is_active: boolean; pattern: string | null; pin: number; gpio_state: number };
    pir_sensor: { motion_detected: boolean; pin: number; gpio_state: number };
  };
}

interface SecurityEvent {
  id: number;
  timestamp: string;
  pin: number;
  event_type: string;
  state: number;
  details: string;
}

interface HealthData {
  status: string;
  system: string;
  version: string;
  database: string;
  timestamp: string;
}

interface ProcessHealth {
  healthy: boolean;
  details: {
    status: string;
    uptime_seconds: number;
    sensor_process: { pid: number | null; alive: boolean; name: string };
    alert_thread: { name: string; alive: boolean };
    monitor_thread: { name: string; alive: boolean };
    events_processed: number;
    events_dropped: number;
    queue_size: number;
    alert_queue_size: number;
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'system3d'>('dashboard');
  const [systemMode, setSystemMode] = useState<'walkthrough' | 'explore3d'>('walkthrough');
  const [health, setHealth] = useState<HealthData | null>(null);
  const [processHealth, setProcessHealth] = useState<ProcessHealth | null>(null);
  const [hwState, setHwState] = useState<HardwareState | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<number>(1);

  // Intruder live coordinates for 2D blueprint marker & 3D sync
  const [intruderPos, setIntruderPos] = useState<{ x: number; y: number; z: number; floor: number; room: string }>({
    x: 0, y: 0, z: 6, floor: 1, room: 'Outside Entrance'
  });

  const handle3DPositionUpdate = (pos: { x: number; y: number; z: number; floor: number; room: string }) => {
    setIntruderPos(pos);
  };

  // WebSocket state
  const [wsStatus, setWsStatus] = useState<string>('Connecting...');
  const [messages, setMessages] = useState<string[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  // Fetch initial data & polling
  const fetchData = async () => {
    try {
      const [healthRes, hwRes, eventsRes, procRes] = await Promise.all([
        fetch('http://localhost:8000/api/v1/health'),
        fetch('http://localhost:8000/api/v1/hardware/state'),
        fetch('http://localhost:8000/api/v1/hardware/events?limit=25'),
        fetch('http://localhost:8000/api/v1/process/health')
      ]);

      if (healthRes.ok) setHealth(await healthRes.json());
      if (hwRes.ok) setHwState(await hwRes.json());
      if (eventsRes.ok) {
        const evData = await eventsRes.json();
        setEvents(evData.events || []);
      }
      if (procRes.ok) setProcessHealth(await procRes.json());

      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to PERIMETER backend');
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  // WebSocket Connection
  useEffect(() => {
    const connectWs = () => {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//localhost:8000/api/v1/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('Connected');
        ws.send(JSON.stringify({ type: 'PING' }));
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          setMessages((prev) => [JSON.stringify(parsed, null, 2), ...prev.slice(0, 19)]);
          if (parsed.type === 'STATE_CHANGE' || parsed.type === 'ALERT' || parsed.type === 'HARDWARE_EVENT') {
            fetchData();
          }
        } catch {
          setMessages((prev) => [event.data, ...prev.slice(0, 19)]);
        }
      };

      ws.onerror = () => setWsStatus('Error');
      ws.onclose = () => {
        setWsStatus('Disconnected');
        reconnectTimeoutRef.current = setTimeout(connectWs, 3000);
      };
    };

    connectWs();

    return () => {
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, []);

  const handleAction = async (endpoint: string, method: string = 'POST', body?: any) => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const res = await fetch(`http://localhost:8000/api/v1${endpoint}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Action failed');
      }
      await fetchData();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const isAlarm = hwState?.state === 'alarm' || Boolean(hwState?.alarm_active);

  return (
    <div className="min-h-screen bg-perimeter-black text-perimeter-white font-sans flex flex-col">
      {/* Top Navigation / Header */}
      <header className="border-b border-perimeter-gray-800 bg-perimeter-gray-900 px-6 py-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-perimeter-lime rounded-full animate-pulse" />
            <span className="font-mono font-bold tracking-widest text-lg uppercase text-white">PERIMETER</span>
          </div>
          <nav className="flex items-center gap-2 ml-4">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
                activeTab === 'dashboard'
                  ? 'bg-perimeter-lime text-perimeter-black font-bold'
                  : 'bg-perimeter-black border border-perimeter-gray-800 text-perimeter-gray-400 hover:text-white'
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab('system3d')}
              className={`px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition flex items-center gap-2 ${
                activeTab === 'system3d'
                  ? 'bg-perimeter-lime text-perimeter-black font-bold'
                  : 'bg-perimeter-black border border-perimeter-gray-800 text-perimeter-gray-400 hover:text-white'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-perimeter-lime animate-ping" />
              System (3D Simulation)
            </button>
          </nav>
        </div>

        {/* Global Status & Quick Metrics */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <div className="flex items-center gap-2 px-3 py-1 bg-perimeter-black border border-perimeter-gray-800">
            <span className={`w-2 h-2 rounded-full ${wsStatus === 'Connected' ? 'bg-perimeter-lime animate-pulse' : 'bg-red-500'}`} />
            <span>WS: {wsStatus}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1 bg-perimeter-black border border-perimeter-gray-800">
            <span className={`w-2 h-2 rounded-full ${health?.status === 'online' ? 'bg-perimeter-lime' : 'bg-red-500'}`} />
            <span>DB: {health?.database || 'offline'}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1 bg-perimeter-black border border-perimeter-gray-800">
            <span className={`w-2 h-2 rounded-full ${processHealth?.details.sensor_process.alive ? 'bg-perimeter-lime' : 'bg-red-500'}`} />
            <span>PID: {processHealth?.details.sensor_process.pid || 'n/a'}</span>
          </div>
        </div>
      </header>

      {error && (
        <div className="bg-red-950/80 border-b border-red-900 text-red-300 px-6 py-2 font-mono text-xs flex justify-between items-center">
          <span>⚠️ Backend Connection Error: {error}. Ensure backend is running at http://localhost:8000</span>
          <button onClick={fetchData} className="underline hover:text-white">Retry Connection</button>
        </div>
      )}

      {/* Conditional View: Dashboard vs 3D Immersive Simulation */}
      {activeTab === 'system3d' ? (
        <div className="flex-1 flex flex-col">
          {/* System Mode Toggle */}
          <div className="border-b border-perimeter-gray-800 bg-perimeter-gray-900 px-6 py-3">
            <div className="flex items-center gap-4 font-mono text-xs">
              <span className="text-perimeter-gray-400 uppercase tracking-wider">View Mode:</span>
              <button
                onClick={() => setSystemMode('walkthrough')}
                className={`px-4 py-1.5 rounded transition ${
                  systemMode === 'walkthrough'
                    ? 'bg-perimeter-lime text-perimeter-black font-bold'
                    : 'bg-perimeter-black border border-perimeter-gray-800 text-perimeter-gray-400 hover:text-white'
                }`}
              >
                Image Walkthrough
              </button>
              <button
                onClick={() => setSystemMode('explore3d')}
                className={`px-4 py-1.5 rounded transition ${
                  systemMode === 'explore3d'
                    ? 'bg-perimeter-lime text-perimeter-black font-bold'
                    : 'bg-perimeter-black border border-perimeter-gray-800 text-perimeter-gray-400 hover:text-white'
                }`}
              >
                3D Explore
              </button>
            </div>
          </div>
          {/* System Content */}
          <div className="flex-1">
            {systemMode === 'walkthrough' ? <ImageWalkthrough /> : <Building3DExplore onPositionUpdate={handle3DPositionUpdate} />}
          </div>
        </div>
      ) : (
        <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-[1800px] w-full mx-auto">
          {/* LEFT COLUMN: Controls & Security Overview (3 cols) */}
          <div className="lg:col-span-3 space-y-6">
            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5">
              <div className="flex justify-between items-center pb-3 mb-4 border-b border-perimeter-gray-800">
                <span className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider">System State</span>
                <span className={`px-2.5 py-0.5 text-xs font-mono font-bold uppercase ${
                  isAlarm ? 'bg-red-950 text-red-400 border border-red-800 animate-pulse' :
                  hwState?.state === 'armed' ? 'bg-perimeter-lime/20 text-perimeter-lime border border-perimeter-lime/40' :
                  hwState?.state === 'exit_delay' ? 'bg-yellow-950 text-yellow-400 border border-yellow-800' :
                  'bg-perimeter-gray-800 text-perimeter-gray-400'
                }`}>
                  {hwState?.state || 'disarmed'}
                </span>
              </div>

              <div className="space-y-3 font-mono text-xs mb-6">
                <div className="flex justify-between py-1 border-b border-perimeter-gray-800/50">
                  <span className="text-perimeter-gray-400">Armed Status</span>
                  <span className={hwState?.armed ? 'text-perimeter-lime font-bold' : 'text-perimeter-gray-400'}>
                    {hwState?.armed ? 'ACTIVE (ARMED)' : 'INACTIVE'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-perimeter-gray-800/50">
                  <span className="text-perimeter-gray-400">Alarm Triggered</span>
                  <span className={isAlarm ? 'text-red-500 font-bold animate-ping' : 'text-perimeter-gray-400'}>
                    {isAlarm ? '🚨 BREACH DETECTED' : 'NORMAL'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-perimeter-gray-400">Cooldown Timer</span>
                  <span className="text-yellow-400 font-bold">
                    {hwState?.cooldown_remaining ? `${hwState.cooldown_remaining.toFixed(1)}s` : 'Ready'}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 font-mono">
                <button
                  disabled={actionLoading || hwState?.armed}
                  onClick={() => handleAction('/hardware/arm', 'POST', { immediate: true })}
                  className="w-full py-3 bg-perimeter-lime text-perimeter-black font-bold text-xs uppercase tracking-wider hover:bg-opacity-90 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  🔒 ARM SYSTEM (IMMEDIATE)
                </button>
                <button
                  disabled={actionLoading || !hwState?.armed}
                  onClick={() => handleAction('/hardware/disarm', 'POST')}
                  className="w-full py-3 bg-perimeter-gray-800 border border-perimeter-gray-700 text-white font-bold text-xs uppercase tracking-wider hover:bg-perimeter-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  🔓 DISARM SYSTEM
                </button>
                <button
                  disabled={actionLoading || !isAlarm}
                  onClick={() => handleAction('/hardware/acknowledge', 'POST')}
                  className="w-full py-3 bg-yellow-600/20 border border-yellow-600 text-yellow-400 font-bold text-xs uppercase tracking-wider hover:bg-yellow-600/40 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  ⚠️ ACKNOWLEDGE ALARM (SILENCE)
                </button>
              </div>
            </section>

            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5">
              <h2 className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider pb-3 mb-4 border-b border-perimeter-gray-800">
                Simulation & Testing
              </h2>
              <div className="space-y-2.5 font-mono text-xs">
                <button
                  disabled={actionLoading}
                  onClick={() => handleAction('/hardware/motion', 'POST', { duration: 3.0 })}
                  className="w-full py-2.5 bg-perimeter-gray-800 border border-perimeter-gray-700 text-perimeter-lime font-bold hover:bg-perimeter-gray-700 flex justify-between px-3 items-center transition"
                >
                  <span>🚶‍♂️ TRIGGER MOTION (Pin 4)</span>
                  <span className="text-[10px] text-perimeter-gray-400">PIR ON</span>
                </button>
                <button
                  disabled={actionLoading}
                  onClick={() => handleAction('/hardware/motion/stop', 'POST')}
                  className="w-full py-2.5 bg-perimeter-gray-800 border border-perimeter-gray-700 text-perimeter-gray-300 font-bold hover:bg-perimeter-gray-700 flex justify-between px-3 items-center transition"
                >
                  <span>🛑 STOP MOTION</span>
                  <span className="text-[10px] text-perimeter-gray-400">PIR OFF</span>
                </button>
                <button
                  disabled={actionLoading || !hwState?.armed}
                  onClick={() => handleAction('/hardware/test/intrusion', 'POST')}
                  className="w-full py-2.5 bg-red-950/40 border border-red-900 text-red-400 font-bold hover:bg-red-900/40 flex justify-between px-3 items-center disabled:opacity-30 transition"
                >
                  <span>⚡ TEST INTRUSION</span>
                  <span className="text-[10px] text-red-500">Armed Only</span>
                </button>
              </div>
            </section>

            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5">
              <h2 className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider pb-3 mb-4 border-b border-perimeter-gray-800">
                Hardware GPIO Status
              </h2>
              <div className="space-y-3 font-mono text-xs">
                <div className="flex justify-between items-center p-2.5 bg-perimeter-black border border-perimeter-gray-800">
                  <span className="text-perimeter-gray-400">PIR Sensor (Pin 4)</span>
                  <span className={hwState?.hardware.pir_sensor.motion_detected ? 'text-perimeter-lime font-bold animate-pulse' : 'text-perimeter-gray-500'}>
                    {hwState?.hardware.pir_sensor.motion_detected ? 'ACTIVE (1)' : 'IDLE (0)'}
                  </span>
                </div>
                <div className="flex justify-between items-center p-2.5 bg-perimeter-black border border-perimeter-gray-800">
                  <span className="text-perimeter-gray-400">Green LED (Pin 17)</span>
                  <span className={hwState?.hardware.green_led.is_on ? 'text-emerald-400 font-bold' : 'text-perimeter-gray-500'}>
                    {hwState?.hardware.green_led.is_on ? 'ON (1)' : 'OFF (0)'}
                  </span>
                </div>
                <div className="flex justify-between items-center p-2.5 bg-perimeter-black border border-perimeter-gray-800">
                  <span className="text-perimeter-gray-400">Red LED (Pin 27)</span>
                  <span className={hwState?.hardware.red_led.is_on || hwState?.hardware.red_led.blink_active ? 'text-red-400 font-bold animate-pulse' : 'text-perimeter-gray-500'}>
                    {hwState?.hardware.red_led.blink_active ? 'BLINKING' : hwState?.hardware.red_led.is_on ? 'ON (1)' : 'OFF (0)'}
                  </span>
                </div>
                <div className="flex justify-between items-center p-2.5 bg-perimeter-black border border-perimeter-gray-800">
                  <span className="text-perimeter-gray-400">Buzzer (Pin 22)</span>
                  <span className={hwState?.hardware.buzzer.is_active ? 'text-yellow-400 font-bold animate-ping' : 'text-perimeter-gray-500'}>
                    {hwState?.hardware.buzzer.is_active ? `ACTIVE (${hwState?.hardware.buzzer.pattern})` : 'OFF (0)'}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* CENTER COLUMN: 2D Architectural Blueprint Only (6 cols) */}
          <div className="lg:col-span-6 space-y-6 flex flex-col">
            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5 flex-1 min-h-[500px] flex flex-col relative shadow-2xl">
              <div className="flex justify-between items-center pb-3 mb-3 border-b border-perimeter-gray-800">
                <div>
                  <h2 className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider">2D Architectural Blueprint & Live Intruder Tracker</h2>
                  <p className="text-[10px] text-perimeter-gray-500 font-mono">Real-time telemetry mapping from 3D simulation</p>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <button
                    onClick={() => setSelectedFloor(1)}
                    className={`px-3 py-1 border ${selectedFloor === 1 ? 'bg-perimeter-lime text-perimeter-black border-perimeter-lime font-bold' : 'bg-perimeter-black border-perimeter-gray-800 text-perimeter-gray-400'}`}
                  >
                    Floor 1
                  </button>
                  <button
                    onClick={() => setSelectedFloor(2)}
                    className={`px-3 py-1 border ${selectedFloor === 2 ? 'bg-perimeter-lime text-perimeter-black border-perimeter-lime font-bold' : 'bg-perimeter-black border-perimeter-gray-800 text-perimeter-gray-400'}`}
                  >
                    Floor 2
                  </button>
                  <button
                    onClick={() => setSelectedFloor(3)}
                    className={`px-3 py-1 border ${selectedFloor === 3 ? 'bg-perimeter-lime text-perimeter-black border-perimeter-lime font-bold' : 'bg-perimeter-black border-perimeter-gray-800 text-perimeter-gray-400'}`}
                  >
                    Floor 3 (Roof)
                  </button>
                </div>
              </div>

              {/* Blueprint Canvas / Map */}
              <div className="flex-1 bg-perimeter-black border border-perimeter-gray-800 relative rounded overflow-hidden flex flex-col items-center justify-center p-6">
                <div className="absolute top-4 left-4 font-mono text-xs text-perimeter-gray-400 bg-perimeter-gray-900/90 p-3 border border-perimeter-gray-800 z-10 space-y-1">
                  <div className="text-perimeter-lime font-bold uppercase">Intruder Telemetry Link</div>
                  <div>Floor: {intruderPos.floor} ({intruderPos.floor === 1 ? 'Ground Floor' : intruderPos.floor === 2 ? 'Floor 2' : 'Roof'})</div>
                  <div>Room: <span className="text-white font-bold">{intruderPos.room}</span></div>
                  <div>Coordinates: X: {intruderPos.x.toFixed(1)}, Z: {intruderPos.z.toFixed(1)}</div>
                </div>

                {/* 2D Architectural SVG Floor Plan */}
                <div className="w-full max-w-[500px] aspect-[4/3] bg-perimeter-gray-900/50 border border-perimeter-gray-800 relative rounded flex items-center justify-center overflow-hidden">
                  <svg className="w-full h-full" viewBox="-15 -15 30 30">
                    <defs>
                      <pattern id="grid" width="2" height="2" patternUnits="userSpaceOnUse">
                        <path d="M 2 0 L 0 0 0 2" fill="none" stroke="#222" strokeWidth="0.1" />
                      </pattern>
                    </defs>
                    <rect x="-15" y="-15" width="30" height="30" fill="url(#grid)" />

                    {/* Render Rooms for Selected Floor */}
                    {buildingData.floors
                      .find((f: any) => f.level + 1 === selectedFloor)
                      ?.rooms.map((r: any) => {
                        const isCurrentRoom = intruderPos.floor === selectedFloor && intruderPos.room === r.name;
                        return (
                          <g key={r.id}>
                            <rect
                              x={r.position.x - r.dimensions.w / 2}
                              y={r.position.z - r.dimensions.d / 2}
                              width={r.dimensions.w}
                              height={r.dimensions.d}
                              fill={r.restricted ? '#2A1212' : '#1A1A1C'}
                              stroke={isCurrentRoom ? '#C6F432' : r.restricted ? '#FF4D4D' : '#4A4A4A'}
                              strokeWidth={isCurrentRoom ? '0.5' : '0.2'}
                            />
                            <text
                              x={r.position.x}
                              y={r.position.z}
                              fill={isCurrentRoom ? '#C6F432' : '#888'}
                              fontSize="1.2"
                              fontFamily="monospace"
                              textAnchor="middle"
                              dominantBaseline="middle"
                            >
                              {r.name}
                            </text>
                          </g>
                        );
                      })}

                    {/* Intruder Marker if on this floor */}
                    {intruderPos.floor === selectedFloor && (
                      <g transform={`translate(${intruderPos.x}, ${intruderPos.z})`}>
                        <circle r="1" fill="#FF4D4D" className="animate-ping" opacity="0.7" />
                        <circle r="0.6" fill="#FF4D4D" stroke="#FFF" strokeWidth="0.2" />
                        <text x="0" y="1.8" fill="#FF4D4D" fontSize="1" fontFamily="monospace" textAnchor="middle">INTRUDER</text>
                      </g>
                    )}
                  </svg>
                </div>
                <div className="mt-4 text-center font-mono text-xs text-perimeter-gray-500">
                  Switch to <span className="text-perimeter-lime font-bold">System (3D Simulation)</span> in the top navigation to control the intruder in first-person 3D.
                </div>
              </div>
            </section>

            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5">
              <h2 className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider pb-3 mb-4 border-b border-perimeter-gray-800">
                OS Concurrency & Process Health
              </h2>
              {processHealth && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono text-xs">
                  <div className="bg-perimeter-black p-3 border border-perimeter-gray-800">
                    <div className="text-perimeter-gray-500 text-[10px]">Sensor Worker PID</div>
                    <div className="text-perimeter-lime font-bold text-sm mt-1">{processHealth.details.sensor_process.pid || 'Stopped'}</div>
                  </div>
                  <div className="bg-perimeter-black p-3 border border-perimeter-gray-800">
                    <div className="text-perimeter-gray-500 text-[10px]">System Uptime</div>
                    <div className="text-white font-bold text-sm mt-1">{processHealth.details.uptime_seconds.toFixed(0)}s</div>
                  </div>
                  <div className="bg-perimeter-black p-3 border border-perimeter-gray-800">
                    <div className="text-perimeter-gray-500 text-[10px]">Events Processed</div>
                    <div className="text-white font-bold text-sm mt-1">{processHealth.details.events_processed}</div>
                  </div>
                  <div className="bg-perimeter-black p-3 border border-perimeter-gray-800">
                    <div className="text-perimeter-gray-500 text-[10px]">IPC Queue Depth</div>
                    <div className="text-white font-bold text-sm mt-1">{processHealth.details.queue_size}</div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN: Event Timeline & Live WebSocket Feed (3 cols) */}
          <div className="lg:col-span-3 space-y-6 flex flex-col">
            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5 flex-1 flex flex-col h-[400px]">
              <div className="flex justify-between items-center pb-3 mb-4 border-b border-perimeter-gray-800">
                <h2 className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider">SQLite Event History</h2>
                <button onClick={fetchData} className="text-xs font-mono text-perimeter-lime hover:underline">Refresh</button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 font-mono text-xs pr-1">
                {events.length === 0 ? (
                  <div className="text-perimeter-gray-500 text-center py-12">No security events logged.</div>
                ) : (
                  <>
                    {events.slice(0, 6).map((ev) => (
                      <div key={ev.id} className="p-3 bg-perimeter-black border border-perimeter-gray-800 space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="text-red-400 font-bold uppercase">{ev.event_type}</span>
                          <span className="text-perimeter-gray-500 text-[10px]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                        </div>
                        <div className="text-perimeter-gray-300">{ev.details}</div>
                        <div className="text-[10px] text-perimeter-gray-500 flex gap-3 pt-1 border-t border-perimeter-gray-800/50">
                          <span>Pin: {ev.pin}</span>
                          <span>State: {ev.state}</span>
                          <span>ID: #{ev.id}</span>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </section>

            <section className="bg-perimeter-gray-900 border border-perimeter-gray-800 p-5 flex flex-col h-[280px]">
              <h2 className="font-mono text-xs text-perimeter-gray-400 uppercase tracking-wider pb-3 mb-4 border-b border-perimeter-gray-800">
                Live WebSocket Stream
              </h2>
              <div className="flex-1 bg-perimeter-black border border-perimeter-gray-800 p-3 overflow-y-auto font-mono text-[11px] space-y-2 text-perimeter-lime">
                {messages.length === 0 ? (
                  <span className="text-perimeter-gray-500">Waiting for telemetry frames...</span>
                ) : (
                  messages.map((msg, idx) => (
                    <pre key={idx} className="whitespace-pre-wrap border-b border-perimeter-gray-800/40 pb-1">
                      {msg}
                    </pre>
                  ))
                )}
              </div>
            </section>
          </div>
        </main>
      )}
    </div>
  );
}

