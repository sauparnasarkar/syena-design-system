import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { DataTable, type DataTableColumn } from './DataTable';

type Row = { country: string; perPerson: number; share: number; change: number; intensity: number; renewable: number };
const rows: Row[] = [
  { country: 'Exampleland', perPerson: 7.7, share: 1.2, change: -16.9, intensity: 0.62, renewable: 18.2 },
  { country: 'Sampleton', perPerson: 5.1, share: 0.4, change: 9, intensity: 0.41, renewable: 43.7 },
  { country: 'Testovia', perPerson: 2.3, share: 3.1, change: -7.3, intensity: 0.27, renewable: 29.1 },
];
const columns: DataTableColumn<Row>[] = [
  { key: 'country', header: 'Country' },
  { key: 'perPerson', header: 'Emissions per person', unit: 'tCO₂', numeric: true },
  { key: 'share', header: 'Share of world total', unit: 'per cent', numeric: true },
  { key: 'change', header: 'Change since 1990', unit: 'per cent', numeric: true },
  { key: 'intensity', header: 'Emissions per unit of output', numeric: true },
  { key: 'renewable', header: 'Renewable share of electricity', unit: 'per cent', numeric: true },
];

type Wide = { name: string; region: string; note: string };
const wideRows: Wide[] = [
  { name: 'Democratic Republic of the Congo', region: 'Sub-Saharan Africa and the surrounding islands', note: 'Reported late' },
  { name: 'Saint Vincent and the Grenadines', region: 'Latin America and the Caribbean', note: 'Estimated' },
];
const wideColumns: DataTableColumn<Wide>[] = [
  { key: 'name', header: 'Country or territory name' },
  { key: 'region', header: 'Region of the world' },
  { key: 'note', header: 'Note on the figures' },
];

const meta: Meta<typeof DataTable<Row>> = {
  title: 'Data/DataTable header width',
  component: DataTable,
  args: { columns, rows },
};
export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelectorAll('.ag-row').length).toBeGreaterThan(1), { timeout: 10000 });
/** The height of each header's own text (not the shared row, which another header can hold up), by column: a table that scrolls sideways draws only the columns in view, which may differ between the two. */
const headerHeights = (el: HTMLElement) => new Map([...el.querySelectorAll<HTMLElement>('.ag-header-cell')].map((cell) => [cell.getAttribute('col-id') ?? '', Math.round(cell.querySelector<HTMLElement>('[data-syn-part="header-text"]')?.getBoundingClientRect().height ?? 0)]));

/** The same table twice, once with filters and once without, at one width. */
const Pair = ({ width }: { width: string }) => (
  <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)', width }}>
    <section aria-label="Plain"><DataTable<Row> columns={columns} rows={rows} caption="Without filters" /></section>
    <section aria-label="Filtered"><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></section>
  </div>
);

const rowHeight = (el: HTMLElement) => Math.max(...[...el.querySelectorAll<HTMLElement>('.ag-header-cell')].map((cell) => Math.round(cell.getBoundingClientRect().height)));
const LINE = 18;
/** A header can gain the line of a button that wraps onto its own (24 px), and the few pixels of clearance a filtered header keeps between its name and its unit. */
const ALLOWED = 24 + 4;

/**
 * The button costs room, so a packed table cannot always keep every header on the lines it had; what it must keep is the header row and each header's own text
 * no more than a line (and the few pixels of clearance below the name) taller than without filters; the browser's own font fallbacks differ between machines by about that much.
 */
const noTallerWithFilters = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const plainTable = () => canvas.getByRole('region', { name: 'Plain' });
  const filteredTable = () => canvas.getByRole('region', { name: 'Filtered' });
  await ready(plainTable());
  await ready(filteredTable());
  await waitFor(() => {
    expect(rowHeight(filteredTable())).toBeLessThanOrEqual(rowHeight(plainTable()) + ALLOWED);
    const plain = headerHeights(plainTable());
    const filtered = headerHeights(filteredTable());
    const shared = [...plain.keys()].filter((id) => filtered.has(id));
    expect(shared.length).toBeGreaterThan(1);
    shared.forEach((id) => expect(filtered.get(id)!).toBeLessThanOrEqual(plain.get(id)! + ALLOWED));
  });
};

export const FilterButtonsDoNotMakeAHeaderWrapFurtherAtDesktopWidth: Story = { render: () => <Pair width="min(100%, 62rem)" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };
export const FilterButtonsDoNotMakeAHeaderWrapFurtherAtAMediumWidth: Story = { render: () => <Pair width="44rem" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };
export const FilterButtonsDoNotMakeAHeaderWrapFurtherAtPhoneWidth: Story = { render: () => <Pair width="24rem" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };

export const NoHeaderTextIsCoveredByAFilterButtonAndItFollowsTheName: Story = {
  render: () => <div style={{ padding: 'var(--syn-space-4)', width: '44rem' }}><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></div>,
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    for (const cell of canvasElement.querySelectorAll<HTMLElement>('.ag-header-cell')) {
      const button = cell.querySelector('button');
      const name = cell.querySelector<HTMLElement>('[data-syn-part="name"]');
      if (!button || !name) continue;
      const box = button.getBoundingClientRect();
      const words = document.createRange();
      // Every line of the name's own text, apart from the button's.
      const walker = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
      let last: DOMRect | null = null;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        words.selectNodeContents(node);
        for (const rect of words.getClientRects()) {
          // No word's box overlaps the button's.
          const overlap = (other: DOMRect) => ({ across: Math.min(rect.right, other.right) - Math.max(rect.left, other.left), down: Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top) });
          // The glyph is clear of every word; the button's own padding may reach into a neighbouring line by no more than a few pixels.
          const glyph = overlap(button.querySelector('svg')!.getBoundingClientRect());
          await expect(glyph.across > 0 && glyph.down > 0).toBe(false);
          const padded = overlap(box);
          await expect(padded.across > 1 && padded.down > 4).toBe(false);
          if (!last || rect.bottom >= last.bottom) last = rect;
        }
      }
      // The button follows the name's last word: beside it on its line, or on the line below when that line is full.
      await expect(last).not.toBeNull();
      await expect(box.bottom).toBeGreaterThan(last!.top);
      await expect(box.left >= last!.right - 1 || box.top >= last!.bottom - LINE / 2).toBe(true);
    }
  },
};

/** Columns whose cells are wider than their headers: the width comes from the cells, and the button must still not take room from the header text. */
const WidePair = ({ width }: { width: string }) => (
  <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)', width }}>
    <section aria-label="Plain"><DataTable<Wide> columns={wideColumns} rows={wideRows} caption="Without filters" /></section>
    <section aria-label="Filtered"><DataTable<Wide> columns={wideColumns} rows={wideRows} caption="With filters" filterable /></section>
  </div>
);
export const AColumnWidenedByItsCellsKeepsItsHeaderRoomAtDesktopWidth: Story = { render: () => <WidePair width="min(100%, 62rem)" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };

export const TheFilterButtonIsAtLeastAMinimumTarget: Story = {
  render: () => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></div>,
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    for (const button of within(canvasElement).getAllByRole('button', { name: /^Filter / })) {
      const box = button.getBoundingClientRect();
      // WCAG 2.2's minimum target is twenty-four CSS pixels each way.
      await expect(box.width).toBeGreaterThanOrEqual(24);
      await expect(box.height).toBeGreaterThanOrEqual(24);
    }
  },
};

export const TheButtonIsClearOfTheUnitBelowTheName: Story = {
  render: () => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></div>,
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    let seen = 0;
    for (const cell of canvasElement.querySelectorAll<HTMLElement>('.ag-header-cell')) {
      const button = cell.querySelector('button');
      const unit = cell.querySelector<HTMLElement>('[data-syn-part="unit"]');
      if (!button || !unit) continue;
      seen += 1;
      // The button's box ends where the unit's line begins, so a click on the unit is the header's (a sort), never the filter's.
      await expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(unit.getBoundingClientRect().top + 0.5);
    }
    await expect(seen).toBeGreaterThan(1);
  },
};

export const TheButtonKeepsItsMinimumTargetAndItsClearanceAtASmallerRootSize: Story = {
  render: () => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></div>,
  play: async ({ canvasElement }) => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    // A reader who has set the browser's text smaller: every length in rem follows.
    root.style.fontSize = '12px';
    try {
      await ready(canvasElement);
      for (const cell of canvasElement.querySelectorAll<HTMLElement>('.ag-header-cell')) {
        const button = cell.querySelector('button');
        if (!button) continue;
        const box = button.getBoundingClientRect();
        await expect(box.width).toBeGreaterThanOrEqual(24);
        await expect(box.height).toBeGreaterThanOrEqual(24);
        const unit = cell.querySelector<HTMLElement>('[data-syn-part="unit"]');
        if (unit) await expect(box.bottom).toBeLessThanOrEqual(unit.getBoundingClientRect().top + 0.5);
      }
    } finally {
      root.style.fontSize = before;
    }
  },
};

type Short = { country: string; bau: number; ndc: number };
const shortRows: Short[] = [{ country: 'Exampleland', bau: 12.5, ndc: 9.1 }, { country: 'Sampleton', bau: 3.2, ndc: 2.8 }];
const shortColumns: DataTableColumn<Short>[] = [
  { key: 'country', header: 'Country' },
  { key: 'bau', header: 'BAU', unit: 'MtCO₂', numeric: true },
  { key: 'ndc', header: 'NDC', unit: 'MtCO₂', numeric: true },
];

export const AOneLineNameWithAUnitGrowsByNoMoreThanItsClearance: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)', width: '40rem' }}>
      <section aria-label="Plain"><DataTable<Short> columns={shortColumns} rows={shortRows} caption="Without filters" /></section>
      <section aria-label="Filtered"><DataTable<Short> columns={shortColumns} rows={shortRows} caption="With filters" filterable /></section>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.ag-row').length).toBeGreaterThan(3));
    // A short name over a unit, the commonest header of a table of measurements: the button costs its clearance and no more.
    await waitFor(() => expect(rowHeight(canvas.getByRole('region', { name: 'Filtered' }))).toBeLessThanOrEqual(rowHeight(canvas.getByRole('region', { name: 'Plain' })) + HANG));
  },
};

type Models = Record<string, unknown>;
const modelNames = ['country', 'best_model', 'ets_mae', 'ets_rmse', 'arima_mae', 'arima_rmse', 'naive_mae', 'naive_rmse'];
const modelColumns: DataTableColumn<Models>[] = modelNames.map((key) => ({ key, header: key.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') }));
const modelRows: Models[] = [
  { country: 'Exampleland', best_model: 'ETS', ets_mae: 12.512, ets_rmse: 14.2, arima_mae: 11.1, arima_rmse: 13.3, naive_mae: 20.2, naive_rmse: 22.2 },
  { country: 'Sampleton', best_model: 'ARIMA', ets_mae: 3.2, ets_rmse: 2.8, arima_mae: 1.1, arima_rmse: 1.3, naive_mae: 5.2, naive_rmse: 6.2 },
];

/** Waits until a table's header row has stopped changing height (fonts load and the grid sizes its columns and then its header after the first draw). */
const settledHeight = async (el: HTMLElement) => {
  await document.fonts.ready;
  let last = -1;
  let steady = 0;
  while (steady < 5) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const now = rowHeight(el);
    steady = now === last ? steady + 1 : 0;
    last = now;
  }
  return last;
};

/** The button's box hangs below its line by what it exceeds the line by (about 6 px at the default size), and the header keeps that room below the name: the most a filtered header grows. */
const HANG = 8;

// Few enough columns that every name leaves room for its button on its line: a button that must wrap onto its own line is the next stories' case.
export const HeadersWithoutAUnitGrowByNoMoreThanTheRoomForTheButton: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}>
      <section aria-label="Plain"><DataTable<Models> columns={modelColumns.slice(0, 5)} rows={modelRows} caption="Without filters" /></section>
      <section aria-label="Filtered"><DataTable<Models> columns={modelColumns.slice(0, 5)} rows={modelRows} caption="With filters" filterable /></section>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.ag-row').length).toBeGreaterThan(3));
    const plain = await settledHeight(canvas.getByRole('region', { name: 'Plain' }));
    const filtered = await settledHeight(canvas.getByRole('region', { name: 'Filtered' }));
    await expect(filtered).toBeLessThanOrEqual(plain + HANG);
  },
};

export const TheWholeOfEveryFilterButtonCanBeClicked: Story = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}>
      <DataTable<Models> columns={modelColumns} rows={modelRows} caption="With filters" filterable />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('.ag-row').length).toBeGreaterThan(1));
    await settledHeight(canvasElement);
    // The buttons in view of the header: the table may scroll sideways, and a column beyond its edge is clipped.
    const view = canvasElement.querySelector('.ag-root-wrapper')!.getBoundingClientRect();
    const buttons = within(canvasElement).getAllByRole('button', { name: /^Filter / }).filter((button) => button.getBoundingClientRect().right < view.right && button.getBoundingClientRect().left > view.left);
    await expect(buttons.length).toBeGreaterThan(3);
    for (const button of buttons) {
      const box = button.getBoundingClientRect();
      const x = (box.left + box.right) / 2;
      // The middle and the bottom edge of the box reach the button: nothing clips it, and the grid's rows below do not take its lower part. (Its top edge may meet the
      // line of the name above it, where the box hangs into that line by a few pixels: a click there is the text's own.)
      for (const y of [(box.top + box.bottom) / 2, box.bottom - 1]) await expect(document.elementFromPoint(x, y)?.closest('button')).toBe(button);
    }
  },
};

type Wrapped = { country: string; rows: number; forecast: number };
const wrappedRows: Wrapped[] = [{ country: 'Exampleland', rows: 1234, forecast: 56.7 }, { country: 'Sampleton', rows: 98, forecast: 3.2 }];
const wrappedColumns: DataTableColumn<Wrapped>[] = [
  { key: 'country', header: 'Country' },
  { key: 'rows', header: 'Rows recorded', numeric: true },
  { key: 'forecast', header: 'Total emissions', unit: 'MtCO₂', numeric: true },
];

/** The last line of each header's name, and the button, for every header that has both. */
const buttonAndName = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.ag-header-cell')].flatMap((cell) => {
  const button = cell.querySelector('button');
  const name = cell.querySelector<HTMLElement>('[data-syn-part="name"]');
  const unit = cell.querySelector<HTMLElement>('[data-syn-part="unit"]');
  if (!button || !name) return [];
  const rects = name.getClientRects();
  return [{ button, last: rects[rects.length - 1], glyph: button.querySelector('svg')!.getBoundingClientRect(), unit }];
});

// The header's text is held to a width in which no last word of a name can share its line with the button, whatever face the browser draws it in: a name that
// wraps onto a last line of two words (its width depends on the font) is not needed to put the button on a line of its own.
const WrappedPair = ({ density }: { density: 'compact' | 'comfortable' }) => (
  <div style={{ padding: 'var(--syn-space-4)', width: '24rem' }}>
    <style>{'[data-syn-part="header-text"] { max-inline-size: 4.5rem; }'}</style>
    <DataTable<Wrapped> columns={wrappedColumns} rows={wrappedRows} caption="Columns too narrow for a name and its button on one line" filterable density={density} />
  </div>
);

const noOverlap = async (canvasElement: HTMLElement) => {
  await waitFor(() => expect(canvasElement.querySelectorAll('.ag-row').length).toBeGreaterThan(1));
  await settledHeight(canvasElement);
  const found = buttonAndName(canvasElement);
  await expect(found.length).toBeGreaterThan(1);
  const view = canvasElement.querySelector('.ag-root-wrapper')!.getBoundingClientRect();
  let wrapped = 0;
  for (const { button, last, unit } of found) {
    const box = button.getBoundingClientRect();
    // A column scrolled out of view is clipped: nothing to hit there.
    if (box.right >= view.right || box.left <= view.left) continue;
    if ((box.top + box.bottom) / 2 <= last.bottom) continue;
    // The button is on a line of its own: its whole box is below the name's last line, and above the unit.
    wrapped += 1;
    await expect(box.top).toBeGreaterThanOrEqual(last.bottom - 0.5);
    if (unit) await expect(box.bottom).toBeLessThanOrEqual(unit.getBoundingClientRect().top + 0.5);
    // And all of it can be clicked.
    for (const y of [box.top + 1, (box.top + box.bottom) / 2, box.bottom - 1]) await expect(document.elementFromPoint((box.left + box.right) / 2, y)?.closest('button')).toBe(button);
  }
  await expect(wrapped).toBeGreaterThan(0);
};

export const AButtonOnALineOfItsOwnDoesNotCoverTheName: Story = {
  render: () => <WrappedPair density="comfortable" />,
  play: async ({ canvasElement }) => noOverlap(canvasElement),
};

export const AButtonOnALineOfItsOwnDoesNotCoverTheNameInACompactTable: Story = {
  render: () => <WrappedPair density="compact" />,
  play: async ({ canvasElement }) => noOverlap(canvasElement),
};

export const ACompactHeaderWithAUnitGrowsByNoMoreThanTheHangOfItsLine: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)', width: '40rem' }}>
      <section aria-label="Plain"><DataTable<Short> columns={shortColumns} rows={shortRows} caption="Without filters" density="compact" /></section>
      <section aria-label="Filtered"><DataTable<Short> columns={shortColumns} rows={shortRows} caption="With filters" density="compact" filterable /></section>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.ag-row').length).toBeGreaterThan(3));
    // The line of a compact table is shorter, so the button hangs further below it: about 9 px at the default size.
    await waitFor(() => expect(rowHeight(canvas.getByRole('region', { name: 'Filtered' }))).toBeLessThanOrEqual(rowHeight(canvas.getByRole('region', { name: 'Plain' })) + 12));
  },
};
