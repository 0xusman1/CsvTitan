// This string contains the entire worker logic.
export const WORKER_CODE = `
// Global Data Storage
let g_ranks; // Int32Array
let g_oprs;  // Float32Array
let g_domains = []; 
let g_extensions = [];
let g_statuses = new Map(); // Map<index, status_string>
let g_totalCount = 0;

let filteredIndices = []; // Int32Array

// Caches
let extensionsMap = {}; 
let statusCounts = {
  new: 0, copied: 0, used: 0, emailed: 0, followed_up: 0, acquired: 0
};

// Common compound TLDs
const COMPOUND_TLDS = new Set([
  'co.uk', 'co.jp', 'co.kr', 'co.in', 'com.br', 'com.mx', 'com.au', 'net.au', 'org.uk', 'gov.uk', 'ac.uk', 
  'com.sg', 'co.id', 'com.tr', 'com.vn', 'com.tw', 'com.my', 'com.pk', 'com.sa', 'com.ng', 'com.ph', 
  'com.hk', 'com.bd', 'com.ar', 'com.co', 'com.pe', 'com.ve', 'com.eg', 'co.za', 'com.ru', 'com.ua'
]);

self.onmessage = async (e) => {
  const { type, payload } = e.data;

  try {
    if (type === 'LOAD_FILE') {
      await handleLoadFile(payload);
    } else if (type === 'FILTER_AND_SORT') {
      handleFilterAndSort(payload);
    } else if (type === 'UPDATE_STATUS') {
      handleUpdateStatus(payload);
    } else if (type === 'GET_RANGE_IDS') {
      handleGetRangeIds(payload);
    } else if (type === 'EXPORT_FILTERED') {
      handleExport(payload);
    }
  } catch (err) {
    self.postMessage({ type: 'ERROR', payload: err.message });
  }
};

function extractExtension(domain) {
  if (!domain) return 'unknown';
  const clean = domain.trim().toLowerCase().replace(/\\.$/, '');
  const parts = clean.split('.');
  if (parts.length === 0) return 'unknown';

  if (parts.length >= 2) {
    const last2 = parts.slice(-2).join('.');
    if (COMPOUND_TLDS.has(last2)) return last2;
  }
  return parts[parts.length - 1];
}

function getDomainType(domain) {
  if (!domain) return 'root';
  const clean = domain.trim().toLowerCase().replace(/\\.$/, '');
  const parts = clean.split('.');
  if (parts.length < 2) return 'root';

  let tldParts = 1;
  if (parts.length >= 2) {
    const last2 = parts.slice(-2).join('.');
    if (COMPOUND_TLDS.has(last2)) tldParts = 2;
  }
  
  if (parts.length > (tldParts + 1)) return 'subdomain';
  return 'root';
}

function calculateStatusCounts() {
  const counts = { new: 0, copied: 0, used: 0, emailed: 0, followed_up: 0, acquired: 0 };
  for (let status of g_statuses.values()) {
    if (counts[status] !== undefined) counts[status]++;
  }
  const totalTagged = Object.values(counts).reduce((a, b) => a + b, 0);
  counts.new = g_totalCount - totalTagged;
  statusCounts = counts;
}

async function handleLoadFile({ file, savedStatuses }) {
  g_domains = [];
  g_extensions = [];
  extensionsMap = {};
  g_statuses = new Map();
  g_totalCount = 0;

  if (savedStatuses) {
    Object.entries(savedStatuses).forEach(([id, status]) => {
      g_statuses.set(parseInt(id), status);
    });
  }
  
  self.postMessage({ type: 'PROGRESS', payload: 0 });

  const tempRanks = [];
  const tempOprs = [];
  const CHUNK_SIZE = 10 * 1024 * 1024; 
  let offset = 0;
  let leftover = '';
  const decoder = new TextDecoder();
  const totalSize = file.size;

  while (offset < totalSize) {
    const slice = file.slice(offset, offset + CHUNK_SIZE);
    const buffer = await readFileSlice(slice);
    const text = decoder.decode(buffer, { stream: true });
    const currentChunk = leftover + text;
    const lastNewlineIndex = currentChunk.lastIndexOf('\\n');
    
    let processText;
    if (lastNewlineIndex !== -1) {
      processText = currentChunk.substring(0, lastNewlineIndex);
      leftover = currentChunk.substring(lastNewlineIndex + 1);
    } else {
      if (offset + CHUNK_SIZE >= totalSize) {
        processText = currentChunk;
        leftover = '';
      } else {
        leftover = currentChunk;
        processText = '';
      }
    }

    if (processText) parseChunk(processText, tempRanks, tempOprs);
    offset += CHUNK_SIZE;
    self.postMessage({ type: 'PROGRESS', payload: Math.min(100, Math.round((offset / totalSize) * 100)) });
  }

  if (leftover.trim()) parseChunk(leftover, tempRanks, tempOprs);

  g_totalCount = tempRanks.length;
  g_ranks = new Int32Array(tempRanks);
  g_oprs = new Float32Array(tempOprs);
  
  filteredIndices = new Int32Array(g_totalCount);
  for (let i = 0; i < g_totalCount; i++) filteredIndices[i] = i;

  calculateStatusCounts();

  self.postMessage({ 
    type: 'LOAD_COMPLETE', 
    payload: { 
      total: g_totalCount, 
      extensions: extensionsMap,
      statusCounts: statusCounts
    } 
  });
}

function parseChunk(text, tempRanks, tempOprs) {
  const lines = text.split('\\n');
  const len = lines.length;
  for (let i = 0; i < len; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    if (line.charCodeAt(0) !== 34) { 
        if (line.toLowerCase().startsWith("rank")) continue; 
    }

    let cleanLine = line;
    if (cleanLine.startsWith('"')) cleanLine = cleanLine.substring(1);
    if (cleanLine.endsWith('"')) cleanLine = cleanLine.substring(0, cleanLine.length - 1);
    
    const parts = cleanLine.split('","');
    if (parts.length < 2) continue;

    const rank = parseInt(parts[0], 10);
    if (isNaN(rank)) continue;

    const domain = parts[1];
    const opr = parts.length > 2 ? parseFloat(parts[2]) : 0;

    tempRanks.push(rank);
    g_domains.push(domain);
    tempOprs.push(isNaN(opr) ? 0 : opr);
    
    const ext = extractExtension(domain);
    g_extensions.push(ext);
    extensionsMap[ext] = (extensionsMap[ext] || 0) + 1;
  }
}

function readFileSlice(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

let currentOptions = null;

function handleFilterAndSort(options) {
  currentOptions = options;
  const { searchQuery, extensionFilter, statusFilter, domainTypeFilter, sortField, sortDirection, page, itemsPerPage } = options;
  const queryLower = searchQuery.toLowerCase().trim();
  
  const tempIndices = [];
  const hasSearch = !!queryLower;
  const hasExtFilter = !!extensionFilter;
  const hasStatusFilter = statusFilter && statusFilter !== 'all';
  const filterRoot = domainTypeFilter === 'root';
  const filterSub = domainTypeFilter === 'subdomain';

  for (let i = 0; i < g_totalCount; i++) {
    // 1. Extension Filter
    if (hasExtFilter && g_extensions[i] !== extensionFilter) continue;
    
    // 2. Status Filter
    if (hasStatusFilter) {
      const currentStatus = g_statuses.get(i) || 'new';
      if (currentStatus !== statusFilter) continue;
    }
    
    // 3. Domain Type Filter
    if (filterRoot || filterSub) {
      const type = getDomainType(g_domains[i]);
      if (filterRoot && type !== 'root') continue;
      if (filterSub && type !== 'subdomain') continue;
    }
    
    // 4. Search Filter
    if (hasSearch && !g_domains[i].toLowerCase().includes(queryLower)) continue;
    
    tempIndices.push(i);
  }
  
  // Sorting
  const compare = (aIdx, bIdx) => {
    let valA, valB;
    
    if (sortField === 'rank') {
      valA = g_ranks[aIdx];
      valB = g_ranks[bIdx];
    } else if (sortField === 'openPageRank') {
      valA = g_oprs[aIdx];
      valB = g_oprs[bIdx];
    } else if (sortField === 'domain') {
      valA = g_domains[aIdx];
      valB = g_domains[bIdx];
    } else if (sortField === 'extension') {
      valA = g_extensions[aIdx];
      valB = g_extensions[bIdx];
    } else if (sortField === 'status') {
      valA = g_statuses.get(aIdx) || 'new';
      valB = g_statuses.get(bIdx) || 'new';
    }
    
    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  };

  tempIndices.sort(compare);
  filteredIndices = new Int32Array(tempIndices);

  const totalFiltered = filteredIndices.length;
  const start = (page - 1) * itemsPerPage;
  const end = Math.min(start + itemsPerPage, totalFiltered);
  
  const pageData = [];
  for (let i = start; i < end; i++) {
    const idx = filteredIndices[i];
    pageData.push({
      id: idx,
      rank: g_ranks[idx],
      domain: g_domains[idx],
      openPageRank: g_oprs[idx],
      extension: g_extensions[idx],
      status: g_statuses.get(idx) || 'new'
    });
  }

  self.postMessage({
    type: 'UPDATE_RESULTS',
    payload: { data: pageData, totalFiltered: totalFiltered }
  });
}

function handleUpdateStatus({ ids, status }) {
  ids.forEach(id => {
    if (status === 'new') {
      g_statuses.delete(id);
    } else {
      g_statuses.set(id, status);
    }
  });

  calculateStatusCounts();
  self.postMessage({ type: 'STATUS_UPDATED', payload: { statusCounts } });
  
  if (currentOptions) handleFilterAndSort(currentOptions);
}

function handleGetRangeIds({ from, to }) {
  // from and to are 1-based serial numbers in the current filtered list
  const startIdx = Math.max(0, from - 1);
  const endIdx = Math.min(filteredIndices.length, to); // Slice is exclusive at end
  
  const slice = filteredIndices.slice(startIdx, endIdx);
  const result = Array.from(slice);
  
  self.postMessage({ type: 'RANGE_IDS_READY', payload: result });
}

function handleExport(payload) {
  try {
    const { selectedIds, onlySelected, format } = payload;
    let output = "";
    
    // For CSV, add header
    if (format === 'csv') {
      output = "Rank,Domain,Extension,Open Page Rank,Status\\n";
    }
    
    let indicesToExport;
    if (onlySelected && selectedIds) {
      indicesToExport = selectedIds; 
    } else {
      indicesToExport = filteredIndices;
    }
    
    const len = indicesToExport.length;
    
    for (let i = 0; i < len; i++) {
      const idx = indicesToExport[i];
      if (format === 'csv') {
        const s = g_statuses.get(idx) || 'new';
        output += \`"\${g_ranks[idx]}","\${g_domains[idx]}","\${g_extensions[idx]}","\${g_oprs[idx].toFixed(2)}","\${s}"\\n\`;
      } else {
        // TXT format - domain only
        output += g_domains[idx] + '\\n';
      }
    }
    
    self.postMessage({ type: 'EXPORT_READY', payload: { content: output, format } });
  } catch (e) {
    self.postMessage({ type: 'ERROR', payload: "Export failed: " + e.message });
  }
}
`;