import type { ReactNode } from 'react';
import styles from './ProductMark.module.css';

/**
 * A product mark is supplied by the consuming app: the design system ships no brand assets.
 * Either an image source or an SVG node, always with an accessible name. There is no default.
 */
export type ProductMarkSource =
  | { src: string; name: string; node?: never }
  | { node: ReactNode; name: string; src?: never };

export function ProductMark({ mark, className, decorative }: { mark: ProductMarkSource; className?: string; decorative?: boolean }) {
  const classes = [styles.mark, className ?? ''].filter(Boolean).join(' ');
  // Where the product's name is written beside the mark (or names the link that holds it), the mark adds nothing to read: it is decorative, with an empty alt.
  if ('src' in mark && mark.src) return <img className={classes} src={mark.src} alt={decorative ? '' : mark.name} />;
  return decorative ? <span className={classes} aria-hidden="true">{mark.node}</span> : <span className={classes} role="img" aria-label={mark.name}>{mark.node}</span>;
}
