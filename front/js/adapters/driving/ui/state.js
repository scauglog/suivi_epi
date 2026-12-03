export const state = {
  allProducts: [],
  rawData: [],
  fileHandle: null,
  currentFileName: '',
  sortCol: null,
  sortDir: 'asc',
  searchTerm: '',
  selectedIdx: null,
};
export const FSAPI = typeof window.showOpenFilePicker === 'function';
