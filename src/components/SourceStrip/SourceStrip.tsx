import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useShortScreen } from '../../hooks/useShortScreen';
import { useShell } from '../AppShell/ShellContext';
import styles from './SourceStrip.module.css';

export interface SourceStripProps {
  /** One line: source names, the period shown and the as-of date. */
  summary: string;
  /** The shortened line shown at compact widths. */
  compactSummary?: string;
  /** Sources: name, publisher, licence, release date, link. */
  sources?: ReactNode;
  /** Definitions: metric, unit, baseline, adjustments. */
  definitions?: ReactNode;
  /** Method notes: how projections and ranges are produced. */
  methodNotes?: ReactNode;
  /** The words on the control at the end of the line. */
  detailsLabel?: string;
  /** Where the details live, when they have a page of their own. The control then becomes a link to it and no longer opens the panel. */
  detailsHref?: string;
  /** Called when the link is activated, for an app that navigates without a page load (it should call `preventDefault`). */
  onDetailsClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** How far a phone reader scrolls on, in pixels, before the strip gives way to its tab. */
const tuckAfter = 64;

/**
 * The source and methodology strip: always visible, with a disclosure for the detail. It holds no room in the page: it floats over the
 * bottom edge of the view and, at the end of the page, rests in the canvas's own bottom space, above the footer. On a phone it tucks into
 * a small tab while the page is scrolled, and is back in full at the end of the page or when the tab is pressed.
 */
export function SourceStrip({ summary, compactSummary = 'Sources', sources, definitions, methodNotes, detailsLabel = 'Methodology', detailsHref, onDetailsClick, open, defaultOpen = false, onOpenChange }: SourceStripProps) {
  const [own, setOwn] = useState(defaultOpen);
  const isOpen = open ?? own;
  const compact = useIsMobile();
  const phone = useShell()?.compact === true;
  const panel = useId();
  const short = useShortScreen();
  const set = (next: boolean) => { setOwn(next); onOpenChange?.(next); };
  const strip = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const publish = useShell()?.setStripHeight;
  const [tuckedState, setTucked] = useState(false);
  const anchor = useRef(0);
  // Only a phone tucks it, and never while its panel is open.
  const tucked = tuckedState && phone && !isOpen;
  const close = useRef(set);
  useEffect(() => { close.current = set; });
  // On a phone the strip tucks away once the page has been scrolled on from where it was last shown, unless its panel is open;
  // it comes back at the very end of the page, where it rests above the footer.
  useEffect(() => {
    if (!phone || isOpen) return undefined;
    anchor.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y + window.innerHeight >= document.documentElement.scrollHeight - 1) { setTucked(false); anchor.current = y; }
      else if (y < anchor.current) anchor.current = y;
      else if (y - anchor.current > tuckAfter) setTucked(true);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [phone, isOpen]);
  // The strip floats over the bottom of the view and holds no room, so it tells the shell how tall it is: a bar pinned to the bottom sits above it instead of beneath it.
  useEffect(() => {
    const el = body.current;
    if (!el || !publish) return undefined;
    const measure = () => publish(Math.ceil(el.getBoundingClientRect().height));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => { watch.disconnect(); publish(0); };
  }, [publish]);
  // Escape closes the panel while focus is inside the strip.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && strip.current?.contains(document.activeElement)) close.current(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen]);
  return (
    <aside ref={strip} aria-label="Sources and methodology" className={styles.strip}>
      <div ref={body} className={[styles.body, tucked ? styles.tucked : ''].filter(Boolean).join(' ')} data-syn-sticky="bottom">
      {tucked ? (
        <button type="button" className={styles.tab} aria-label="Show sources and methodology" onClick={() => { anchor.current = window.scrollY; setTucked(false); }}>{compactSummary}</button>
      ) : null}
      {tucked ? null : isOpen ? (
        <div id={panel} className={[styles.panel, phone ? styles.phonePanel : '', short ? styles.shortPanel : ''].filter(Boolean).join(' ')}>
          <section className={styles.column}><h2 className={styles.heading}>Sources</h2>{sources}</section>
          <section className={styles.column}><h2 className={styles.heading}>Definitions</h2>{definitions}</section>
          <section className={styles.column}><h2 className={styles.heading}>Method notes</h2>{methodNotes}</section>
        </div>
      ) : null}
      {tucked ? null : (
        <div className={[styles.line, phone ? styles.phoneLine : ''].filter(Boolean).join(' ')}>
          <span className={styles.text}>{compact ? compactSummary : summary}</span>
          {detailsHref ? (
            <a className={styles.button} href={detailsHref} onClick={onDetailsClick}>{detailsLabel}</a>
          ) : (
            <button type="button" className={styles.button} aria-expanded={isOpen} aria-controls={isOpen ? panel : undefined} onClick={() => set(!isOpen)}>
              {detailsLabel}
            </button>
          )}
        </div>
      )}
      </div>
    </aside>
  );
}
