import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Icon} from './icon';
import {useI18n} from './i18n';

export interface DocChapter {id: string; title: string; body: ReactNode}

/**
 * Dokument w układzie instrukcji z poprzedniego projektu (.doc-layout): spis rozdziałów z boku, jeden rozdział naraz,
 * karty „Poprzedni” i „Następny” pod treścią. Na wąskim ekranie spis jest szufladą z paskiem „Spis treści”.
 * Ten sam układ dla instrukcji, polityki i regulaminu: na stronie (strefa bez logowania) i w oknie aplikacji.
 */
export function DocLayout({title, lead, chapters, current, onSelect, top, testId}: {
  title: string; lead?: string; chapters: DocChapter[]; current: string; onSelect: (id: string) => void;
  /** Wiersz nad spisem i treścią na całą szerokość (np. przełącznik dokumentów), widoczny także na telefonie. */
  top?: ReactNode; testId?: string;
}) {
  const {t} = useI18n();
  const [open, setOpen] = useState(false);
  const article = useRef<HTMLElement>(null);
  const index = Math.max(0, chapters.findIndex(c => c.id === current));
  const chapter = chapters[index];
  const prev = chapters[index - 1];
  const next = chapters[index + 1];
  const go = (id: string) => { setOpen(false); onSelect(id); };
  // Nowy rozdział od początku: przewinięcie do nagłówka w najbliższym przewijanym rodzicu (strona albo okno).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    article.current?.scrollIntoView({block: 'start'});
  }, [current]);
  if (!chapter) return null;
  return (
    <div className="doc-layout" data-testid={testId}>
      {top && <div className="doc-top">{top}</div>}
      <div className="doc-actionbar">
        <button type="button" className="btn sm drawer-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)} data-testid="doc-toc-toggle">
          <Icon name="hamburger" /><span>{t('doc.toc')}</span>
        </button>
        <span className="doc-actionbar-title">{chapter.title}</span>
      </div>
      <button type="button" className={'drawer-scrim' + (open ? ' is-open' : '')} aria-hidden="true" tabIndex={-1} onClick={() => setOpen(false)} />
      <nav className={'drawer doc-side' + (open ? ' is-open' : '')} aria-label={t('doc.toc')} data-testid="doc-toc">
        <div className="doc-side-head">
          <span className="doc-side-title">{title}</span>
          {lead && <span className="doc-side-lead">{lead}</span>}
        </div>
        {chapters.map(c => (
          <button key={c.id} type="button" className={'doc-side-item' + (c.id === chapter.id ? ' active' : '')} aria-current={c.id === chapter.id || undefined}
            onClick={() => go(c.id)} data-testid={'doc-ch-' + c.id}>{c.title}</button>
        ))}
      </nav>
      <article ref={article} className="doc-article" data-testid="doc-article" data-chapter={chapter.id}>
        <p className="doc-crumb">{title}</p>
        <h1 className="doc-title">{chapter.title}</h1>
        <div className="doc-body">{chapter.body}</div>
        <nav className="doc-pager" aria-label={t('doc.toc')}>
          {prev
            ? <button type="button" className="doc-pager-link" onClick={() => go(prev.id)} data-testid="doc-prev">
                <span className="doc-pager-arrow"><Icon name="arrow-left" /></span><span className="doc-pager-label">{t('doc.prev')}</span><span className="doc-pager-title">{prev.title}</span>
              </button>
            : <span className="doc-pager-link is-empty" />}
          {next
            ? <button type="button" className="doc-pager-link next" onClick={() => go(next.id)} data-testid="doc-next">
                <span className="doc-pager-arrow"><Icon name="arrow-right" /></span><span className="doc-pager-label">{t('doc.next')}</span><span className="doc-pager-title">{next.title}</span>
              </button>
            : <span className="doc-pager-link next is-empty" />}
        </nav>
      </article>
    </div>
  );
}
