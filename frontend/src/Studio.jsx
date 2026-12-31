import React, { useState } from 'react';
import Editor from './studio/Editor.jsx';
import Convert from './studio/Convert.jsx';
import PdfTools from './PdfTools.jsx';

const TABS = [['editor', 'Editor'], ['merge', 'Merge'], ['split', 'Split'], ['compress', 'Compress'], ['unlock', 'Remove password'], ['preview', 'Viewer'], ['convert', 'Convert']];

export default function Studio({ documentId, onDirty }) {
  const [tab, setTab] = useState('editor');
  const [initial, setInitial] = useState(documentId ? { id: documentId } : null);
  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-6">
      <h1 className="text-2xl font-extrabold">PDF Studio</h1>
      <nav aria-label="PDF Studio tools" className="my-3 flex flex-wrap gap-2 border-b border-white/10 pb-3 sm:flex-nowrap sm:gap-5 sm:overflow-x-auto sm:pb-0">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}
            className={`min-h-11 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition sm:min-h-0 sm:rounded-none sm:border-0 sm:border-b-2 sm:px-1 sm:pb-2 ${tab === key ? 'border-brand-cyan bg-brand-gradient text-white sm:bg-none' : 'border-white/15 text-slate-300 hover:text-white sm:border-transparent sm:text-slate-400'}`}>{label}</button>
        ))}
      </nav>
      {/* The editor stays mounted so work is not lost when another tab is opened. */}
      <div hidden={tab !== 'editor'}><Editor initial={initial} onDirty={onDirty} /></div>
      {tab === 'convert' && <Convert openInEditor={(file) => { setInitial(file); setTab('editor'); }} />}
      {!['editor', 'convert'].includes(tab) && <PdfTools key={tab} only={tab} />}
    </div>
  );
}
