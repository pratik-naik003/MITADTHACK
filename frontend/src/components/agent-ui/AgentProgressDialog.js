'use client';

import { CheckCircle2, Loader2, X, XCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';

function deriveChecklist(events) {
  const tasks = [];
  
  for (const event of events) {
    const p = event.payload || {};
    if (event.type === 'RUN_STARTED') {
      tasks.push({ id: `run_start_${event.timestamp}`, label: 'Initializing irrigation agent', status: 'done', type: 'system' });
    }
    else if (event.type === 'TOOL_CALL_START') {
      const toolName = p.tool === 'inject_demo_sensor_tick' ? 'Simulating Sensor Environment' 
                     : p.tool === 'get_sensor_data' ? 'Fetching Sensor Data'
                     : p.tool === 'get_weather_data' ? 'Analyzing Weather Profile'
                     : p.tool === 'calculate_water_needed' ? 'Calculating Water Deficit'
                     : p.tool === 'get_last_irrigation_time' ? 'Checking Irrigation Schedule'
                     : p.tool;
      const zoneStr = p.zone_id ? ` for ${p.zone_id.replace('_', ' ')}` : '';
      const id = p.id || `tool_${event.timestamp}`;
      tasks.push({ id, label: `${toolName}${zoneStr}`, status: 'running', type: 'tool', rawTool: p.tool });
    }
    else if (event.type === 'TOOL_RESULT') {
      const id = p.id;
      const existing = tasks.find(t => t.id === id);
      if (existing) {
        existing.status = 'done';
      }
    }
    else if (event.type === 'RUN_FINISHED') {
      tasks.push({ id: `run_done_${event.timestamp}`, label: 'Agent execution completed', status: 'done', type: 'system' });
    }
    else if (event.type === 'RUN_ERROR') {
      tasks.push({ id: `run_error_${event.timestamp}`, label: `Agent execution failed`, status: 'error', type: 'system' });
    }
  }
  
  return tasks;
}

export default function AgentProgressDialog({ isOpen, onClose, events, isRunning }) {
  const scrollRef = useRef(null);
  
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events]);

  if (!isOpen) return null;

  const tasks = deriveChecklist(events);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/40 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-xl border border-emerald-100 flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50 px-6 py-4">
          <h2 className="text-lg font-semibold text-emerald-900">Task Progress Tracker</h2>
          <button onClick={onClose} className="rounded-full p-2 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-900 transition flex-shrink-0">
            <X size={20} />
          </button>
        </div>
        
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 scroll-smooth">
          <div className="space-y-3">
            {tasks.length === 0 ? (
              <p className="text-center text-sm text-emerald-600 italic py-4">Preparing to execute logic...</p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className={`flex items-start gap-4 rounded-2xl border ${task.status === 'running' ? 'border-amber-200 bg-amber-50' : task.status === 'error' ? 'border-red-200 bg-red-50' : 'border-emerald-100 bg-white'} p-4 shadow-sm transition-colors duration-300`}>
                  <div className="mt-0.5 flex-shrink-0">
                    {task.status === 'running' ? <Loader2 size={18} className="animate-spin text-amber-500" />
                     : task.status === 'error' ? <XCircle size={18} className="text-red-500" />
                     : <CheckCircle2 size={18} className="text-emerald-500" />}
                  </div>
                  <div>
                     <p className={`text-[15px] font-semibold ${task.status === 'running' ? 'text-amber-900' : task.status === 'error' ? 'text-red-900' : 'text-emerald-900'}`}>
                       {task.label}
                     </p>
                     {task.status === 'running' && (
                       <p className="text-xs text-amber-700 mt-1">Executing subprocess and retrieving target values...</p>
                     )}
                     {task.status === 'done' && task.type === 'tool' && (
                       <p className="text-xs text-emerald-600 mt-1 opacity-80">Payload validated.</p>
                     )}
                  </div>
                </div>
              ))
            )}
            
            {isRunning && tasks.length > 0 && tasks[tasks.length - 1].status !== 'running' && (
              <div className="flex items-center gap-3 px-4 py-3 mt-4 opacity-70">
                 <Loader2 size={16} className="text-emerald-500 animate-spin" />
                 <span className="text-xs font-semibold text-emerald-700 uppercase tracking-widest">Compiling parameters...</span>
              </div>
            )}
          </div>
        </div>
        
        <div className="border-t border-emerald-100 bg-gray-50/50 p-4 px-6 flex justify-end">
           <button onClick={onClose} className="rounded-xl px-5 py-2.5 text-sm font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition shadow-sm">
             {isRunning ? 'Run in Background' : 'Done'}
           </button>
        </div>
      </div>
    </div>
  );
}
