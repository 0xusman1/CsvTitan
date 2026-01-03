import React from 'react';
import { useWorker } from './hooks/useWorker';
import { FileUpload } from './components/FileUpload';
import { Dashboard } from './components/Dashboard';
import { Database, AlertTriangle, Trash2 } from 'lucide-react';

const App: React.FC = () => {
  const { state, results, progress, loadFile, filterAndSort, exportData, clearCache, updateStatus, getRangeIds } = useWorker();

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Header */}
      <header className="bg-slate-900 text-white shadow-lg z-20">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-1.5 rounded-lg">
              <Database className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">CsvTitan</h1>
            <span className="text-xs font-mono bg-slate-800 px-2 py-0.5 rounded text-blue-300 hidden sm:inline-block">v2.0 CRM</span>
          </div>
          
          <div className="flex items-center gap-4">
             <div className="text-sm text-slate-400 hidden md:block">
               {state.totalRecords > 0 && (
                 <span>Loaded: <span className="text-white font-mono">{state.totalRecords.toLocaleString()}</span> records</span>
               )}
             </div>
             
             {state.totalRecords > 0 && (
               <button 
                 onClick={() => {
                   if (confirm("Are you sure you want to clear the cached file and reset?")) {
                     clearCache();
                   }
                 }}
                 className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-900/30 text-red-200 hover:bg-red-900/50 hover:text-white transition-colors text-xs border border-red-900/50"
                 title="Clear cached file from browser"
               >
                 <Trash2 className="w-3.5 h-3.5" />
                 <span>Clear Cache</span>
               </button>
             )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6 overflow-hidden flex flex-col">
        {state.error && (
          <div className="max-w-4xl mx-auto w-full mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            <span>{state.error}</span>
          </div>
        )}

        {state.totalRecords === 0 ? (
          <div className="flex-1 flex items-center justify-center flex-col">
            <FileUpload 
              onFileSelect={(f) => loadFile(f)} 
              isProcessing={state.isProcessing} 
              progress={progress}
            />
            {!state.isProcessing && (
               <p className="mt-8 text-slate-400 text-xs text-center max-w-lg">
                 Note: Files are saved to your browser's local storage (IndexedDB) for faster subsequent loads.<br/>
                 Supports large CSVs (400MB+) with format: "Rank","Domain","Open Page Rank"
               </p>
            )}
          </div>
        ) : (
          <Dashboard 
            state={state}
            results={results}
            onFilterChange={filterAndSort}
            onExport={exportData}
            updateStatus={updateStatus}
            getRangeIds={getRangeIds}
          />
        )}
      </main>
    </div>
  );
};

export default App;