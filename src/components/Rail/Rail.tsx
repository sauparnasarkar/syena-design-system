import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useShortScreen } from '../../hooks/useShortScreen';
import { Icon } from '../Icon/Icon';
import { ProductMark, type ProductMarkSource } from '../ProductMark/ProductMark';
import { useShell } from '../AppShell/ShellContext';
import { SidebarNav, type SidebarNavProps } from '../SidebarNav/SidebarNav';
import styles from './Rail.module.css';

export type RailSlot = ReactNode | ((collapsed: boolean) => ReactNode);

export interface RailProps extends Pick<SidebarNavProps, 'groups' | 'footerItems' | 'current' | 'onItemClick'> {
  /** The app's product mark. Required: the design system ships none. */
  logo: ProductMarkSource;
  /** The product name written beside the mark when the rail is expanded. */
  productName?: string;
  /** Where the mark and name lead, usually the start page. The mark becomes a link; when the rail is collapsed the mark's name, in full, is its accessible name and shows as a tooltip, so the written `productName` may be shorter on hover and keyboard focus. */
  brandHref?: string;
  /** Called when the brand link is activated, for an app that navigates without a page load. It also closes the drawer. */
  onBrandClick?: (event: MouseEvent) => void;
  /** An optional slot above the mark, empty by default, for a switcher between related products. A function is told whether the rail is collapsed, so it can show a mark only. */
  productSwitcher?: RailSlot;
  /** A persistent action below the mark and above the destinations, for example the entry to an assistant. A function is told whether the rail is collapsed, so it can show an icon only. */
  actions?: RailSlot;
  /** Utilities at the foot, above the collapse control, for example a theme switch. They are in the drawer too. */
  utilities?: RailSlot;
  /** In the drawer, put the utilities under the destinations, in the part that scrolls, instead of pinned at the foot. For utilities too tall to stay in view, such as a settings form. Has no effect outside the drawer. */
  utilitiesScroll?: boolean;
  /** The rail's own state, expanded or collapsed. On a short, narrow screen (a phone turned sideways) the rail is always narrow, and opening it lays it over the content for as long as it is wanted; this state is neither read nor changed there, so it is as it was when the screen is no longer short. */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  ariaLabel?: string;
}

export function Rail({ logo, productName, brandHref, onBrandClick, productSwitcher, actions, utilities, utilitiesScroll = false, groups, footerItems, current, onItemClick, collapsed, defaultCollapsed = false, onCollapsedChange, ariaLabel = 'Primary' }: RailProps) {
  const shell = useShell();
  const short = useShortScreen();
  const [own, setOwn] = useState(defaultCollapsed);
  // On a short screen: whether the rail is opened over the content. Not the rail's own state.
  const [opened, setOpened] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const actionsBox = useRef<HTMLDivElement>(null);
  // In the drawer the rail is always expanded and has no collapse control.
  const drawer = shell?.compact === true;
  const narrow = short && !drawer;
  const overlaid = narrow && opened;
  const isCollapsed = drawer ? false : narrow ? !opened : (collapsed ?? own);
  const toggle = () => {
    if (narrow) { setOpened(!opened); return; }
    const next = !isCollapsed;
    setOwn(next);
    onCollapsedChange?.(next);
  };
  // Closing the opened rail. Unless the person tapped the content (which has its own idea of focus), focus goes to the toggle: where a
  // click does not focus a button (Safari), focus is not inside the rail to be seen as leaving it.
  const close = (refocus = true) => {
    if (refocus) toggleButton.current?.focus();
    setOpened(false);
  };
  // Leaving the short screen puts the rail back as it was (nothing was changed), so it is not still opened when the screen is short again.
  const [wasNarrow, setWasNarrow] = useState(narrow);
  if (wasNarrow !== narrow) {
    setWasNarrow(narrow);
    if (!narrow) setOpened(false);
  }
  useEffect(() => {
    if (!overlaid) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    // A press inside a popover opened from the rail (its panel is in a portal, outside the nav) is not a press outside the rail.
    const ownedPopover = (target: EventTarget | null) => {
      const panel = (target as Element | null)?.closest?.('[data-syn-popover]');
      return panel ? Boolean(panel.id && nav.current?.querySelector(`[aria-controls="${panel.id}"]`)) : false;
    };
    const onPointer = (event: PointerEvent) => { if (!nav.current?.contains(event.target as Node) && !ownedPopover(event.target)) close(false); };
    // A tap on the rail's action (which the app defines) closes it too, as a destination does.
    const onClick = (event: Event) => { if (actionsBox.current?.contains(event.target as Node)) close(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('click', onClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('click', onClick); };
  }, [overlaid]);
  const brandBody = (
    <>
      <ProductMark mark={logo} decorative={(!!productName && !isCollapsed) || (!!brandHref && isCollapsed)} />
      {productName && !isCollapsed ? <span className={styles.name}>{productName}</span> : null}
    </>
  );
  return (
    <nav ref={nav} aria-label={ariaLabel} className={[styles.rail, isCollapsed ? styles.collapsed : styles.expanded, narrow ? styles.short : '', overlaid ? styles.overlaid : ''].join(' ')}>
      {productSwitcher ? <div className={styles.switcher}>{typeof productSwitcher === 'function' ? productSwitcher(isCollapsed) : productSwitcher}</div> : null}
      <div className={styles.brand}>
        {brandHref ? (
          <a
            href={brandHref}
            className={styles.brandLink}
            // Collapsed, the name is written nowhere, so the link carries it.
            aria-label={isCollapsed ? logo.name : undefined}
            onClick={(event) => { onBrandClick?.(event); if (drawer) shell?.setNavigationOpen(false); if (overlaid) close(); }}
          >
            {brandBody}
            {isCollapsed ? <span className={styles.tip} aria-hidden="true">{logo.name}</span> : null}
          </a>
        ) : brandBody}
      </div>
      {actions ? <div ref={actionsBox} className={styles.actions}>{typeof actions === 'function' ? actions(isCollapsed) : actions}</div> : null}
      {/* In the drawer only the destinations scroll, so the utilities stay in view; a collapsed rail needs its tooltips to overflow. */}
      <div className={drawer ? styles.destinations : styles.destinationsFree}>
        <SidebarNav groups={groups} footerItems={footerItems} current={current} collapsed={isCollapsed} onItemClick={(item, event) => { onItemClick?.(item, event); if (drawer) shell?.setNavigationOpen(false); if (overlaid) close(); }} />
        {drawer && utilitiesScroll && utilities ? <div className={styles.scrolledUtilities}>{typeof utilities === 'function' ? utilities(isCollapsed) : utilities}</div> : null}
      </div>
      <div className={styles.foot}>
        {utilities && !(drawer && utilitiesScroll) ? <div className={styles.utilities}>{typeof utilities === 'function' ? utilities(isCollapsed) : utilities}</div> : null}
        {drawer ? null : (
          <button ref={toggleButton} type="button" className={styles.toggle} aria-expanded={!isCollapsed} aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={toggle}>
            <Icon name="collapse" className={isCollapsed ? styles.turned : undefined} />
            {isCollapsed ? null : <span>Collapse</span>}
          </button>
        )}
      </div>
    </nav>
  );
}
