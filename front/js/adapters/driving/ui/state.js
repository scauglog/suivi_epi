export const state = {
  sortCol: null,
  sortDir: 'asc',
  searchTerm: '',
  selectedId: null,
  fileHandle: null,
  currentFileName: '',
};
export const FSAPI = typeof window.showOpenFilePicker === 'function';
