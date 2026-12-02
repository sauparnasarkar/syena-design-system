import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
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
