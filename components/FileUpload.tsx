import React, { useRef } from 'react';
import { Upload, FileText, AlertCircle } from 'lucide-react';

interface FileUploadProps {
  onFileSelect: (file: File) => void;
  isProcessing: boolean;
  progress: number;
}

export const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect, isProcessing, progress }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0]);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto mb-8">
      <div 
        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center transition-colors
          ${isProcessing ? 'bg-slate-50 border-blue-300' : 'bg-white border-slate-300 hover:border-blue-400 hover:bg-slate-50'}`}
      >
        {isProcessing ? (
          <div className="w-full text-center">
            <div className="mb-4 text-blue-600 font-semibold animate-pulse">Processing Large Dataset...</div>
            <div className="w-full bg-slate-200 rounded-full h-2.5 dark:bg-slate-200 overflow-hidden">
              <div 
                className="bg-blue-600 h-2.5 rounded-full transition-all duration-300 ease-out" 
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Parsing 200MB+ can take a moment. Please wait.</p>
          </div>
        ) : (
          <>
            <div className="bg-blue-100 p-4 rounded-full mb-4">
              <Upload className="w-8 h-8 text-blue-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-2">Load CSV Database</h3>
            <p className="text-slate-500 mb-6 text-center text-sm max-w-md">
              Select your domain ranking CSV file (approx 200MB). <br/>
              Format expected: <span className="font-mono bg-slate-100 px-1 py-0.5 rounded">Rank, Domain, Open Page Rank</span>
            </p>
            <input 
              type="file" 
              accept=".csv,.txt" 
              ref={inputRef}
              onChange={handleChange}
              className="hidden" 
            />
            <button 
              onClick={() => inputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-6 rounded-lg transition-colors shadow-sm active:transform active:scale-95"
            >
              Select File
            </button>
            <div className="mt-4 flex items-center text-amber-600 text-xs">
              <AlertCircle className="w-3 h-3 mr-1" />
              <span>Processed locally. No data leaves your device.</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
