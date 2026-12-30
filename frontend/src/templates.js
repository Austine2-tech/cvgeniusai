export const TEMPLATES = {
  classic: { name: 'Classic', about: 'Serif type and a centred heading. Suits formal employers, banks and government.',
    head: 'text-center font-serif', title: 'border-b border-slate-800 text-slate-900', body: 'font-serif', accent: 'text-slate-900' },
  modern: { name: 'Modern', about: 'Clean sans-serif with navy section lines. A safe choice for most jobs.',
    head: '', title: 'border-b border-navy-700 text-navy-700', body: '', accent: 'text-navy-700' },
  minimal: { name: 'Minimal', about: 'Plenty of space and no lines. Lets a short CV breathe.',
    head: '', title: 'text-slate-500', body: '', accent: 'text-slate-700' },
  accent: { name: 'Accent', about: 'A purple header band. Good for freelancers and creative work.',
    head: 'band', title: 'border-b border-violet-600 text-violet-700', body: '', accent: 'text-white' },
};
