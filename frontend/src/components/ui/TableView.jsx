import React, { useEffect, useRef, useState } from 'react';
import { t } from '@/utils/i18n';

const VIEWS = [['list', 'List'], ['compact', 'Compact'], ['grid', 'Grid']];
const read = (key, fallback) => localStorage.getItem(key) || fallback;

// Wraps a <table> and adds list, compact and grid views plus pagination
export const TableView = ({ children }) => {
  const ref = useRef(null);
  const [view, setView] = useState(() => read('tableView', 'list'));
  const [size, setSize] = useState(() => Number(read('pageSize', 10)));
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);

  useEffect(() => {
    const update = () => {
      const heads = [...ref.current.querySelectorAll('thead th')].map((th) => th.textContent);
      const rows = [...ref.current.querySelectorAll('tbody > tr')];
      rows.forEach((row, i) => {
        row.hidden = i < (current - 1) * size || i >= current * size;
        [...row.cells].forEach((cell, c) => { cell.dataset.label = cell.colSpan > 1 ? '' : heads[c] || ''; });
      });
      setTotal(rows.length);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(ref.current, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [current, size]);

  const choose = (v) => { localStorage.setItem('tableView', v); setView(v); };
  const resize = (n) => { localStorage.setItem('pageSize', n); setSize(n); setPage(1); };
  const button = 'rounded-lg border border-medstore-border px-3 py-1.5 disabled:opacity-40';

  return (
    <div className="w-full">
      <div className="flex justify-end gap-1 p-2 text-sm" role="group" aria-label="View">
        {VIEWS.map(([v, label]) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => choose(v)} className={`${button} ${view === v ? 'bg-medstore-teal text-white' : ''}`}>{t(label)}</button>
        ))}
      </div>
      <div ref={ref} className={`tv-${view} overflow-x-auto`}>{children}</div>
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm border-t border-medstore-border">
        <label>{t('Per page')}{' '}
          <select value={size} onChange={(e) => resize(Number(e.target.value))} className="border border-medstore-border px-2">
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <button type="button" className={button} disabled={current === 1} onClick={() => setPage(current - 1)}>{t('Previous')}</button>
          <span>{current} / {pages}</span>
          <button type="button" className={button} disabled={current === pages} onClick={() => setPage(current + 1)}>{t('Next')}</button>
        </div>
      </div>
    </div>
  );
};
