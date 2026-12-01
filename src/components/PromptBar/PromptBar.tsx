import { useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { useShell } from '../AppShell/ShellContext';
import { Button } from '../Button/Button';
import controls from '../controls.module.css';
import styles from './PromptBar.module.css';

export interface PromptBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  /** Called when the stop control is used while loading. */
  onStop?: () => void;
  /** `default` is a raised card; `plain` drops the card for use on an empty page. */
  variant?: 'default' | 'plain';
  /** Sticks the bar to the bottom of the canvas, above the source strip. */
  pinned?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Names the field; required because the field has no visible label. */
  ariaLabel: string;
  placeholder?: string;
  /** Help text under the field, associated with it. */
  hint?: ReactNode;
  /** A slot above the field, for suggestions. */
  aboveContent?: ReactNode;
  /** A slot below the hint. */
  belowContent?: ReactNode;
  /** The textarea, for focusing it. */
  ref?: Ref<HTMLTextAreaElement>;
}

/** The longest the field grows, in lines. */
export const MAX_LINES = 6;

/** Free-text question entry. Enter submits; Shift+Enter inserts a line break. */
export function PromptBar({ value, onChange, onSubmit, onStop, variant = 'default', pinned, loading, disabled, ariaLabel, placeholder, hint, aboveContent, belowContent, ref }: PromptBarProps) {
  const own = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const shell = useShell();
  // Pinned, the bar sits above the source strip when the shell has one, and above the home bar when it has not.
  const lift = shell?.stripHeight ?? 0;
  useImperativeHandle(ref, () => own.current as HTMLTextAreaElement);
  // Too tall to stay pinned: on a short screen an open source panel plus a grown prompt would leave no room above them, so the bar scrolls with the page instead and its field can be read and edited.
  const bar = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useEffect(() => {
    const el = bar.current;
    if (!pinned || !el) return undefined;
    const measure = () => setFits(lift + el.getBoundingClientRect().height <= window.innerHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener('resize', measure);
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); };
  }, [pinned, lift]);
  const stuck = pinned && fits;
  // Read when the bar stops being pinned, not each time the strip's height changes.
  const liftNow = useRef(lift);
  useEffect(() => { liftNow.current = lift; });
  // Switching from pinned to scrolling with the field focused would leave it wherever the page puts it, perhaps far below the view: bring it back into view, above the strip.
  useEffect(() => {
    const field = own.current;
    if (!pinned || fits || !field || document.activeElement !== field) return;
    field.style.scrollMarginBottom = `${liftNow.current}px`;
    field.scrollIntoView({ block: 'nearest' });
  }, [pinned, fits]);

  // Grow with the content up to the limit set in CSS (max-height), then scroll.
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const submit = () => { if (!loading && !disabled && value.trim()) onSubmit(value); };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
  };

  return (
    <div ref={bar} className={[styles.bar, variant === 'default' ? styles.card : '', stuck ? styles.pinned : '', stuck && lift === 0 ? styles.pinnedFree : ''].filter(Boolean).join(' ')} {...(pinned ? { style: { bottom: lift, marginBlockEnd: lift } } : {})} {...(stuck ? { 'data-syn-sticky': 'bottom' } : {})}>
      {aboveContent ? <div className={styles.above}>{aboveContent}</div> : null}
      <div className={styles.row}>
        <textarea
          ref={own}
          className={styles.field}
          rows={1}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={hint ? hintId : undefined}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {loading ? (
          <Button variant="primary" icon="stop" aria-label="Stop answering" onClick={onStop} />
        ) : (
          <Button variant="primary" icon="send" aria-label="Send question" disabled={disabled || !value.trim()} onClick={submit} />
        )}
      </div>
      {hint ? <p id={hintId} className={styles.hint}>{hint}</p> : null}
      {belowContent}
      <span className={controls.srOnly} role="status" aria-live="polite">{loading ? 'Answering' : ''}</span>
    </div>
  );
}
