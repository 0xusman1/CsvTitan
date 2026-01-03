import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DomainRecord, WorkerState, SortField, SortDirection, DomainStatus } from '../types';
import { Search, Download, ChevronLeft, ChevronRight, Filter, ChevronUp, ChevronDown, CheckSquare, Copy, ClipboardList, Briefcase, Mail, UserCheck, X, DollarSign, Globe, Loader2, FileText, FileSpreadsheet } from 'lucide-react';

interface DashboardProps {
  state: WorkerState;
  results: DomainRecord[];
  onFilterChange: (filters: any) => void;
  onExport: (format: 'csv' | 'txt', onlySelected: boolean, ids?: number[]) => void;
  updateStatus: (ids: number[], status: DomainStatus) => void;
  getRangeIds: (from: number, to: number) => void;
}

const getExtensionCategory = (ext: string) => {
  const paymentTlds = ['bank', 'pay', 'money', 'finance', 'cash', 'capital', 'exchange', 'market', 'trading', 'wallet', 'credit', 'loan', 'fund', 'invest', 'tax', 'gold', 'forex', 'insure', 'bet', 'casino'];
  const commonGlobal = ['com', 'net', 'org', 'info', 'biz', 'co', 'io', 'ai', 'xyz', 'online', 'site', 'top', 'club', 'app', 'dev', 'shop', 'store', 'tech', 'cloud', 'pro', 'vip', 'link', 'news', 'blog'];
  if (paymentTlds.includes(ext)) return 'Payment & Finance';
  if (commonGlobal.includes(ext)) return 'Global / Common';
  if (ext.length === 2) return 'Country Codes';
  return 'Other Extensions';
};

const StatusBadge = ({ status }: { status: DomainStatus }) => {
  const styles = {
    new: 'bg-slate-100 text-slate-500',
    copied: 'bg-blue-100 text-blue-700 border-blue-200',
    used: 'bg-amber-100 text-amber-700 border-amber-200',
    emailed: 'bg-purple-100 text-purple-700 border-purple-200',
    followed_up: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    acquired: 'bg-emerald-100 text-emerald-700 border-emerald-200'
  };

  const labels = {
    new: 'New',
    copied: 'Copied',
    used: 'Used',
    emailed: 'Emailed',
    followed_up: 'Follow Up',
    acquired: 'Bounty Gained'
  };

  return (
    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
};

export const Dashboard: React.FC<DashboardProps> = ({ state, results, onFilterChange, onExport, updateStatus, getRangeIds }) => {
  const [search, setSearch] = useState('');
  const [extension, setExtension] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<DomainStatus | 'all'>('all');
  const [domainTypeFilter, setDomainTypeFilter] = useState<'all' | 'root' | 'subdomain'>('root');
  
  const [page, setPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [sortField, setSortField] = useState<SortField>(SortField.RANK);
  const [sortDir, setSortDir] = useState<SortDirection>(SortDirection.ASC);
  
  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [rangeFrom, setRangeFrom] = useState<string>('');
  const [rangeTo, setRangeTo] = useState<string>('');
  const [isSelectMode, setIsSelectMode] = useState(false);

  // Extension Dropdown State
  const [isExtOpen, setIsExtOpen] = useState(false);
  const [extSearch, setExtSearch] = useState('');
  const extDropdownRef = useRef<HTMLDivElement>(null);

  // Download Menu State
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Derived list of extensions for search
  const extensionGroups = useMemo(() => {
    const searchLower = extSearch.toLowerCase().trim();
    const all = (Object.entries(state.extensions) as [string, number][])
      .sort((a, b) => b[1] - a[1])
      .filter(([ext]) => !searchLower || ext.includes(searchLower));
      
    const groups: Record<string, [string, number][]> = {
      'Global / Common': [], 'Payment & Finance': [], 'Country Codes': [], 'Other Extensions': []
    };
    all.forEach(entry => {
      const cat = getExtensionCategory(entry[0]);
      groups[cat].push(entry);
    });
    return groups;
  }, [state.extensions, extSearch]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (extDropdownRef.current && !extDropdownRef.current.contains(event.target as Node)) {
        setIsExtOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (toastMsg) {
      const timer = setTimeout(() => setToastMsg(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMsg]);

  useEffect(() => {
    const timer = setTimeout(() => {
      onFilterChange({
        searchQuery: search,
        extensionFilter: extension || null,
        statusFilter,
        domainTypeFilter,
        page,
        itemsPerPage,
        sortField,
        sortDirection: sortDir
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, extension, statusFilter, domainTypeFilter, page, itemsPerPage, sortField, sortDir, onFilterChange]);

  // Handle Range ID response from worker
  useEffect(() => {
    const handleRangeReady = (e: any) => {
      const ids: number[] = e.detail;
      setSelectedIds(new Set(ids));
    };
    window.addEventListener('RANGE_IDS_READY', handleRangeReady);
    return () => window.removeEventListener('RANGE_IDS_READY', handleRangeReady);
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir(sortDir === SortDirection.ASC ? SortDirection.DESC : SortDirection.ASC);
    else { setSortField(field); setSortDir(SortDirection.ASC); }
    setPage(1);
  };

  const handleSelectRange = () => {
    const from = parseInt(rangeFrom);
    const to = parseInt(rangeTo);
    if (!isNaN(from) && !isNaN(to) && from <= to && from > 0) {
      getRangeIds(from, to);
    } else {
        alert("Please enter a valid range (e.g. 1000 - 3000)");
    }
  };

  const handleBulkStatus = (status: DomainStatus) => {
    if (selectedIds.size === 0) return;
    updateStatus(Array.from(selectedIds), status);
    setSelectedIds(new Set()); 
    setIsSelectMode(false);
  };

  const handleCopy = () => {
    if (selectedIds.size === 0) return;
    // Copy only domains
    const visibleSelected = results.filter(r => selectedIds.has(r.id)).map(r => r.domain).join('\n');
    navigator.clipboard.writeText(visibleSelected).then(() => {
        setToastMsg(`Copied ${results.filter(r => selectedIds.has(r.id)).length} domains`);
    });
    
    // Optional: Mark as copied automatically
    if (confirm("Mark selected as 'Copied'?")) {
      handleBulkStatus('copied');
    }
  };

  const handleBulkExport = (format: 'csv' | 'txt') => {
    onExport(format, true, Array.from(selectedIds));
    setIsDownloadOpen(false);
  };

  const toggleSelection = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const totalPages = Math.ceil(state.filteredRecords / itemsPerPage);

  const SortIcon = ({ field }: { field: SortField }) => (
    sortField !== field ? <div className="w-4 h-4 ml-1 opacity-20"><ChevronUp className="w-full h-full" /></div> :
    sortDir === SortDirection.ASC ? <ChevronUp className="w-4 h-4 ml-1 text-blue-600" /> : <ChevronDown className="w-4 h-4 ml-1 text-blue-600" />
  );

  return (
    <div className="w-full max-w-[1400px] mx-auto bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col h-[85vh]">
      
      {/* Toast */}
      {toastMsg && (
          <div className="fixed top-20 right-8 bg-slate-800 text-white px-4 py-2 rounded-lg shadow-lg z-50 animate-in fade-in slide-in-from-right-5 flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-green-400" />
              <span>{toastMsg}</span>
          </div>
      )}

      {/* Top Bar */}
      <div className="p-4 border-b border-slate-200 flex flex-col gap-4 bg-slate-50/50 rounded-t-xl z-20">
        
        {/* Row 1: Search & Filters */}
        <div className="flex flex-col xl:flex-row gap-4 justify-between">
          <div className="flex items-center gap-4 flex-1 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input type="text" placeholder="Search domains..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white text-slate-900" />
            </div>
            
            {/* Domain Type Filter */}
            <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-1">
               <button onClick={() => setDomainTypeFilter('root')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${domainTypeFilter === 'root' ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>Root</button>
               <button onClick={() => setDomainTypeFilter('subdomain')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${domainTypeFilter === 'subdomain' ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>Sub</button>
               <button onClick={() => setDomainTypeFilter('all')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${domainTypeFilter === 'all' ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>All</button>
            </div>

            {/* Custom Extension Filter */}
            <div className="relative" ref={extDropdownRef}>
              <button 
                onClick={() => setIsExtOpen(!isExtOpen)}
                className="flex items-center justify-between w-[160px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white hover:border-blue-400"
              >
                <span className="truncate">{extension ? `.${extension}` : "All Exts"}</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
              
              {isExtOpen && (
                <div className="absolute top-full mt-1 left-0 w-[240px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 flex flex-col max-h-[300px]">
                  <div className="p-2 border-b border-slate-100 sticky top-0 bg-white rounded-t-lg">
                    <input 
                      type="text" 
                      placeholder="Search ext..." 
                      value={extSearch} 
                      onChange={(e) => setExtSearch(e.target.value)} 
                      className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      autoFocus
                    />
                  </div>
                  <div className="overflow-y-auto flex-1 p-1">
                    <button onClick={() => { setExtension(""); setIsExtOpen(false); }} className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-100 rounded text-slate-700">All Extensions</button>
                    {Object.entries(extensionGroups).map(([label, opts]) => (opts as [string, number][]).length > 0 && (
                        <div key={label}>
                            <div className="px-2 py-1 text-[10px] uppercase font-bold text-slate-400 tracking-wider mt-1">{label}</div>
                            {(opts as [string, number][]).map(([ext, count]) => (
                                <button key={ext} onClick={() => { setExtension(ext); setIsExtOpen(false); }} className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-100 rounded text-slate-700 flex justify-between group">
                                    <span>.{ext}</span>
                                    <span className="text-xs text-slate-400 group-hover:text-slate-500">{count}</span>
                                </button>
                            ))}
                        </div>
                    ))}
                    {Object.values(extensionGroups).every((g: any) => g.length === 0) && (
                        <div className="p-4 text-center text-xs text-slate-400">No extensions found</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as any); setPage(1); }} className="max-w-[160px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none">
              <option value="all">All Statuses</option>
              <option value="new">New ({state.statusCounts.new})</option>
              <option value="copied">Copied ({state.statusCounts.copied})</option>
              <option value="emailed">Emailed ({state.statusCounts.emailed})</option>
              <option value="used">Used ({state.statusCounts.used})</option>
              <option value="acquired">Bounty Gained ({state.statusCounts.acquired})</option>
            </select>
          </div>
          
          <div className="flex items-center gap-3">
             <button onClick={() => { setIsSelectMode(!isSelectMode); setSelectedIds(new Set()); }} className={`flex items-center gap-2 border px-3 py-2 rounded-lg text-sm font-medium transition-colors ${isSelectMode ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-300 text-slate-700'}`}>
               <CheckSquare className="w-4 h-4" /> <span>{isSelectMode ? 'Clear Selection' : 'Select Mode'}</span>
             </button>
             <div className="relative">
                 <button onClick={() => setIsDownloadOpen(!isDownloadOpen)} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 hover:text-blue-600 px-3 py-2 rounded-lg text-sm font-medium">
                    <Download className="w-4 h-4" /> <span>Export All</span>
                 </button>
                 {isDownloadOpen && (
                     <div className="absolute top-full right-0 mt-1 w-40 bg-white border border-slate-200 shadow-lg rounded-lg z-50 overflow-hidden">
                         <button onClick={() => { onExport('csv', false); setIsDownloadOpen(false); }} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center gap-2 text-slate-700">
                            <FileSpreadsheet className="w-4 h-4 text-green-600" /> CSV (Full)
                         </button>
                         <button onClick={() => { onExport('txt', false); setIsDownloadOpen(false); }} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center gap-2 text-slate-700">
                            <FileText className="w-4 h-4 text-slate-500" /> TXT (Domains)
                         </button>
                     </div>
                 )}
             </div>
          </div>
        </div>

        {/* Row 2: Bulk Actions (Only visible in Select Mode) */}
        {isSelectMode && (
          <div className="flex items-center gap-4 bg-blue-50/50 p-2 rounded-lg border border-blue-100 animate-in fade-in slide-in-from-top-2 flex-wrap">
            <div className="flex items-center gap-2 border-r border-blue-200 pr-4">
               <span className="text-sm text-blue-900 font-semibold">{selectedIds.size} selected</span>
               <button onClick={() => setSelectedIds(new Set())} className="text-xs text-blue-500 hover:text-blue-700 underline">Clear</button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Range:</span>
              <input type="number" placeholder="From" value={rangeFrom} onChange={e => setRangeFrom(e.target.value)} className="w-20 px-2 py-1 text-sm border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none bg-white text-slate-900" />
              <span className="text-slate-400">-</span>
              <input type="number" placeholder="To" value={rangeTo} onChange={e => setRangeTo(e.target.value)} className="w-20 px-2 py-1 text-sm border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none bg-white text-slate-900" />
              <button onClick={handleSelectRange} className="text-xs bg-white border border-slate-300 px-3 py-1 rounded hover:bg-slate-50 font-medium text-slate-700">Apply</button>
            </div>

            <div className="h-4 w-px bg-blue-200 mx-2"></div>

            <div className="flex items-center gap-2">
              <button onClick={handleCopy} title="Copy Visible & Mark Copied" className="p-1.5 hover:bg-blue-100 rounded text-blue-700"><Copy className="w-4 h-4" /></button>
              
              <div className="relative group">
                 <button className="p-1.5 hover:bg-blue-100 rounded text-blue-700"><Download className="w-4 h-4" /></button>
                 <div className="hidden group-hover:block absolute top-full left-0 mt-1 bg-white border border-slate-200 shadow-xl rounded-lg z-50 w-32">
                     <button onClick={() => handleBulkExport('csv')} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50">Download CSV</button>
                     <button onClick={() => handleBulkExport('txt')} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50">Download TXT</button>
                 </div>
              </div>

              <div className="h-4 w-px bg-blue-200 mx-1"></div>
              <button onClick={() => handleBulkStatus('copied')} title="Mark Copied" className="p-1.5 hover:bg-blue-100 rounded text-blue-700"><ClipboardList className="w-4 h-4" /></button>
              <button onClick={() => handleBulkStatus('emailed')} title="Mark Emailed" className="p-1.5 hover:bg-purple-100 rounded text-purple-700"><Mail className="w-4 h-4" /></button>
              <button onClick={() => handleBulkStatus('acquired')} title="Mark Bounty Gained" className="p-1.5 hover:bg-emerald-100 rounded text-emerald-700"><DollarSign className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto relative">
        {state.isProcessing && (
           <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center backdrop-blur-[1px]">
              <div className="flex flex-col items-center gap-3">
                 <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                 <span className="text-sm font-medium text-slate-600">Processing records...</span>
              </div>
           </div>
        )}
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 sticky top-0 z-10 shadow-sm">
            <tr>
              {isSelectMode && <th className="py-3 px-4 w-10"><div className="w-4 h-4 rounded border border-slate-300 bg-white"></div></th>}
              <th className="py-3 px-6 text-xs font-semibold text-slate-500 uppercase w-16">#</th>
              <th className="py-3 px-6 text-xs font-semibold text-slate-500 uppercase cursor-pointer hover:bg-slate-100 w-24" onClick={() => handleSort(SortField.RANK)}>Rank <SortIcon field={SortField.RANK} /></th>
              <th className="py-3 px-6 text-xs font-semibold text-slate-500 uppercase cursor-pointer hover:bg-slate-100" onClick={() => handleSort(SortField.DOMAIN)}>Domain <SortIcon field={SortField.DOMAIN} /></th>
              <th className="py-3 px-6 text-xs font-semibold text-slate-500 uppercase cursor-pointer hover:bg-slate-100 w-32" onClick={() => handleSort(SortField.EXTENSION)}>Ext <SortIcon field={SortField.EXTENSION} /></th>
              <th className="py-3 px-6 text-xs font-semibold text-slate-500 uppercase cursor-pointer hover:bg-slate-100 w-32" onClick={() => handleSort(SortField.STATUS)}>Status <SortIcon field={SortField.STATUS} /></th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {results.length === 0 && !state.isProcessing ? <tr><td colSpan={6} className="py-12 text-center text-slate-400">No records found</td></tr> : 
              results.map((row, idx) => {
                const serialNumber = (page - 1) * itemsPerPage + idx + 1;
                return (
                <tr key={row.id} className={`hover:bg-slate-50 transition-colors ${selectedIds.has(row.id) ? 'bg-blue-50/30' : ''}`}>
                  {isSelectMode && (
                    <td className="py-3 px-4">
                      <input type="checkbox" checked={selectedIds.has(row.id)} onChange={() => toggleSelection(row.id)} className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                    </td>
                  )}
                  <td className="py-3 px-6 text-sm text-slate-400 font-mono text-xs">{serialNumber.toLocaleString()}</td>
                  <td className="py-3 px-6 text-sm text-slate-600 font-mono">{row.rank.toLocaleString()}</td>
                  <td className="py-3 px-6 text-sm text-slate-900 font-medium">{row.domain}</td>
                  <td className="py-3 px-6 text-sm text-slate-600"><span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs border border-slate-200">.{row.extension}</span></td>
                  <td className="py-3 px-6">
                    <div className="group relative">
                      <button className="focus:outline-none"><StatusBadge status={row.status} /></button>
                      <div className="hidden group-hover:flex absolute left-0 top-6 bg-white shadow-xl border border-slate-200 rounded-lg p-1 z-20 flex-col min-w-[140px]">
                        {[
                          { id: 'new', label: 'New' },
                          { id: 'copied', label: 'Copied' },
                          { id: 'emailed', label: 'Emailed' },
                          { id: 'acquired', label: 'Bounty Gained' }
                        ].map(s => (
                          <button key={s.id} onClick={() => updateStatus([row.id], s.id as DomainStatus)} className="text-left px-3 py-1.5 text-xs hover:bg-slate-100 rounded text-slate-700 capitalize flex items-center gap-2">
                             {s.id === 'acquired' && <DollarSign className="w-3 h-3 text-emerald-600" />}
                             {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </td>
                </tr>
              )})
            }
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-xl flex items-center justify-between">
        <div className="flex items-center gap-2">
           <span className="text-sm text-slate-600">Per page:</span>
           <select value={itemsPerPage} onChange={(e) => { setItemsPerPage(Number(e.target.value)); setPage(1); }} className="border border-slate-300 rounded px-2 py-1 text-sm bg-white">
             <option value={10}>10</option><option value={50}>50</option><option value={100}>100</option><option value={500}>500</option>
           </select>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 disabled:opacity-50"><ChevronLeft className="w-5 h-5 text-slate-600" /></button>
          <span className="text-sm font-medium text-slate-700">Page {page.toLocaleString()} of {totalPages.toLocaleString()}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 disabled:opacity-50"><ChevronRight className="w-5 h-5 text-slate-600" /></button>
        </div>
      </div>
    </div>
  );
};