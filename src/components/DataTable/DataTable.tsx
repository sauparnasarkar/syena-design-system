import type { ColDef, GridApi, ICellRendererParams, IHeaderParams } from 'ag-grid-community';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { gridRowHeight, type GridDensity } from '../../grid/params';
import { numericColumn, ThemedGrid } from '../../grid/ThemedGrid';
import { ValuesFilter } from '../../grid/ValuesFilter';
import { neutraliseCsvCell } from '../../lib/csv';
import { distinctWords, pairAdjuster, widestWidth } from '../../lib/widestText';
import { formatFigure } from '../Figure/Figure';
import { useWidth } from '../../hooks/useWidth';
import { useResolvedTokens } from '../../theme/SynThemeProvider';
import { toPx } from '../../theme/lengths';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import styles from './DataTable.module.css';

export interface DataTableColumn<Row> {
  key: keyof Row & string;
  header: string;
  /** Written after the header, once, instead of in every cell. */
  unit?: string;
  /** Right-aligned in the figure face, header included. When left out, a column whose values are all numbers is numeric. */
  numeric?: boolean;
  /** Stays in view when the table scrolls sideways. The first column is pinned by default. */
  pinned?: boolean;
  sortable?: boolean;
  /** Opts this one column out of the table's filters when the table has them (`filterable` on the table). */
  filterable?: boolean;
  /** Gives this column a checklist of its distinct values, with a search, in place of the text or number filter: for a column of repeated words. It needs `filterable` on the table. */
  valuesFilter?: boolean;
  /** How a cell is written; a number by default is written with thousands separators, a true minus and `decimals`. */
  format?: (value: unknown, row: Row) => string;
  /** The decimals every number in a numeric column is written with. By default the most any value in the column has, so the column lines up. */
  decimals?: number;
  /** The widest a text column starts, in pixels, including its padding; `'none'` lifts the limit. By default a text column starts no wider than 40 characters of its text. The reader can widen it by dragging its edge. */
  maxWidth?: number | 'none';
  /** What this text column does with a value wider than its starting width, when the table's `overflow` is not what it wants. */
  overflow?: 'truncate' | 'wrap';
}

export interface DataTableProps<Row> {
  columns: DataTableColumn<Row>[];
  rows: Row[];
  /** What the table holds and the period. Shown above the table, outside the scrolling area, and names it. */
  caption: string;
  /** More rows than this scroll inside a fixed-height grid; fewer fit the grid to its rows. */
  maxVisibleRows?: number;
  loading?: boolean;
  /** `compact` shortens the header and every row to the text's line height plus one step of space, for a long list read down; `comfortable` (the default) is the control height. */
  density?: GridDensity;
  /** Why there is nothing to show; offer the way out with `emptyAction`. */
  emptyMessage?: string;
  emptyAction?: { label: string; onClick: () => void };
  onRowSelected?: (row: Row) => void;
  /** Adds a "Download CSV" button above the table and names the file (`.csv` is added). It exports the rows as the table shows them: its current sort and filters, each cell as written (its `format`), the header and unit as the first line. Nothing is sent anywhere. A cell that a spreadsheet would run as a formula is neutralised. Left out, there is no button. */
  exportFileName?: string;
  /** Puts a filter button in each column header: a number filter on a numeric column, a text filter on the rest, matched against the text the cell shows. A column opts out with `filterable: false`. Left out, there are no filters. */
  filterable?: boolean;
  /** Called when the filters change or the rows do, with whether any filter is applied and how many rows are shown out of how many are loaded; `clear` removes every filter. A page that wants to say what a filter does not reach draws that itself. */
  onFilterChange?: (info: DataTableFilterInfo) => void;
  /** What a text column does with a value wider than its starting width: `truncate` (the default) ends it with an ellipsis on one line, and rows stay one height; `wrap` wraps it at spaces and the row grows. A column can say otherwise with its own `overflow`. */
  overflow?: 'truncate' | 'wrap';
}

export interface DataTableFilterInfo {
  /** Whether any column filter is applied. */
  active: boolean;
  /** Rows shown after the filters. */
  shown: number;
  /** Rows the table was given. */
  loaded: number;
  /** Removes every filter. */
  clear: () => void;
}

const tokenNames = ['layout-border-hairline', 'space-1', 'space-2', 'space-4', 'space-8', 'icon-small', 'layout-control-height', 'family-ui', 'family-figure', 'type-text-sm-size', 'type-text-sm-line'] as const;

let ruler: CanvasRenderingContext2D | null = null;
const textWidth = (text: string, font: string) => {
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return text.length * 8;
  ruler.font = font;
  return Math.ceil(ruler.measureText(text).width);
};

/**
 * The widths of some strings as the cells draw them, found by laying them out in a hidden element with the cells' own font settings. The canvas ruler cannot apply a
 * face's font features, and figures are drawn with tabular digits, whose kerning against their neighbours differs from proportional ones. One layout for a batch.
 */
const laidOutWidths = (host: HTMLElement, texts: string[], css: string): number[] => {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `position:absolute;inset-inline-start:0;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;${css}`;
  for (const text of texts) {
    const part = document.createElement('span');
    part.style.display = 'block';
    part.style.inlineSize = 'max-content';
    part.textContent = text;
    box.append(part);
  }
  host.append(box);
  // A host with no layout (a test with no browser) measures nothing: fall back to the canvas ruler's own stand-in.
  // The layout width, not the bounding box's: an ancestor's transform (a scaled panel) would scale the latter, and a column is sized in layout pixels. It is a whole number, rounded to the nearest, so one more.
  const widths = Array.from(box.children, (part, i) => ((part as HTMLElement).offsetWidth + 1) || texts[i].length * 8);
  box.remove();
  return widths;
};

/** The kerning the canvas applies to each pair of neighbouring characters in a face (see `pairAdjuster`). */
const pairAdjustIn = (font: string) => pairAdjuster(advanceIn(font), (pair) => {
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return pair.length * 8;
  ruler.font = font;
  return ruler.measureText(pair).width;
});

/** Each character's own width in a face, measured once, unrounded: what a column's plain strings are ranked by (see `widestCandidates`). */
const advances = new Map<string, Map<string, number>>();
const advanceIn = (font: string) => {
  let known = advances.get(font);
  if (!known) { known = new Map(); advances.set(font, known); }
  const table = known;
  // ASCII characters, nearly all of a wide table's, are kept in a flat table (unknown until measured): a lookup is an array read.
  const ascii = new Float64Array(128).fill(Number.NaN);
  const measure = (character: string) => {
    ruler ??= document.createElement('canvas').getContext('2d');
    if (!ruler) return 8;
    ruler.font = font;
    return ruler.measureText(character).width;
  };
  return (character: string) => {
    const code = character.length === 1 ? character.charCodeAt(0) : 128;
    if (code < 128) {
      const width = ascii[code];
      return width === width ? width : (ascii[code] = measure(character));
    }
    let width = table.get(character);
    if (width === undefined) { width = measure(character); table.set(character, width); }
    return width;
  };
};

/** The button that opens a column's filter. It is named for its column, says when the column is filtered, and shows it with a mark on the glyph as well as in words. */
function FilterButton({ api, column, name, onOpen }: Pick<IHeaderParams, 'api' | 'column'> & { name: string; onOpen?: (columnId: string) => void }) {
  const [active, setActive] = useState(column.isFilterActive());
  useEffect(() => {
    const listener = () => setActive(column.isFilterActive());
    column.addEventListener('filterChanged', listener);
    return () => column.removeEventListener('filterChanged', listener);
  }, [column]);
  return (
    <button
      type="button"
      className={[styles.filterButton, active ? styles.filtered : ''].join(' ')}
      aria-label={active ? `Filter ${name}, filtered` : `Filter ${name}`}
      aria-haspopup="dialog"
      data-syn-filter-column={column.getColId()}
      onClick={(event) => { event.stopPropagation(); onOpen?.(column.getColId()); api.showColumnFilter(column); }}
    >
      <Icon name="filter" size="small" />
    </button>
  );
}

/**
 * The edge of a column held to its limit, for the keyboard: the grid's own edge resizes by pointer and by touch drag, and this one by the arrow keys (a step, or five with Shift), Home (the narrowest the column
 * goes) and End or Enter (as wide as its longest value). It is a separator a reader can focus, with a focus ring, and it has the 24 px target of any control; it does not take the pointer, which the grid's edge has.
 */
function ResizeEdge({ api, column, name, floor, fit, step }: Pick<IHeaderParams, 'api' | 'column'> & { name: string; floor: number; fit: number; step: number }) {
  const [width, setWidth] = useState(Math.round(column.getActualWidth()));
  useEffect(() => {
    const listener = () => setWidth(Math.round(column.getActualWidth()));
    column.addEventListener('widthChanged', listener);
    listener();
    return () => column.removeEventListener('widthChanged', listener);
  }, [column]);
  const set = (next: number, widening = false) => {
    // Widening never narrows: a column already wider than the longest value (the grid's own sizing, or a drag) is left where it is. Narrowing moves from where the column is, a step at a time.
    const target = widening ? Math.max(width, Math.min(fit, next)) : Math.max(floor, next);
    api.setColumnWidths([{ key: column.getColId(), newWidth: Math.round(target) }]);
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const by = event.shiftKey ? step * 5 : step;
    const keys: Record<string, number> = { ArrowRight: by, ArrowLeft: -by };
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    if (event.key in keys) { const delta = rtl ? -keys[event.key] : keys[event.key]; set(width + delta, delta > 0); }
    else if (event.key === 'Home') set(floor);
    else if (event.key === 'End' || event.key === 'Enter') set(fit);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      tabIndex={0}
      aria-label={`Resize ${name}`}
      aria-valuemin={Math.round(floor)}
      aria-valuemax={Math.round(fit)}
      aria-valuenow={width}
      className={styles.resizeEdge}
      onKeyDown={onKeyDown}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

/** A column header: its name, which wraps at spaces, and the unit on its own smaller line, as in `Table`; the filter button when the column has a filter. */
function ColumnHeader({ displayName, unit, numeric, filterable, onOpenFilter, resizeEdge, column, api, progressSort }: IHeaderParams & { unit?: string; numeric?: boolean; filterable?: boolean; onOpenFilter?: (columnId: string) => void; resizeEdge?: { floor: number; fit: number; step: number } }) {
  const [sort, setSort] = useState(column.getSort() ?? null);
  useEffect(() => {
    const listener = () => setSort(column.getSort() ?? null);
    column.addEventListener('sortChanged', listener);
    return () => column.removeEventListener('sortChanged', listener);
  }, [column]);
  return (
    <div role="presentation" className={[styles.header, numeric ? styles.numeric : ''].join(' ')} onClick={(event) => progressSort(event.shiftKey)}>
      <span className={styles.headerText} data-syn-part="header-text">
        {/* The filter button follows the name in its line of text, so it takes room only where the name's last line leaves some. */}
        <span className={filterable ? styles.nameLine : undefined}>
          <span data-syn-part="name">{displayName}</span>
          {filterable ? <FilterButton api={api} column={column} name={displayName} onOpen={onOpenFilter} /> : null}
        </span>
        {unit ? <span className={styles.unit} data-syn-part="unit">{unit}</span> : null}
      </span>
      {sort ? <Icon name={sort === 'asc' ? 'up' : 'down'} size="small" /> : null}
      {resizeEdge ? <ResizeEdge api={api} column={column} name={displayName} {...resizeEdge} /> : null}
    </div>
  );
}

/** A label that wraps: at spaces only, so no word is ever split. */
function WrappedLabel({ valueFormatted, value }: ICellRendererParams) {
  return <span className={styles.label}>{String(valueFormatted ?? value ?? '')}</span>;
}

/** Text a column wraps on request: at spaces, and inside a word only where one word (an identifier) is wider than the column. */
function WrappedText({ valueFormatted, value }: ICellRendererParams) {
  return <span className={styles.text}>{String(valueFormatted ?? value ?? '')}</span>;
}

/** The digits after the point in a number as it is written, with the noise of binary arithmetic (0.1 + 0.2) rounded away. */
const fractionDigits = (value: number) => {
  const text = String(Number(value.toPrecision(12)));
  const [mantissa, exponent] = text.split('e');
  return Math.max(0, (mantissa.split('.')[1] ?? '').length - Number(exponent ?? 0));
};

const cellText = <Row extends object>(col: DataTableColumn<Row>, row: Row) => {
  const value = (row as Record<string, unknown>)[col.key];
  if (col.format) return col.format(value, row);
  return col.numeric && typeof value === 'number' ? formatFigure(value, { decimals: col.decimals }) : String(value ?? '');
};

/**
 * A sortable, scrollable data grid. The first column is pinned and sized to its content, capped so at
 * least two number columns show beside it; the others take their content width and share the rest, so
 * the last column meets the right edge. Numbers and their headers are right-aligned in the figure face.
 */
export function DataTable<Row extends object>({ columns: given, rows, caption, maxVisibleRows = 10, loading, density = 'comfortable', emptyMessage = 'Nothing to show.', emptyAction, onRowSelected, exportFileName, filterable = false, onFilterChange, overflow = 'truncate' }: DataTableProps<Row>) {
  // A column that does not say whether it is numeric is, when every value in it that is there is a number. A numeric column
  // that does not say its decimals is written to the most any value in it has, so the figures line up down the column.
  const columns = useMemo(() => given.map((col) => {
    const values = rows.map((r) => (r as Record<string, unknown>)[col.key]).filter((v) => v !== null && v !== undefined && v !== '');
    const numeric = col.numeric ?? (values.length > 0 && values.every((v) => typeof v === 'number'));
    const decimals = col.decimals ?? (numeric ? Math.max(0, ...values.filter((v): v is number => typeof v === 'number').map(fractionDigits)) : undefined);
    return { ...col, numeric, decimals };
  }), [given, rows]);
  const captionId = useId();
  // A column's filter is drawn in a host of its own, fixed over the viewport so that a short table does not clip it. The host stays inside the table's own element, so a table in a dialog keeps its filter
  // inside the dialog (not made inert with the page behind it), and nothing is created outside the table.
  const [popupHost, setPopupHost] = useState<HTMLElement | null>(null);
  // The button that opened the filter now showing, so that closing it with Escape puts focus back there.
  // It is found again by its column when needed: a filter that changed what is shown can redraw the header, and the button that opened it with it.
  const filterOpener = useRef<string | null>(null);
  const rememberOpener = useCallback((columnId: string) => { filterOpener.current = columnId; }, []);
  const t = useResolvedTokens(tokenNames);
  const [wrap, width] = useWidth<HTMLDivElement>();
  // The table's own element, which the column widths are laid out in (see `laidOutWidths`); a ref cannot be read while rendering.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(wrap.current), [wrap]);
  // Puts focus back on the button that opened the filter, now and once more after the grid has finished closing it (it moves focus to the header cell).
  const returnFocus = useCallback(() => {
    // Found by comparing the attribute and not by a selector built from the key: a column key can hold any character, and the grid writes it into its own attributes escaped.
    const back = () => [...(wrap.current?.querySelectorAll<HTMLElement>('button[data-syn-filter-column]') ?? [])].find((button) => button.dataset.synFilterColumn === filterOpener.current)?.focus();
    back();
    requestAnimationFrame(back);
  }, [wrap]);
  // Widths are measured with the faces the grid draws in, so wait until they are loaded.
  const [fontsReady, setFontsReady] = useState(false);
  const faces = t ? [`400 ${t['type-text-sm-size']} ${t['family-ui']}`, `600 ${t['type-text-sm-size']} ${t['family-ui']}`, `500 ${t['type-text-sm-size']} ${t['family-figure']}`] : [];
  const faceKey = faces.join('|');
  useEffect(() => {
    if (!faceKey) return;
    let live = true;
    void Promise.all(faceKey.split('|').map((f) => document.fonts.load(f, '0123456789 Aa'))).then(() => document.fonts.ready).then(() => { if (live) setFontsReady(true); });
    return () => { live = false; };
  }, [faceKey]);

  const columnDefs = useMemo<{ defs: ColDef<Row>[]; scrolls: boolean } | null>(() => {
    if (!t || width === 0 || !fontsReady) return null;
    const pad = 2 * toPx(t['space-4']);
    const sortIcon = toPx(t['icon-small']) + toPx(t['space-2']);
    // A filter button sits beside the name and the sort mark: its glyph, its padding on both sides and the gap before it.
    const filterButton = toPx(t['icon-small']) + 2 * toPx(t['space-1']) + toPx(t['space-2']);
    const size = toPx(t['type-text-sm-size']);
    const ui = `${size}px ${t['family-ui']}`;
    const figure = `500 ${size}px ${t['family-figure']}`;
    const minPx = toPx(t['space-8']);
    // A label that wraps is as tall as its lines, its padding and the two borders of its cell, so that one line of it fills a row exactly like the cells beside it: the
    // row's height, less the borders, less the line, shared above and below (a fixed padding made every row of a compact table, or of any table, taller than the others).
    const labelPadding = (gridRowHeight(t, toPx, density) - 2 * toPx(t['layout-border-hairline']) - toPx(t['type-text-sm-line'])) / 2;
    // A little slack, since the ruler and the grid round glyph advances differently.
    const slack = (n: number) => Math.ceil(n * 1.03) + pad + 2;
    // A text column starts no wider than 40 characters of its text, each as wide as the figure face's widest digit: a length that follows the text size, not a table of sizes.
    const figureAdvance = advanceIn(figure);
    const widestDigit = Math.max(...[...'0123456789'].map(figureAdvance));
    const startWidth = slack(40 * widestDigit);
    const wrapsOver = (col: DataTableColumn<Row>) => (col.overflow ?? overflow) === 'wrap';
    const longestWord = (texts: string[], font: string) => Math.max(0, ...texts.flatMap((x) => x.split(/\s+/)).map((w) => textWidth(w, font)));
    // A column's width is measured from the strings that can be its widest, not from every cell: the time taken would grow with the rows. The headers are few and all measured.
    const headerFont = `600 ${ui}`;
    const info = columns.map((col) => {
      const texts = rows.map((row) => cellText(col, row));
      const cellFont = col.numeric ? figure : ui;
      // Whole text: the widest cell. Never narrower than the longest word anywhere in the column, header included.
      // The strings that can be the widest are found by their characters' real widths, whatever a column's `format` writes (a numeric column can be written as words), and
      // measured whole. Figures are drawn with tabular digits (every digit as wide as the widest), which the canvas does not apply: they are ranked with each digit as the
      // widest digit and measured by laying them out with the cells' own font settings.
      let widthOf = advanceIn(cellFont);
      const pairAdjust = pairAdjustIn(cellFont);
      let measure = (batch: string[]) => batch.map((x) => textWidth(x, cellFont));
      if (col.numeric) {
        const proportional = widthOf;
        const digit = [...'0123456789'].reduce((widestSoFar, d) => (proportional(d) > proportional(widestSoFar) ? d : widestSoFar), '0');
        const digitWidth = proportional(digit);
        widthOf = (character) => (character.length === 1 && character >= '0' && character <= '9' ? digitWidth : proportional(character));
        if (host) measure = (batch) => laidOutWidths(host, batch, `font-family:var(--syn-family-figure);font-size:${size}px;font-weight:500;font-feature-settings:var(--syn-figure-feature-settings);`);
      }
      const whole = widestWidth(texts, { widthOf, pairAdjust, measure });
      // A column with a filter keeps the room its header had without one, so the button does not make the name wrap a line further.
      const reserve = filterable && col.filterable !== false ? filterButton : 0;
      // A column with no space in any cell has one word for each cell: the words are the cells, already measured.
      const cellWord = texts.some((text) => /\s/.test(text)) ? widestWidth(distinctWords(texts), { widthOf, pairAdjust, measure }) : whole;
      const headerWord = longestWord([col.header, col.unit ?? ''], headerFont) + sortIcon + reserve;
      const word = Math.max(cellWord, headerWord);
            // Wide cells set the width: the button's room is added to theirs, so the header keeps the room it had without a filter.
      const natural = slack(Math.max(whole + reserve, word));
      // A text column starts no wider than its limit. What it holds beyond that is cut (or wraps, inside a word too when it is one word, such as an identifier); its header's longest word is never cut.
      const limit = col.numeric || col.maxWidth === 'none' ? Number.POSITIVE_INFINITY : (col.maxWidth ?? startWidth);
      const headerFloor = slack(headerWord);
      return { whole: Math.max(Math.min(natural, limit), headerFloor), natural, word: slack(word), floor: Math.max(headerFloor, Math.min(slack(cellWord), limit)) };
    });
    const isPinned = columns.map((col, i) => col.pinned ?? i === 0);
    const free = info.filter((_, i) => !isPinned[i]);
    // Beside the pinned column the first two others are shown if they fit; if they cannot, one is shown and the rest scroll.
    const room = width - (free[0]?.whole ?? 0) - (free[1]?.whole ?? 0) - toPx(t['space-2']);
    let total = 0;
    const defs = columns.map((col, i) => {
      const base = {
        field: col.key as never,
        headerName: col.header,
        headerComponent: ColumnHeader,
        // The header is as tall as its tallest name once it wraps, and no shorter than a row.
        autoHeaderHeight: true,
        headerComponentParams: {
          unit: col.unit, numeric: !!col.numeric, filterable: filterable && col.filterable !== false, onOpenFilter: rememberOpener,
          // A column held to its limit has an edge a reader can move from the keyboard too: no narrower than its floor, and as wide as its longest value at the most.
          ...(info[i].natural > info[i].whole ? { resizeEdge: { floor: Math.max(minPx, info[i].floor), fit: info[i].natural, step: toPx(t['space-4']) } } : {}),
        },
        sortable: col.sortable ?? true,
        // A filter matches what the cell shows: a number by its value, anything else by its text.
        // Keys pressed on a filter button or a resize edge are its own (Enter opens the filter, the arrows move the edge, Tab moves on, Escape goes on to a dialog), and Tab on a header that has
        // one moves into it: the grid's header navigation leaves both alone, so they are reachable from the keyboard and not only by a click.
        ...((filterable && col.filterable !== false) || info[i].natural > info[i].whole
          ? {
              suppressHeaderKeyboardEvent: ({ event }: { event: KeyboardEvent }) => {
                const target = event.target;
                if (!(target instanceof HTMLElement)) return false;
                return target.closest('button, [role="separator"]') !== null || (event.key === 'Tab' && target.classList.contains('ag-header-cell') && target.querySelector('button, [role="separator"]') !== null);
              },
            }
          : {}),
        ...(filterable && col.filterable !== false
          ? {
              ...(col.valuesFilter
                ? { filter: ValuesFilter, filterParams: { cellText: (row: Row) => cellText(col, row), label: col.header } }
                // Up to five conditions, joined as the reader chooses.
                : { filter: col.numeric ? 'agNumberColumnFilter' : 'agTextColumnFilter', filterParams: { maxNumConditions: 5 }, ...(col.numeric ? {} : { filterValueGetter: (p: { data?: Row }) => cellText(col, p.data as Row) }) }) }
          : { filter: false }),
        ...(col.numeric ? numericColumn<Row>() : {}),
        valueFormatter: (p) => cellText(col, p.data as Row),
      } satisfies ColDef<Row>;
      if (isPinned[i]) {
        // The label column is as wide as its text up to what leaves room for two number columns, and never
        // narrower than its longest word. A label that does not fit wraps at spaces, never inside a word.
        const w = Math.max(Math.max(minPx, info[i].floor), Math.min(info[i].whole, room));
        total += w;
        // The label wraps where the room cannot hold it, and where it is wider than its limit when the column says it wraps.
        const byLimit = wrapsOver(col);
        const wraps = w < info[i].whole || wrapsOver(col);
        return {
          ...base, pinned: 'left' as const, width: w,
          ...(wraps ? { wrapText: true, autoHeight: true, cellRenderer: byLimit ? WrappedText : WrappedLabel, cellStyle: { lineHeight: 'var(--syn-type-text-sm-line)', paddingBlock: labelPadding } } : {}),
        };
      }
      const min = Math.max(minPx, info[i].floor);
      total += info[i].whole;
      // A text column that wraps, and has a value wider than its starting width, is as tall as its tallest value; every other column stays one line (a value wider than the column ends with an ellipsis).
      // A column that wraps does so whatever its width is now: a reader who narrows it gets taller rows, not cut values.
      const wraps = !col.numeric && wrapsOver(col);
      return {
        ...base, flex: info[i].whole, minWidth: min,
        ...(wraps ? { wrapText: true, autoHeight: true, cellRenderer: WrappedText, cellStyle: { lineHeight: 'var(--syn-type-text-sm-line)', paddingBlock: labelPadding } } : {}),
      };
    });
    return { defs, scrolls: total > width };
  }, [columns, rows, t, width, fontsReady, filterable, rememberOpener, host, density, overflow]);

  // Row heights follow the wrapped labels, so they are measured again whenever the columns change width,
  // the rows change, or a face finishes loading; the grid then re-fits its height to the new rows.
  const [api, setApi] = useState<GridApi<Row> | null>(null);
  // Whether the columns, as the reader has since widened them, need more than the room: the table then says so and scrolls, as one that began too wide does.
  const [widened, setWidened] = useState(false);
  useEffect(() => {
    if (!api || api.isDestroyed()) return undefined;
    const measureScroll = () => {
      const viewport = gridArea.current?.querySelector<HTMLElement>('.ag-body-horizontal-scroll-viewport');
      if (viewport) setWidened(viewport.scrollWidth > viewport.clientWidth + 1);
    };
    const settle = () => { if (!api.isDestroyed()) { api.resetRowHeights(); measureScroll(); } };
    let second = 0;
    const first = requestAnimationFrame(() => { settle(); second = requestAnimationFrame(settle); });
    api.addEventListener('columnResized', settle);
    document.fonts.addEventListener('loadingdone', settle);
    return () => {
      cancelAnimationFrame(first); cancelAnimationFrame(second);
      if (!api.isDestroyed()) api.removeEventListener('columnResized', settle);
      document.fonts.removeEventListener('loadingdone', settle);
    };
  }, [api, columnDefs, rows]);

  // The page is told when the filters or the rows change, and only when what it is told differs: it often builds `rows` afresh on every render, and a callback
  // that set state on every report would never settle.
  const latestOnFilterChange = useRef(onFilterChange);
  useEffect(() => { latestOnFilterChange.current = onFilterChange; });
  const loaded = rows.length;
  const reportsFilters = onFilterChange !== undefined;
  useEffect(() => {
    if (!api || api.isDestroyed() || !reportsFilters) return undefined;
    const clear = () => { if (!api.isDestroyed()) api.setFilterModel(null); };
    let last = '';
    const report = () => {
      if (api.isDestroyed()) return;
      const info = { active: api.isAnyFilterPresent(), shown: api.getDisplayedRowCount(), loaded, clear };
      const key = `${info.active}|${info.shown}|${info.loaded}`;
      if (key === last) return;
      last = key;
      latestOnFilterChange.current?.(info);
    };
    api.addEventListener('filterChanged', report);
    api.addEventListener('modelUpdated', report);
    report();
    return () => { if (!api.isDestroyed()) { api.removeEventListener('filterChanged', report); api.removeEventListener('modelUpdated', report); } };
  }, [api, loaded, reportsFilters]);

  const exportCsv = useCallback(() => {
    if (!api || api.isDestroyed() || !exportFileName) return;
    api.exportDataAsCsv({
      fileName: exportFileName,
      processHeaderCallback: ({ column }) => {
        const def = column.getColDef();
        const unit = (def.headerComponentParams as { unit?: string } | undefined)?.unit;
        // A header is text the page wrote, so it is guarded like a cell.
        return neutraliseCsvCell(unit ? `${def.headerName ?? ''} (${unit})` : (def.headerName ?? ''));
      },
      processCellCallback: ({ value, formatValue }) => neutraliseCsvCell(formatValue(value) ?? value),
    });
  }, [api, exportFileName]);

  // Escape in an open filter closes the filter and goes no further: it must not also close a dialog the table is in. The listener is the host's own and not a React
  // handler, since a filter drawn by React (the values filter) reports its events to the grid's React tree and not to the host. A search field with text clears first.
  useEffect(() => {
    if (!popupHost || !api) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || api.isDestroyed()) return;
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === 'search' && target.value !== '') return;
      event.stopPropagation();
      api.hidePopupMenu();
      returnFocus();
    };
    popupHost.addEventListener('keydown', onKey);
    return () => popupHost.removeEventListener('keydown', onKey);
  }, [popupHost, api, returnFocus]);

  // A value that is cut off is shown whole, for a sighted reader, on hover and on keyboard focus, and on a tap on a touch screen (the first tap shows it and does not open the row; a second tap on the
  // same cell goes on to the row as usual). It is drawn for the eye only: the cell keeps its whole text for a screen reader, since the cut is CSS, so nothing is added to be read twice.
  const [peek, setPeek] = useState<{ text: string; cell: HTMLElement } | null>(null);
  const peekBox = useRef<HTMLDivElement>(null);
  const gridArea = useRef<HTMLDivElement>(null);
  const peeking = useRef<HTMLElement | null>(null);
  // How the peek on show was started: by the pointer, by keyboard focus, or by a tap. Only what started it puts it away, so moving the mouse does not put away the peek of a cell the keyboard is on.
  const peekBy = useRef<'pointer' | 'focus' | 'tap'>('pointer');
  useEffect(() => {
    const area = gridArea.current;
    if (!area) return undefined;
    const cutCell = (target: EventTarget | null) => {
      const cell = target instanceof Element ? target.closest<HTMLElement>('.ag-cell') : null;
      return cell && cell.scrollWidth > cell.clientWidth + 1 ? cell : null;
    };
    const show = (cell: HTMLElement, by: 'pointer' | 'focus' | 'tap') => {
      peeking.current = cell;
      peekBy.current = by;
      setPeek({ text: cell.textContent ?? '', cell });
    };
    const hide = () => { peeking.current = null; setPeek(null); };
    const hideIf = (by: 'pointer' | 'focus' | 'tap') => { if (peeking.current && peekBy.current === by) hide(); };
    // A touch is followed by mouse events and a focus that its tap causes, which are not the reader hovering or tabbing: they must not show the peek before the tap's own click is heard.
    let lastPointer = 'mouse';
    const onPointer = (event: PointerEvent) => { lastPointer = event.pointerType; };
    const onTouch = () => { lastPointer = 'touch'; };
    const onOver = (event: MouseEvent) => { if (lastPointer === 'touch') return; const cell = cutCell(event.target); if (cell) show(cell, 'pointer'); else hideIf('pointer'); };
    const onFocus = (event: FocusEvent) => { if (lastPointer === 'touch') return; const cell = cutCell(event.target); if (cell) show(cell, 'focus'); else hideIf('focus'); };
    // A tap: the peek is shown on the first tap on a cut cell and that tap goes no further; the next tap on the same cell is the reader's tap on the row.
    const onTap = (event: MouseEvent) => {
      // A tap is known by the pointer that went down just before it: some browsers (Safari on a phone) send the click as a plain mouse event, with no pointer type of its own.
      if (lastPointer !== 'touch' && (event as PointerEvent).pointerType !== 'touch') return;
      const cell = cutCell(event.target);
      if (!cell) { hide(); return; }
      // Decided here, not in the state's updater: whether the tap goes on to the row must be known before the event moves on.
      if (peeking.current === cell) { hide(); return; }
      event.stopPropagation();
      event.preventDefault();
      show(cell, 'tap');
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    // Heard on the whole page: a reader who touched the table and then tabs into it from a control outside has used the keyboard.
    // Passive, so Safari never holds scrolling back to wait for it; capture, so it is heard first.
    document.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    document.addEventListener('pointerover', onPointer, true);
    document.addEventListener('pointerdown', onPointer, true);
    const onKeyUsed = () => { lastPointer = 'keyboard'; };
    document.addEventListener('keydown', onKeyUsed, true);
    area.addEventListener('mouseover', onOver);
    const onLeave = () => hideIf('pointer');
    area.addEventListener('mouseleave', onLeave);
    area.addEventListener('focusin', onFocus);
    const onBlur = () => hideIf('focus');
    area.addEventListener('focusout', onBlur);
    area.addEventListener('click', onTap, true);
    area.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('touchstart', onTouch, { capture: true }); document.removeEventListener('pointerover', onPointer, true); document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('keydown', onKeyUsed, true);
      area.removeEventListener('mouseover', onOver); area.removeEventListener('mouseleave', onLeave); area.removeEventListener('focusin', onFocus);
      area.removeEventListener('focusout', onBlur); area.removeEventListener('click', onTap, true); area.removeEventListener('keydown', onKey); 
    };
  }, [columnDefs]);

  // The peek is placed from its own size: under the cell, or over it where that is where it fits, and in from the edge of the view (by the cell's own edges: the grid keeps its left-to-right layout in a right-to-left page).
  const placePeek = useCallback(() => {
    const el = peekBox.current; const cell = peeking.current;
    if (!el || !cell) return;
    const gap = t ? toPx(t['space-1']) : 4;
    const box = cell.getBoundingClientRect();
    const height = el.offsetHeight; const width = el.offsetWidth;
    const below = window.innerHeight - box.bottom - gap; const above = box.top - gap;
    let top = box.bottom + gap;
    if (height > below) top = height <= above ? box.top - gap - height : (below >= above ? window.innerHeight - height : 0);
    const rtl = getComputedStyle(cell).direction === 'rtl';
    const left = rtl ? box.right - width : box.left;
    el.style.top = `${Math.max(0, Math.min(top, window.innerHeight - height))}px`;
    el.style.left = `${Math.max(0, Math.min(left, window.innerWidth - width))}px`;
    el.style.visibility = 'visible';
  }, [t]);
  useLayoutEffect(() => { if (peek) placePeek(); }, [peek, placePeek]);
  // A scroll of the page or of the grid moves the cell from under the peek, which is fixed to the view: the peek follows it, and goes when the cell has left the view.
  useEffect(() => {
    if (!peek) return undefined;
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = peek.cell.getBoundingClientRect();
        // The cell must still be seen: inside the page's view and inside every ancestor that clips it (the grid's scrolling area, a scrolling dialog body). Found from the styles, not from the grid's own class names.
        let region = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
        for (let el = peek.cell.parentElement; el && el !== document.body; el = el.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(el);
          if (overflowX === 'visible' && overflowY === 'visible') continue;
          const r = el.getBoundingClientRect();
          region = { left: overflowX === 'visible' ? region.left : Math.max(region.left, r.left), right: overflowX === 'visible' ? region.right : Math.min(region.right, r.right), top: overflowY === 'visible' ? region.top : Math.max(region.top, r.top), bottom: overflowY === 'visible' ? region.bottom : Math.min(region.bottom, r.bottom) };
        }
        const seen = { left: Math.max(box.left, region.left), right: Math.min(box.right, region.right), top: Math.max(box.top, region.top), bottom: Math.min(box.bottom, region.bottom) };
        const out = !peek.cell.isConnected || seen.right - seen.left < 1 || seen.bottom - seen.top < 1;
        if (out) { peeking.current = null; setPeek(null); return; }
        placePeek();
      });
    };
    document.addEventListener('scroll', follow, true);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('scroll', follow, true); };
  }, [peek, placePeek]);

  const fits = rows.length <= maxVisibleRows;
  const rowHeight = t ? gridRowHeight(t, toPx, density) : 0;
  const empty = (): ReactNode => <div className={styles.empty}>{emptyMessage}</div>;

  return (
    <div ref={wrap} className={styles.wrap}>
      <div className={styles.captionRow}>
        <p id={captionId} className={styles.caption}>{caption}</p>
        {exportFileName ? <Button size="small" icon="download" aria-label={`Download CSV: ${caption}`} disabled={!api} onClick={exportCsv}>Download CSV</Button> : null}
      </div>
      {columnDefs?.scrolls || widened ? <p className={styles.caption}>Scroll sideways to see every column.</p> : null}
      {columnDefs ? (
        <div ref={gridArea} className={styles.gridArea}>
        <ThemedGrid<Row> rowData={rows} columnDefs={columnDefs.defs} suppressHorizontalScroll={!columnDefs.scrolls && !widened} ariaLabelledBy={captionId} ariaLabel={caption} fitRows={fits && rows.length > 0} height={rows.length === 0 ? rowHeight * 5 : rowHeight * (maxVisibleRows + 1)} loading={loading} density={density} onReady={setApi} noRowsOverlayComponent={empty} popupParent={popupHost} onRowSelected={onRowSelected} />
        </div>
      ) : null}
      {peek ? <div ref={peekBox} aria-hidden="true" className={styles.peek}>{peek.text}</div> : null}
      {/* Escape in an open filter closes the filter and goes no further: it must not also close a dialog the table is in. */}
      {filterable ? <div ref={setPopupHost} role="presentation" className={styles.popupHost} /> : null}
      {rows.length === 0 && emptyAction ? <div className={styles.action}><Button size="small" onClick={emptyAction.onClick}>{emptyAction.label}</Button></div> : null}
    </div>
  );
}
