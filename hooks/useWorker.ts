import { useEffect, useRef, useState, useCallback } from 'react';
import { WorkerAction, WorkerResponse, WorkerState, DomainRecord, FilterOptions, DomainStatus, BulkUpdatePayload } from '../types';
import { WORKER_CODE } from '../services/workerCode';

const initialState: WorkerState = {
  isProcessing: false,
  totalRecords: 0,
  filteredRecords: 0,
  extensions: {},
  statusCounts: { new: 0, copied: 0, used: 0, emailed: 0, followed_up: 0, acquired: 0 },
  error: null,
};

// IndexedDB Constants
const DB_NAME = 'CsvTitanDB';
const DB_VERSION = 2; 
const FILE_STORE = 'files';
const STATUS_STORE = 'statuses';
const FILE_KEY = 'mainCsv';

export const useWorker = () => {
  const workerRef = useRef<Worker | null>(null);
  const [state, setState] = useState<WorkerState>(initialState);
  const [results, setResults] = useState<DomainRecord[]>([]);
  const [progress, setProgress] = useState(0);
  
  // Initialize DB
  const getDB = async () => {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(FILE_STORE)) {
          db.createObjectStore(FILE_STORE);
        }
        if (!db.objectStoreNames.contains(STATUS_STORE)) {
          db.createObjectStore(STATUS_STORE);
        }
      };

      request.onsuccess = (event) => resolve((event.target as IDBOpenDBRequest).result);
      request.onerror = (event) => reject(event);
    });
  };

  // Check for cached file and load
  useEffect(() => {
    const checkCache = async () => {
      try {
        const db = await getDB();
        
        // Load File
        const tx = db.transaction([FILE_STORE, STATUS_STORE], 'readonly');
        const fileReq = tx.objectStore(FILE_STORE).get(FILE_KEY);
        
        fileReq.onsuccess = () => {
          if (fileReq.result instanceof File || fileReq.result instanceof Blob) {
             console.log("Found cached file");
             const statusReq = tx.objectStore(STATUS_STORE).getAllKeys();
             const statusValReq = tx.objectStore(STATUS_STORE).getAll();
             
             statusValReq.onsuccess = () => {
                const keys = statusReq.result as number[];
                const vals = statusValReq.result as DomainStatus[];
                const statusMap: Record<number, DomainStatus> = {};
                
                if (keys && vals) {
                  keys.forEach((k, i) => { statusMap[k] = vals[i]; });
                }
                
                loadFile(fileReq.result as File, statusMap);
             };
          }
        };
      } catch (e) {
        console.error("DB Error", e);
      }
    };
    
    checkCache();
  }, []);

  useEffect(() => {
    const blob = new Blob([WORKER_CODE], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const { type, payload } = e.data;

      switch (type) {
        case 'PROGRESS':
          setProgress(payload);
          break;
        case 'LOAD_COMPLETE':
          setState(prev => ({
            ...prev,
            isProcessing: false,
            totalRecords: payload.total,
            extensions: payload.extensions,
            filteredRecords: payload.total,
            statusCounts: payload.statusCounts
          }));
          setProgress(0);
          break;
        case 'UPDATE_RESULTS':
          setResults(payload.data);
          setState(prev => ({
            ...prev,
            isProcessing: false,
            filteredRecords: payload.totalFiltered
          }));
          break;
        case 'STATUS_UPDATED':
           setState(prev => ({ ...prev, statusCounts: payload.statusCounts }));
           break;
        case 'RANGE_IDS_READY':
           window.dispatchEvent(new CustomEvent('RANGE_IDS_READY', { detail: payload }));
           break;
        case 'EXPORT_READY':
           downloadFile(payload.content, `exported_domains.${payload.format}`);
           setState(prev => ({ ...prev, isProcessing: false }));
           break;
        case 'ERROR':
          setState(prev => ({ ...prev, isProcessing: false, error: payload }));
          break;
      }
    };

    return () => {
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    };
  }, []);

  const downloadFile = (content: string, filename: string) => {
      const type = filename.endsWith('.csv') ? 'text/csv;charset=utf-8;' : 'text/plain;charset=utf-8;';
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
  };

  const saveFileToDB = async (file: File) => {
     const db = await getDB();
     const tx = db.transaction(FILE_STORE, 'readwrite');
     tx.objectStore(FILE_STORE).put(file, FILE_KEY);
  };

  const saveStatusesToDB = async (ids: number[], status: DomainStatus) => {
    const db = await getDB();
    const tx = db.transaction(STATUS_STORE, 'readwrite');
    const store = tx.objectStore(STATUS_STORE);
    
    ids.forEach(id => {
      if (status === 'new') {
        store.delete(id);
      } else {
        store.put(status, id);
      }
    });
  };

  const clearCache = useCallback(async () => {
    const db = await getDB();
    const tx = db.transaction([FILE_STORE, STATUS_STORE], 'readwrite');
    tx.objectStore(FILE_STORE).delete(FILE_KEY);
    tx.objectStore(STATUS_STORE).clear();
    
    setState(initialState);
    setResults([]);
    window.location.reload();
  }, []);

  const loadFile = useCallback((file: File, savedStatuses: Record<number, DomainStatus> = {}) => {
    setState(prev => ({ ...prev, isProcessing: true, error: null }));
    saveFileToDB(file);
    workerRef.current?.postMessage({ type: 'LOAD_FILE', payload: { file, savedStatuses } });
  }, []);

  const filterAndSort = useCallback((options: FilterOptions) => {
    setState(prev => ({ ...prev, isProcessing: true }));
    workerRef.current?.postMessage({ type: 'FILTER_AND_SORT', payload: options });
  }, []);

  const updateStatus = useCallback((ids: number[], status: DomainStatus) => {
    saveStatusesToDB(ids, status);
    workerRef.current?.postMessage({ type: 'UPDATE_STATUS', payload: { ids, status } });
  }, []);

  const getRangeIds = useCallback((from: number, to: number) => {
    workerRef.current?.postMessage({ type: 'GET_RANGE_IDS', payload: { from, to } });
  }, []);

  const exportData = useCallback((format: 'csv' | 'txt', onlySelected: boolean, selectedIds?: number[]) => {
    setState(prev => ({ ...prev, isProcessing: true }));
    workerRef.current?.postMessage({ 
      type: 'EXPORT_FILTERED', 
      payload: { format, onlySelected, selectedIds } 
    });
  }, []);

  return {
    state,
    results,
    progress,
    loadFile,
    filterAndSort,
    exportData,
    clearCache,
    updateStatus,
    getRangeIds
  };
};