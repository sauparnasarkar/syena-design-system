import { useEffect, useState } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { Icon } from '../Icon/Icon';
import styles from './BackToTop.module.css';

export interface BackToTopProps {
  /** The element to return to; it receives focus. */
  targetId: string;
  /** An element the button must not cover, such as a pinned prompt bar. */
  avoidSelector?: string;
}

/** Appears after one viewport of scrolling and returns to the top of the canvas. */
export function BackToTop({ targetId, avoidSelector }: BackToTopProps) {
  const [visible, setVisible] = useState(false);
  const [lift, setLift] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    const update = () => {
      setVisible(window.scrollY > window.innerHeight);
      const avoid = avoidSelector ? document.querySelector(avoidSelector) : null;
      // Clear of whatever is pinned to the bottom, wherever it is just now: its distance from the bottom of the view, not a fixed offset.
      const pinned = [...document.querySelectorAll('[data-syn-sticky="bottom"]')].map((el) => {
        const box = el.getBoundingClientRect();
        return box.height > 0 && box.top < window.innerHeight && box.bottom > 0 ? window.innerHeight - box.top : 0;
      });
      setLift(Math.max(avoid ? avoid.getBoundingClientRect().height : 0, ...pinned));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const resized = new ResizeObserver(update);
    // A bar can move without changing size (a prompt bar rising as the strip beneath it grows), which shows as a change of its own style; and a bar can be added after this mounts. So each bar present is
    // watched for its size and its style, and the page is watched only for nodes added that are, or hold, such a bar (a grid or a chart changes the page's markup and styles constantly, and none of that is of
    // interest). Changes are folded into one update per frame.
    const bars = '[data-syn-sticky="bottom"]';
    let frame = 0;
    const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); }); };
    const moved = new MutationObserver(later);
    const watchBars = () => document.querySelectorAll(bars).forEach((el) => { resized.observe(el); moved.observe(el, { attributes: true, attributeFilter: ['style'] }); });
    const arrivals = new MutationObserver((records) => {
      const added = records.some((r) => [...r.addedNodes].some((n) => n instanceof Element && (n.matches(bars) || n.querySelector(bars) !== null)));
      if (added) { watchBars(); later(); }
    });
    watchBars();
    arrivals.observe(document.body, { subtree: true, childList: true });
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); resized.disconnect(); moved.disconnect(); arrivals.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, [avoidSelector]);

  if (!visible) return null;
  const go = () => {
    const target = document.getElementById(targetId);
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    if (target) { if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
  };
  return (
    <button type="button" className={styles.button} style={{ insetBlockEnd: `calc(var(--syn-space-4) + env(safe-area-inset-bottom, 0px) + ${lift}px)` }} onClick={go}>
      <Icon name="up" />
      <span className={styles.label}>Back to top</span>
    </button>
  );
}
