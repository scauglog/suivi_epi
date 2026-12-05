export const state = {
  sortCol: null,
  sortDir: 'asc',
  searchTerm: '',
  selectedId: null,
};
export const FSAPI = typeof window.showOpenFilePicker === 'function';
