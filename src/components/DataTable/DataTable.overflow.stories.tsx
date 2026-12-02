import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DataTable, type DataTableColumn } from './DataTable';

type Row = { name: string; entity: string; note: string; amount: number };
/** An identifier: one long word, as the exception entities of a table of quality exceptions are. */
const LONG = 'investor_match:opp:U01409PN2010PLC137013:CAPGRP:CATD:AMERICAN_FUNDS_IS_2010_TARGET_DATE_RETIREMENT_INCOME_FUND';
/** A name that is long text: many words, as a filing title that was copied with its description is. */
const SENTENCE = 'Example Power and Fuel Limited - Draft Abridged Prospectus filed under the periodic report with the filer\u2019s own description';
const rows: Row[] = [
  { name: SENTENCE, entity: LONG, note: 'short', amount: 12.5 },
  { name: 'Beta Limited', entity: 'Short entity', note: 'a note', amount: 7 },
  { name: 'Gamma Limited', entity: LONG.replace('2010', '2025'), note: 'second note', amount: 100 },
];
const columns: DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'entity', header: 'Entity' },
  { key: 'note', header: 'Note' },
  { key: 'amount', header: 'Amount', numeric: true },
];

const meta: Meta<typeof DataTable<Row>> = { title: 'Data/DataTable long text', component: DataTable };
export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelectorAll('.ag-row').length).toBeGreaterThan(1), { timeout: 10000 });
const cellsOf = (el: HTMLElement, col: string) => [...el.querySelectorAll<HTMLElement>(`.ag-cell[col-id="${col}"]`)];
const longCell = (el: HTMLElement) => cellsOf(el, 'entity').find((c) => c.textContent === LONG)!;
const longName = (el: HTMLElement) => cellsOf(el, 'name').find((c) => c.textContent === SENTENCE)!;
const rowHeight = (cell: HTMLElement) => Math.round((cell.closest('.ag-row') as HTMLElement).getBoundingClientRect().height);
/** Whether a cell's text is cut: its text is wider than the cell that holds it. */
const cut = (cell: HTMLElement) => cell.scrollWidth > cell.clientWidth + 1;

const Room = ({ children, label }: { children: React.ReactNode; label: string }) => <section aria-label={label} style={{ width: '36rem', padding: 'var(--syn-space-4)' }}>{children}</section>;
/** A column's width: its header's. Columns share the room in proportion to their starting widths, so a column with a limit gets less of it than one without. */
const widthOf = (el: HTMLElement, col: string) => el.querySelector<HTMLElement>(`.ag-header-cell[col-id="${col}"]`)!.getBoundingClientRect().width;
const noLimit = columns.map((c) => (c.key === 'entity' || c.key === 'name' ? { ...c, maxWidth: 'none' as const } : c));

export const ALongTextColumnStartsAtItsLimitAndEndsWithAnEllipsis: Story = {
  render: () => (
    <div>
      <Room label="Cut off"><DataTable<Row> columns={columns} rows={rows} caption="Text beyond the limit is cut off" /></Room>
      <Room label="No limit"><DataTable<Row> columns={noLimit} rows={rows} caption="No limit on the long column" /></Room>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Cut off' });
    const free = within(canvasElement).getByRole('region', { name: 'No limit' });
    await ready(table); await ready(free);
    // Forty characters of text, not the 120 the longest value has: the column the limit holds is much narrower than the one it does not.
    await waitFor(() => expect(widthOf(table, 'entity') + 150).toBeLessThan(widthOf(free, 'entity')));
    const cell = longCell(table);
    // Cut with CSS, so the cell keeps its whole text for a screen reader: nothing is shortened in the text itself.
    await expect(cell.textContent).toBe(LONG);
    await expect(cut(cell)).toBe(true);
    await expect(getComputedStyle(cell).textOverflow).toBe('ellipsis');
    await expect(cut(longCell(free))).toBe(false);
    // A short value is not touched.
    await expect(cut(cellsOf(table, 'entity').find((c) => c.textContent === 'Short entity')!)).toBe(false);
  },
};

export const ATableThatWrapsShowsEveryValueInFullAndItsRowsGrow: Story = {
  render: () => (
    <div>
      <Room label="Wrapped"><DataTable<Row> columns={columns} rows={rows} caption="Text beyond the limit wraps" overflow="wrap" /></Room>
      <Room label="Cut off"><DataTable<Row> columns={columns} rows={rows} caption="Text beyond the limit is cut off" /></Room>
      <Room label="No limit"><DataTable<Row> columns={noLimit} rows={rows} caption="No limit on the long column" /></Room>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Wrapped' });
    const other = within(canvasElement).getByRole('region', { name: 'Cut off' });
    const free = within(canvasElement).getByRole('region', { name: 'No limit' });
    await ready(table); await ready(other); await ready(free);
    // It wraps at the limit, not at the width the longest value would take.
    await waitFor(() => expect(widthOf(table, 'entity') + 150).toBeLessThan(widthOf(free, 'entity')));
    const cell = longCell(table);
    await waitFor(() => expect(cut(cell)).toBe(false));
    await waitFor(() => expect(rowHeight(cell)).toBeGreaterThan(rowHeight(cellsOf(table, 'entity').find((c) => c.textContent === 'Short entity')!)));
    // The same starting width as the table that cuts off: wrapping changes the height, not the width.
    await expect(Math.abs(widthOf(table, 'entity') - widthOf(other, 'entity'))).toBeLessThanOrEqual(2);
  },
};

export const AColumnCanChooseOtherwiseThanItsTableAndLiftItsLimit: Story = {
  render: () => (
    <div>
      <Room label="Column wraps"><DataTable<Row> columns={columns.map((c) => (c.key === 'entity' ? { ...c, overflow: 'wrap' as const } : c))} rows={rows} caption="One column wraps in a table that cuts off" /></Room>
      <Room label="No limit"><DataTable<Row> columns={noLimit} rows={rows} caption="No limit on one column" /></Room>
      <Room label="Limit set"><DataTable<Row> columns={columns.map((c) => (c.key === 'entity' ? { ...c, maxWidth: 240 } : c))} rows={rows} caption="A limit of 240 on one column" /></Room>
      <Room label="Default"><DataTable<Row> columns={columns} rows={rows} caption="The default limit" /></Room>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const wraps = canvas.getByRole('region', { name: 'Column wraps' });
    const none = canvas.getByRole('region', { name: 'No limit' });
    const set = canvas.getByRole('region', { name: 'Limit set' });
    const plain = canvas.getByRole('region', { name: 'Default' });
    await ready(wraps); await ready(none); await ready(set); await ready(plain);
    await waitFor(() => expect(cut(longCell(wraps))).toBe(false));
    await expect(cut(longCell(none))).toBe(false);
    // A limit of 240 is narrower than the default limit, and the value is still cut.
    await waitFor(() => expect(widthOf(set, 'entity') + 40).toBeLessThan(widthOf(plain, 'entity')));
    await expect(cut(longCell(set))).toBe(true);
  },
};

export const FiguresAndShortTextAreLeftAlone: Story = {
  render: () => <Room label="Plain"><DataTable<Row> columns={columns} rows={rows} caption="Only a long text column is limited" /></Room>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Plain' });
    await ready(table);
    await expect(cut(cellsOf(table, 'amount')[0])).toBe(false);
    await expect(cut(cellsOf(table, 'note')[1])).toBe(false);
  },
};

/** What the limit cuts is the cell's text, never the header: a header word wider than the limit keeps its column wide enough to be whole. */
export const TheLimitNeverCutsAHeaderWord: Story = {
  render: () => <Room label="Header"><DataTable<{ id: string; v: number }> columns={[{ key: 'id', header: 'Identifier', maxWidth: 40 }, { key: 'v', header: 'Value', numeric: true }]} rows={[{ id: 'a short value', v: 1 }, { id: 'b', v: 2 }]} caption="A limit narrower than a header word" /></Room>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Header' });
    await ready(table);
    const name = table.querySelector<HTMLElement>('.ag-header-cell[col-id="id"] [data-syn-part="name"]')!;
    await waitFor(() => expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth + 1));
    await expect(name.getBoundingClientRect().width).toBeGreaterThan(40);
  },
};

const Wide = ({ children, label }: { children: React.ReactNode; label: string }) => <section aria-label={label} style={{ width: '90rem', padding: 'var(--syn-space-4)' }}>{children}</section>;

/** The pinned first column is limited too: with room for it, a long name starts at the limit and is cut, and with no limit it is whole. (Where the room cannot hold it, it wraps at spaces, as it always did.) */
export const ThePinnedFirstColumnIsLimitedToo: Story = {
  render: () => (
    <div>
      <Wide label="Pinned limited"><DataTable<Row> columns={columns} rows={rows} caption="A long first column, limited" /></Wide>
      <Wide label="Pinned free"><DataTable<Row> columns={columns.map((c) => (c.key === 'name' ? { ...c, maxWidth: 'none' as const } : c))} rows={rows} caption="A long first column, no limit" /></Wide>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const limited = within(canvasElement).getByRole('region', { name: 'Pinned limited' });
    const free = within(canvasElement).getByRole('region', { name: 'Pinned free' });
    await ready(limited); await ready(free);
    await waitFor(() => expect(widthOf(limited, 'name') + 200).toBeLessThan(widthOf(free, 'name')));
    await expect(longName(limited).textContent).toBe(SENTENCE);
    await expect(cut(longName(limited))).toBe(true);
    await expect(cut(longName(free))).toBe(false);
    // Rows stay one height where the text is cut.
    await expect(new Set(cellsOf(limited, 'name').map(rowHeight)).size).toBe(1);
  },
};

/** The same, asking the column to wrap: the name is whole, over several lines, at the limit's width. */
export const AWrappingPinnedFirstColumnShowsTheWholeNameAtTheLimit: Story = {
  render: () => <Wide label="Pinned wraps"><DataTable<Row> columns={columns} rows={rows} caption="A long first column that wraps" overflow="wrap" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Pinned wraps' });
    await ready(table);
    await waitFor(() => expect(cut(longName(table))).toBe(false));
    await waitFor(() => expect(widthOf(table, 'name')).toBeLessThan(500));
    await expect(rowHeight(longName(table))).toBeGreaterThan(rowHeight(cellsOf(table, 'name').find((c) => c.textContent === 'Beta Limited')!));
  },
};

/** The peek: a value that is cut off, shown whole under its cell. It is for the eye; the cell has the whole text already, so nothing is added for a screen reader to read twice. */
const peekOf = (el: HTMLElement) => el.querySelector<HTMLElement>('[aria-hidden="true"][class*="peek"]');

export const AValueThatIsCutOffIsShownWholeOnHoverAndOnFocus: Story = {
  render: () => <Room label="Peek"><DataTable<Row> columns={columns} rows={rows} caption="Cut-off values can be read whole" /></Room>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Peek' });
    await ready(table);
    const cell = longCell(table);
    await expect(cut(cell)).toBe(true);
    await expect(peekOf(table)).toBeNull();
    // Hover.
    await userEvent.hover(cell);
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
    // Nothing is added for a screen reader: the peek is hidden from it, and the cell has no description and no title.
    await expect(peekOf(table)!.getAttribute('aria-hidden')).toBe('true');
    await expect(cell.hasAttribute('title')).toBe(false);
    await expect(cell.hasAttribute('aria-describedby')).toBe(false);
    await expect(table.querySelector('[title]')).toBeNull();
    // The cell's own name is the whole text.
    await expect(within(table).getByRole('gridcell', { name: LONG })).toBe(cell);
    await userEvent.unhover(cell);
    await waitFor(() => expect(peekOf(table)).toBeNull());
    // Keyboard focus shows it too, and Escape puts it away.
    cell.focus({ preventScroll: true });
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(peekOf(table)).toBeNull());
    // A value that is not cut shows nothing.
    await userEvent.hover(cellsOf(table, 'entity').find((c) => c.textContent === 'Short entity')!);
    await expect(peekOf(table)).toBeNull();
  },
};

const tap = (el: HTMLElement) => el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }));

export const OnATouchScreenATapShowsTheWholeValueWithoutOpeningTheRow: Story = {
  args: { onRowSelected: fn() },
  render: (args) => <Room label="Tap"><DataTable<Row> columns={columns} rows={rows} caption="Tap a cut-off value to read it" onRowSelected={args.onRowSelected} /></Room>,
  play: async ({ canvasElement, args }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Tap' });
    await ready(table);
    const cell = longCell(table);
    // The first tap on a cut-off value shows it, and does not open the row.
    tap(cell);
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
    await expect(args.onRowSelected).not.toHaveBeenCalled();
    // A tap on the same value again goes on to the row, as a tap does.
    tap(cell);
    await waitFor(() => expect(peekOf(table)).toBeNull());
    await userEvent.click(cell);
    await waitFor(() => expect(args.onRowSelected).toHaveBeenCalled());
  },
};

export const ATapOnAValueThatIsNotCutOpensTheRowAsBefore: Story = {
  args: { onRowSelected: fn() },
  render: (args) => <Room label="Tap short"><DataTable<Row> columns={columns} rows={rows} caption="A tap on a short value" onRowSelected={args.onRowSelected} /></Room>,
  play: async ({ canvasElement, args }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Tap short' });
    await ready(table);
    await userEvent.click(cellsOf(table, 'note').find((c) => c.textContent === 'a note')!);
    await waitFor(() => expect(args.onRowSelected).toHaveBeenCalled());
    await expect(peekOf(table)).toBeNull();
  },
};

const edgeOf = (el: HTMLElement, col: string) => el.querySelector<HTMLElement>(`.ag-header-cell[col-id="${col}"] [role="separator"]`)!;
const pinnedRight = (el: HTMLElement) => cellsOf(el, 'name')[0].getBoundingClientRect().right;

export const AColumnHeldToItsLimitCanBeWidenedFromTheKeyboard: Story = {
  render: () => <Wide label="Keys"><DataTable<Row> columns={columns} rows={rows} caption="Widen a column from the keyboard" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Keys' });
    await ready(table);
    const edge = edgeOf(table, 'entity');
    await expect(edge.getAttribute('role')).toBe('separator');
    await expect(edge.getAttribute('aria-label')).toBe('Resize Entity');
    // It has a focus stop, and a visible focus ring; its target is as large as a control's.
    edge.focus();
    await expect(edge).toHaveFocus();
    await expect(getComputedStyle(edge).outlineStyle).toBe('solid');
    await expect(Math.round(edge.getBoundingClientRect().width)).toBeGreaterThanOrEqual(24);
    const start = widthOf(table, 'entity');
    const pinned = pinnedRight(table);
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(widthOf(table, 'entity')).toBeGreaterThan(start + 10));
    const one = widthOf(table, 'entity');
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(widthOf(table, 'entity')).toBeGreaterThan(one + 50));
    await expect(edge.getAttribute('aria-valuenow')).toBe(String(Math.round(widthOf(table, 'entity'))));
    // Widening a column does not move the pinned first column.
    await expect(pinnedRight(table)).toBe(pinned);
    // Left narrows it, and it stops at its floor; Home goes there.
    await userEvent.keyboard('{Home}');
    await waitFor(() => expect(widthOf(table, 'entity')).toBeLessThan(start));
    await expect(widthOf(table, 'entity')).toBeGreaterThanOrEqual(Number(edge.getAttribute('aria-valuemin')) - 1);
    // End, or Enter, fits the longest value: the whole text is shown.
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(cut(longCell(table))).toBe(false));
    await expect(longCell(table).textContent).toBe(LONG);
    // Keys on the edge are its own: the focus stays on it, and the column was not sorted.
    await expect(edge).toHaveFocus();
    await expect(table.querySelector('[aria-sort="ascending"], [aria-sort="descending"]')).toBeNull();
  },
};

export const ATextColumnThatIsNotHeldToItsLimitHasNoKeyboardEdge: Story = {
  render: () => <Wide label="No edge"><DataTable<Row> columns={columns} rows={rows} caption="Only a held column has the edge" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'No edge' });
    await ready(table);
    await expect(table.querySelector('.ag-header-cell[col-id="note"] [role="separator"]')).toBeNull();
    await expect(table.querySelector('.ag-header-cell[col-id="amount"] [role="separator"]')).toBeNull();
  },
};

/** A drag by touch on the grid's own edge, as a finger makes it. */
const touchDrag = async (target: HTMLElement, by: number) => {
  const box = target.getBoundingClientRect();
  const x = box.left + box.width / 2; const y = box.top + box.height / 2;
  const point = (px: number) => new Touch({ identifier: 1, target, clientX: px, clientY: y, pageX: px, pageY: y, screenX: px, screenY: y });
  const send = (type: string, px: number, on: EventTarget) => on.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [point(px)], targetTouches: type === 'touchend' ? [] : [point(px)], changedTouches: [point(px)] }));
  send('touchstart', x, target);
  for (let i = 1; i <= 5; i += 1) { send('touchmove', x + (by * i) / 5, target); await new Promise((r) => requestAnimationFrame(r)); }
  send('touchend', x + by, target);
};

export const TheGridsEdgeIsAControlSizedTargetAndWorksByTouchDrag: Story = {
  render: () => <Wide label="Touch"><DataTable<Row> columns={columns} rows={rows} caption="Widen a column by touch" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Touch' });
    await ready(table);
    const handle = table.querySelector<HTMLElement>('.ag-header-cell[col-id="entity"] .ag-header-cell-resize')!;
    await expect(Math.round(handle.getBoundingClientRect().width)).toBeGreaterThanOrEqual(24);
    const start = widthOf(table, 'entity');
    const pinned = pinnedRight(table);
    await touchDrag(handle, 120);
    await waitFor(() => expect(widthOf(table, 'entity')).toBeGreaterThan(start + 60));
    await expect(pinnedRight(table)).toBe(pinned);
  },
};

export const ADoubleClickOnTheEdgeFitsTheLongestValue: Story = {
  render: () => <Wide label="Fit"><DataTable<Row> columns={columns} rows={rows} caption="Fit a column to its longest value" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Fit' });
    await ready(table);
    await expect(cut(longCell(table))).toBe(true);
    const handle = table.querySelector<HTMLElement>('.ag-header-cell[col-id="entity"] .ag-header-cell-resize')!;
    await userEvent.dblClick(handle);
    await waitFor(() => expect(cut(longCell(table))).toBe(false));
  },
};

const tapAsATouchMakesIt = (el: HTMLElement) => {
  // What a finger sends: pointer events of type touch, then the mouse events and the focus a tap causes, and then the click.
  el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  el.focus();
  el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }));
};

export const TheMouseEventsAndFocusATapCausesDoNotMakeItASecondTap: Story = {
  args: { onRowSelected: fn() },
  render: (args) => <Room label="Real tap"><DataTable<Row> columns={columns} rows={rows} caption="A tap as a finger makes it" onRowSelected={args.onRowSelected} /></Room>,
  play: async ({ canvasElement, args }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Real tap' });
    await ready(table);
    tapAsATouchMakesIt(longCell(table));
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
    await expect(args.onRowSelected).not.toHaveBeenCalled();
    // A mouse hovering afterwards still shows it, as a mouse does.
    longCell(table).dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await userEvent.unhover(longCell(table));
  },
};

export const AColumnWidenedBeyondTheRoomMakesTheTableScrollAndSaysSo: Story = {
  render: () => <section aria-label="Widen" style={{ width: '46rem', padding: 'var(--syn-space-4)' }}><DataTable<Row> columns={columns.filter((c) => c.key !== 'note')} rows={rows} caption="A table that fits until a column is widened" /></section>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Widen' });
    await ready(table);
    await expect(within(table.parentElement!).queryByText('Scroll sideways to see every column.')).toBeNull();
    const edge = edgeOf(table, 'entity');
    edge.focus();
    await userEvent.keyboard('{Enter}');
    // The column is as wide as its longest value, wider than the room: the table scrolls sideways, and the page says so.
    await waitFor(() => expect(cut(longCell(table))).toBe(false));
    await waitFor(() => expect(within(table.parentElement!).getByText('Scroll sideways to see every column.')).toBeInTheDocument());
    const viewport = table.querySelector<HTMLElement>('.ag-body-horizontal-scroll-viewport')!;
    await expect(getComputedStyle(viewport).overflowX).not.toBe('hidden');
    await expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth);
  },
};

const MultiWord: Row[] = [
  { name: 'Alpha', entity: 'Several short words that fit', note: 'a', amount: 1 },
  { name: 'Beta', entity: 'Another few short words', note: 'b', amount: 2 },
];
export const AWrappingColumnThatFitsWrapsWhenItIsNarrowedAfterwards: Story = {
  render: () => <Wide label="Narrow"><DataTable<Row> columns={columns} rows={MultiWord} caption="A wrapping column, narrowed by the reader" overflow="wrap" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Narrow' });
    await ready(table);
    const first = () => cellsOf(table, 'entity').find((c) => c.textContent === 'Several short words that fit')!;
    const before = rowHeight(first());
    const handle = table.querySelector<HTMLElement>('.ag-header-cell[col-id="entity"] .ag-header-cell-resize')!;
    const start = widthOf(table, 'entity');
    await touchDrag(handle, -(start - 110));
    await waitFor(() => expect(widthOf(table, 'entity')).toBeLessThan(start - 100));
    // Narrowed, the values wrap and the rows grow; none is cut.
    await waitFor(() => expect(rowHeight(first())).toBeGreaterThan(before));
    await expect(cut(first())).toBe(false);
  },
};

export const ThePeekStaysInViewForACellNearTheBottomOfTheScreen: Story = {
  render: () => (
    <div style={{ paddingBlockStart: 'calc(100vh - 150px)' }}>
      <Room label="Low"><DataTable<Row> columns={columns} rows={rows.slice(0, 2)} caption="A table at the bottom of the view" /></Room>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Low' });
    await ready(table);
    window.scrollTo(0, 0);
    const cell = longCell(table);
    await userEvent.hover(cell);
    await waitFor(() => expect(peekOf(table)).not.toBeNull(), { timeout: 4000 });
    const peek = peekOf(table)!.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    await expect(peek.bottom).toBeLessThanOrEqual(window.innerHeight);
    await expect(peek.top).toBeGreaterThanOrEqual(0);
    // Over the cell, since there is no room under it.
    await expect(peek.bottom).toBeLessThanOrEqual(box.top + 1);
  },
};

export const AnyColumnDraggedWiderThanTheRoomMakesTheTableScroll: Story = {
  render: () => <section aria-label="Plain widen" style={{ width: '40rem', padding: 'var(--syn-space-4)' }}><DataTable<Row> columns={columns} rows={MultiWord} caption="No column here is held to a limit" /></section>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Plain widen' });
    await ready(table);
    await expect(table.querySelector('[role="separator"]')).toBeNull();
    const handle = table.querySelector<HTMLElement>('.ag-header-cell[col-id="note"] .ag-header-cell-resize')!;
    await touchDrag(handle, 600);
    await waitFor(() => expect(within(table.parentElement!).getByText('Scroll sideways to see every column.')).toBeInTheDocument());
    const viewport = table.querySelector<HTMLElement>('.ag-body-horizontal-scroll-viewport')!;
    await expect(getComputedStyle(viewport).overflowX).not.toBe('hidden');
  },
};

const HUGE = Array.from({ length: 120 }, (_, i) => `word${i} of a very long value`).join(' ');
export const AVeryLongValueIsPlacedWhollyInViewOrHeldToItAndScrolls: Story = {
  render: () => <Room label="Huge"><DataTable<Row> columns={columns} rows={[{ ...rows[0], entity: HUGE }, rows[1]]} caption="A value far longer than the screen" /></Room>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Huge' });
    await ready(table);
    await userEvent.hover(cellsOf(table, 'entity').find((c) => c.textContent === HUGE)!);
    await waitFor(() => expect(peekOf(table)).not.toBeNull(), { timeout: 4000 });
    const box = peekOf(table)!.getBoundingClientRect();
    await expect(box.top).toBeGreaterThanOrEqual(0);
    await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
    await expect(box.left).toBeGreaterThanOrEqual(0);
    await expect(box.right).toBeLessThanOrEqual(window.innerWidth + 1);
  },
};

export const InARightToLeftPageThePeekStaysBesideItsCell: Story = {
  render: () => <div dir="rtl"><Room label="RTL"><DataTable<Row> columns={columns} rows={rows} caption="A right-to-left page" /></Room></div>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'RTL' });
    await ready(table);
    const cell = longCell(table);
    await userEvent.hover(cell);
    await waitFor(() => expect(peekOf(table)).not.toBeNull(), { timeout: 4000 });
    const box = peekOf(table)!.getBoundingClientRect(); const c = cell.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(0);
    await expect(box.right).toBeLessThanOrEqual(window.innerWidth + 1);
    // Aligned to the cell's own start edge as the cell is laid out (the grid keeps its left-to-right layout in a right-to-left page): by physical edge, not by the page's direction.
    await expect(Math.abs(box.left - c.left) <= 2 || box.right >= window.innerWidth - 1).toBe(true);
  },
};

export const WideningFromTheKeyboardNeverNarrowsAColumn: Story = {
  render: () => <Wide label="Never narrows"><DataTable<Row> columns={columns} rows={rows} caption="A column already wider than its longest value" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Never narrows' });
    await ready(table);
    const handle = table.querySelector<HTMLElement>('.ag-header-cell[col-id="entity"] .ag-header-cell-resize')!;
    await touchDrag(handle, 900);
    const wide = () => widthOf(table, 'entity');
    await waitFor(() => expect(wide()).toBeGreaterThan(1000));
    const before = wide();
    const edge = edgeOf(table, 'entity');
    edge.focus();
    await userEvent.keyboard('{ArrowRight}{Shift>}{ArrowRight}{/Shift}');
    await new Promise((r) => setTimeout(r, 200));
    await expect(wide()).toBeGreaterThanOrEqual(before - 1);
  },
};

export const KeyboardFocusAfterATouchStillShowsThePeek: Story = {
  render: () => (
    <div>
      <button type="button">A control before the table</button>
      <Room label="After touch"><DataTable<Row> columns={columns} rows={rows} caption="Tab into the table after a touch" /></Room>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'After touch' });
    await ready(table);
    // A touch elsewhere; then the reader goes by the keyboard from a control outside the table.
    longCell(table).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    const before = within(canvasElement).getByRole('button', { name: 'A control before the table' });
    before.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    longCell(table).focus({ preventScroll: true });
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
  },
};

export const AValueTallerThanTheViewIsClampedNotLeftToScrollInAPeekThatTakesNoPointer: Story = {
  render: () => <Room label="Clamp"><DataTable<Row> columns={columns} rows={[{ ...rows[0], entity: HUGE }, rows[1]]} caption="A value far longer than the screen" /></Room>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Clamp' });
    await ready(table);
    await userEvent.hover(cellsOf(table, 'entity').find((c) => c.textContent === HUGE)!);
    await waitFor(() => expect(peekOf(table)).not.toBeNull(), { timeout: 4000 });
    const peek = peekOf(table)!;
    // It takes no pointer, so it does not offer a scroll it could not give: what does not fit is clipped, not scrollable.
    await expect(['auto', 'scroll']).not.toContain(getComputedStyle(peek).overflowY);
    await expect(getComputedStyle(peek).pointerEvents).toBe('none');
  },
};

export const ANarrowingKeyMovesAStepFromWhereTheColumnIsEvenWhenItIsWiderThanItsLongestValue: Story = {
  render: () => <Wide label="Narrow step"><DataTable<Row> columns={columns} rows={rows} caption="Narrow a column that was dragged wide" /></Wide>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Narrow step' });
    await ready(table);
    const handle = table.querySelector<HTMLElement>('.ag-header-cell[col-id="entity"] .ag-header-cell-resize')!;
    await touchDrag(handle, 900);
    const wide = () => widthOf(table, 'entity');
    await waitFor(() => expect(wide()).toBeGreaterThan(1000));
    const before = wide();
    edgeOf(table, 'entity').focus();
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(wide()).toBeLessThan(before));
    // One step (16 px), not a jump down to the longest value's width.
    await expect(before - wide()).toBeLessThan(40);
  },
};

export const MovingTheMouseDoesNotPutAwayThePeekOfTheCellTheKeyboardIsOn: Story = {
  render: () => <Room label="Both"><DataTable<Row> columns={columns} rows={rows} caption="Keyboard focus, then the mouse" /></Room>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Both' });
    await ready(table);
    // The mouse starts well away from the table, as a keyboard reader's does (it is where an earlier test left it otherwise).
    await userEvent.hover(canvasElement.ownerDocument.documentElement);
    longCell(table).focus({ preventScroll: true });
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
    await userEvent.hover(cellsOf(table, 'entity').find((c) => c.textContent === 'Short entity')!);
    await new Promise((r) => setTimeout(r, 150));
    await expect(peekOf(table)?.textContent).toBe(LONG);
  },
};

export const ScrollingThePageMovesThePeekWithItsCell: Story = {
  render: () => <div style={{ paddingBlockEnd: '120vh' }}><Room label="Scroll"><DataTable<Row> columns={columns} rows={rows} caption="Scroll after focusing" /></Room></div>,
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Scroll' });
    await ready(table);
    const cell = longCell(table);
    // Started by focus: where the pointer is when the page scrolls does not matter to it.
    await userEvent.hover(canvasElement.ownerDocument.documentElement);
    cell.focus({ preventScroll: true });
    await waitFor(() => expect(peekOf(table)).not.toBeNull(), { timeout: 4000 });
    window.scrollBy(0, 40);
    // The peek is still just under its cell, not left where the cell was.
    await waitFor(() => expect(Math.abs((peekOf(table)?.getBoundingClientRect().top ?? 9999) - cell.getBoundingClientRect().bottom)).toBeLessThan(12), { timeout: 4000 });
    window.scrollTo(0, 0);
  },
};

export const AScrollingContainerThatClipsTheCellPutsAwayItsPeek: Story = {
  render: () => (
    <div style={{ paddingBlockStart: 500 }}>
      <div role="group" aria-label="Scroller" style={{ height: 150, overflowY: 'auto', width: '36rem' }}>
        <DataTable<Row> columns={columns} rows={rows} caption="A table in a box that scrolls" />
        <div style={{ height: 1200 }} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByRole('group', { name: 'Scroller' });
    await ready(box);
    // Focus started it, so the pointer does not put it away.
    longCell(box).focus();
    await waitFor(() => expect(peekOf(box)).not.toBeNull());
    box.scrollTop = 420;
    // The cell is out of the box but still within the page's view: the peek goes with it.
    await waitFor(() => expect(peekOf(box)).toBeNull(), { timeout: 4000 });
    box.scrollTop = 0;
  },
};

/** Safari on a phone sends the click of a tap as a plain mouse event (no pointer type): the tap is known by the touch that went down just before it. */
export const ATapWhoseClickIsAPlainMouseEventStillShowsTheValueFirst: Story = {
  args: { onRowSelected: fn() },
  render: (args) => <Room label="Plain click"><DataTable<Row> columns={columns} rows={rows} caption="A tap as Safari on a phone sends it" onRowSelected={args.onRowSelected} /></Room>,
  play: async ({ canvasElement, args }) => {
    const table = within(canvasElement).getByRole('region', { name: 'Plain click' });
    await ready(table);
    const cell = longCell(table);
    cell.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
    cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    cell.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    cell.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await waitFor(() => expect(peekOf(table)?.textContent).toBe(LONG), { timeout: 4000 });
    await expect(args.onRowSelected).not.toHaveBeenCalled();
    // The second tap, sent the same way, puts the value away and goes on to the row.
    cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    cell.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await waitFor(() => expect(peekOf(table)).toBeNull());
    await waitFor(() => expect(args.onRowSelected).toHaveBeenCalled());
  },
};
