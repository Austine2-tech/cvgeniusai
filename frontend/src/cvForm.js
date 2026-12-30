import { toApi, loadDraft } from './Builder.jsx';
import { api } from './api.js';

export const toCvPreview = (data) => toApi({ ...loadDraft(''), ...data });

// Puts a saved CV back into the builder's draft.
export async function openSavedCv(user, id) {
  const doc = await api(`/documents/${id}`);
  localStorage.setItem(`cv-draft-${user.id}`, JSON.stringify({ ...doc.data, template: doc.template, id }));
}
