import { useEffect, useId, useRef } from 'react';
import { Icon } from '../Icon/Icon';
import styles from './Checkbox.module.css';

export interface CheckboxProps {
  checked: boolean;
  /** Called with the box's new state. Activating a box in the mixed state reports `true`. */
  onChange: (checked: boolean) => void;
  /** The choice's name. Required. */
  label: string;
  /** A line under the label that says more about the choice. */
  description?: string;
  /** Some, but not all, of what the box stands for is chosen. It is shown and announced as mixed, whatever `checked` is. */
  indeterminate?: boolean;
  disabled?: boolean;
}

/** One choice in a list of choices, ticked or not. Use a `Toggle` for a setting that takes effect at once. */
export function Checkbox({ checked, onChange, label, description, indeterminate = false, disabled = false }: CheckboxProps) {
  const descriptionId = useId();
  const input = useRef<HTMLInputElement>(null);
  // Mixed is a property of the element, not an attribute: it is what assistive technology reads. Activating a box clears it in the element, so it is
  // set again after every render, and again right after the page has been told (a page that keeps the same props does not render).
  useEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate;
  });
  return (
    <label className={[styles.checkbox, disabled ? styles.disabled : ''].filter(Boolean).join(' ')}>
      <input
        ref={input}
        type="checkbox"
        className={styles.input}
        checked={checked}
        disabled={disabled}
        aria-describedby={description ? descriptionId : undefined}
        onChange={(event) => {
          const box = event.target;
          // Activating a box clears the mixed state in the element. It is restored before the page is told, so a page that keeps its props still shows it and a page
          // that updates at once (a synchronous commit) can set its new state over it.
          box.indeterminate = indeterminate;
          // Activating a mixed box chooses everything it stands for, whatever `checked` says.
          onChange(indeterminate ? true : box.checked);
        }}
      />
      <span className={styles.box} aria-hidden="true">
        {indeterminate ? <span className={styles.dash} /> : checked ? <Icon name="check" size="small" /> : null}
      </span>
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {/* Inside the label so that it is part of the target, and hidden from the name so that it is read once, as the description. */}
        {description ? <span id={descriptionId} aria-hidden="true" className={styles.description}>{description}</span> : null}
      </span>
    </label>
  );
}
