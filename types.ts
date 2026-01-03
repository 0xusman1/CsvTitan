export type DomainStatus = 'new' | 'copied' | 'used' | 'emailed' | 'followed_up' | 'acquired';

export interface DomainRecord {
  id: number; // Original index for stability
  rank: number;
  domain: string;
  openPageRank: number;
  extension: string;
  status: DomainStatus; // New field
}

export enum SortField {
  RANK = 'rank',
  OPEN_PAGE_RANK = 'openPageRank',
  DOMAIN = 'domain',
  EXTENSION = 'extension',
  STATUS = 'status'
}

export enum SortDirection {
  ASC = 'asc',
  DESC = 'desc'
}

export interface WorkerState {
  isProcessing: boolean;
  totalRecords: number;
  filteredRecords: number;
  extensions: Record<string, number>;
  statusCounts: Record<DomainStatus, number>; // Track counts of each status
  error: string | null;
}

export interface FilterOptions {
  searchQuery: string;
  extensionFilter: string | null;
  statusFilter: DomainStatus | 'all';
  domainTypeFilter: 'all' | 'root' | 'subdomain';
  page: number;
  itemsPerPage: number;
  sortField: SortField;
  sortDirection: SortDirection;
}

export interface BulkUpdatePayload {
  ids: number[];
  status: DomainStatus;
}

// Messages sent TO the worker
export type WorkerAction = 
  | { type: 'LOAD_FILE'; payload: { file: File, savedStatuses: Record<number, DomainStatus> } }
  | { type: 'FILTER_AND_SORT'; payload: FilterOptions }
  | { type: 'UPDATE_STATUS'; payload: BulkUpdatePayload }
  | { type: 'GET_RANGE_IDS'; payload: { from: number, to: number } } 
  | { type: 'EXPORT_FILTERED'; payload: { format: 'csv' | 'txt', onlySelected?: boolean, selectedIds?: number[] } };

// Messages received FROM the worker
export type WorkerResponse =
  | { type: 'LOAD_COMPLETE'; payload: { total: number; extensions: Record<string, number>; statusCounts: Record<DomainStatus, number> } }
  | { type: 'UPDATE_RESULTS'; payload: { data: DomainRecord[]; totalFiltered: number } }
  | { type: 'STATUS_UPDATED'; payload: { statusCounts: Record<DomainStatus, number> } }
  | { type: 'RANGE_IDS_READY'; payload: number[] }
  | { type: 'EXPORT_READY'; payload: { content: string, format: 'csv' | 'txt' } }
  | { type: 'ERROR'; payload: string }
  | { type: 'PROGRESS'; payload: number };