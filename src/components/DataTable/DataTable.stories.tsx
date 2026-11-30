import type { ReactElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Modal } from '../Modal/Modal';
import { DataTable, type DataTableColumn } from './DataTable';

type Row = { indicator: string; y1990: number; y2000: number; y2010: number; y2024: number; change: number };
const rows: Row[] = [
  { indicator: 'Total CO₂ emissions (MtCO₂)', y1990: 412, y2000: 468, y2010: 521, y2024: 449, change: 9.0 },
  { indicator: 'Emissions per person (tCO₂)', y1990: 7.7, y2000: 7.9, y2010: 8.1, y2024: 6.4, change: -16.9 },
  { indicator: 'Emissions per unit of output', y1990: 0.62, y2000: 0.51, y2010: 0.41, y2024: 0.27, change: -56.5 },
  { indicator: 'Renewable share of electricity', y1990: 18.2, y2000: 20.5, y2010: 26.9, y2024: 43.7, change: 140.1 },
  { indicator: 'Forest cover (% of land)', y1990: 31.4, y2000: 30.2, y2010: 29.8, y2024: 29.1, change: -7.3 },
];
const signed = (v: unknown) => `${(v as number) > 0 ? '+' : '−'}${Math.abs(v as number).toFixed(1)}%`;
const columns: DataTableColumn<Row>[] = [
  { key: 'indicator', header: 'Indicator' },
  { key: 'y1990', header: '1990', numeric: true },
  { key: 'y2000', header: '2000', numeric: true },
  { key: 'y2010', header: '2010', numeric: true },
  { key: 'y2024', header: '2024', numeric: true },
  { key: 'change', header: 'Change since 1990', unit: 'per cent', numeric: true, format: signed },
];

const frame = (width = 'min(100%, 62rem)') => (Story: () => ReactElement) => <div style={{ padding: 'var(--syn-space-4)', width }}><Story /></div>;
const CAPTION = 'Indicators for the example country, 1990 to 2024. Illustrative values.';

const meta: Meta<typeof DataTable<Row>> = { title: 'Data/DataTable', component: DataTable, args: { columns, rows, caption: CAPTION }, decorators: [frame()] };
export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

/** Nothing is cut off: each label's text sits inside its cell, and the last row ends inside the grid body. */
const expectNothingClipped = async (el: HTMLElement) => {
  const check = () => {
    const root = (el.querySelector('.ag-root') as HTMLElement).getBoundingClientRect();
    const rowsEls = [...el.querySelectorAll('.ag-grid-scrolling-rows .ag-row')];
    expect(rowsEls.length).toBeGreaterThan(0);
    const last = Math.max(...rowsEls.map((r) => r.getBoundingClientRect().bottom));
    expect(last).toBeLessThanOrEqual(root.bottom + 1);
    // A horizontal scrollbar with height sits below the rows and never covers the last one.
    const bar = el.querySelector('.ag-body-horizontal-scroll') as HTMLElement | null;
    if (bar && bar.offsetHeight > 0) expect(last).toBeLessThanOrEqual(bar.getBoundingClientRect().top + 1);
    for (const cell of el.querySelectorAll('.ag-grid-pinned-left-cells .ag-cell')) {
      const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode()!;
      const range = document.createRange(); range.selectNodeContents(text);
      const box = range.getBoundingClientRect(); const own = cell.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(own.top - 1);
      expect(box.bottom).toBeLessThanOrEqual(own.bottom + 1);
      expect(cell.scrollHeight).toBeLessThanOrEqual(cell.clientHeight + 1);
    }
  };
  await waitFor(check, { timeout: 4000 });
  // It stays that way once the rows have settled.
  await new Promise((r) => setTimeout(r, 1500));
  check();
};

const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelector('.ag-row')).not.toBeNull(), { timeout: 10000 });
const textRight = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return Math.round(r.getBoundingClientRect().right); };

export const Structure: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await ready(canvasElement);
    // The visible caption sits outside the grid and names it.
    const region = canvas.getByRole('region', { name: CAPTION });
    await expect(region.contains(canvas.getByText(CAPTION))).toBe(false);
    await expect(canvasElement.querySelector('[role="grid"]')).not.toBeNull();
  },
};

export const ColumnsFillTheWidth: Story = {
  // Few enough columns to fit at every width, so the last one is always drawn.
  args: { columns: [columns[0], columns[4], columns[5]] },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    // No empty band to the right of the last column: rows reach the edge of the header and the container.
    await waitFor(() => {
      const root = canvasElement.querySelector('.ag-root') as HTMLElement;
      const lastHeader = [...canvasElement.querySelectorAll('.ag-header-cell')].pop() as HTMLElement;
      expect(Math.abs(lastHeader.getBoundingClientRect().right - root.getBoundingClientRect().right)).toBeLessThanOrEqual(2);
    }, { timeout: 10000 });
    const root = canvasElement.querySelector('.ag-root') as HTMLElement;
    await waitFor(() => {
      const lastCell = canvasElement.querySelector('.ag-grid-scrolling-rows .ag-row [col-id="change"]') as HTMLElement;
      expect(lastCell).not.toBeNull();
      expect(Math.abs(lastCell.getBoundingClientRect().right - root.getBoundingClientRect().right)).toBeLessThanOrEqual(2);
    }, { timeout: 10000 });
  },
};

export const LabelColumnIsNotTruncatedWhileNumbersHaveSlack: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const first = [...canvasElement.querySelectorAll('.ag-grid-pinned-left-cells .ag-cell')];
    await expect(first.length).toBeGreaterThan(0);
    for (const cell of first) await expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth + 1);
    // Number columns take their content plus padding; the spare width is shared, not left to the label.
    const header = within(canvasElement).getByText('Indicator').closest('.ag-header-cell') as HTMLElement;
    const number = within(canvasElement).getByText('2024').closest('.ag-header-cell') as HTMLElement;
    await expect(header.getBoundingClientRect().width).toBeLessThan(number.getBoundingClientRect().width * 3);
  },
};

export const GridIsAsTallAsItsRows: Story = {
  tags: ['both-scrollbar-modes'],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const rowsEls = [...canvasElement.querySelectorAll('.ag-grid-scrolling-rows .ag-row')];
    await expect(rowsEls).toHaveLength(rows.length);
    const root = canvasElement.querySelector('.ag-root-wrapper') as HTMLElement;
    const bar = canvasElement.querySelector('.ag-body-horizontal-scroll') as HTMLElement | null;
    const reserved = bar && bar.offsetHeight > 0 ? bar.offsetHeight : 0;
    // No empty strip under the last row beyond the scrollbar's own height (and the frame's border). The grid
    // measures its rows after the first paint, so give it a moment to settle.
    await waitFor(() => {
      const last = rowsEls.reduce((m, r) => Math.max(m, r.getBoundingClientRect().bottom), 0);
      expect(root.getBoundingClientRect().bottom - last).toBeLessThanOrEqual(reserved + 3);
    }, { timeout: 10000 });
  },
};

export const ANumberColumnIsRightAlignedWithoutBeingToldSo: Story = {
  args: { columns: columns.map(({ numeric: _numeric, ...rest }) => rest) },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const header = within(canvasElement).getByText('2024').closest('.ag-header-cell') as HTMLElement;
    const cell = canvasElement.querySelector(`.ag-grid-scrolling-rows .ag-row [col-id="${header.getAttribute('col-id')}"]`) as HTMLElement;
    await expect(getComputedStyle(cell).textAlign).toBe('right');
    // The label column, whose values are text, is not.
    const label = canvasElement.querySelector('.ag-grid-pinned-left-cells .ag-cell') as HTMLElement;
    await expect(getComputedStyle(label).textAlign).not.toBe('right');
  },
};

export const NumbersAndHeadersAreRightAligned: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    for (const year of ['1990', '2000', '2010', '2024']) {
      const header = within(canvasElement).getByText(year).closest('.ag-header-cell') as HTMLElement;
      const cell = canvasElement.querySelector(`.ag-grid-scrolling-rows .ag-row [col-id="${header.getAttribute('col-id')}"]`) as HTMLElement;
      await expect(getComputedStyle(cell).textAlign).toBe('right');
      await expect(Math.abs(textRight(within(header).getByText(year)) - textRight(cell))).toBeLessThanOrEqual(1);
    }
  },
};

export const SortsThreeStates: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const header = within(canvasElement).getByText('2024').closest('.ag-header-cell') as HTMLElement;
    const label = within(header).getByText('2024');
    await userEvent.click(label);
    await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'ascending'));
    await userEvent.click(label);
    await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'descending'));
    await userEvent.click(label);
    await waitFor(() => expect(['none', null]).toContain(header.getAttribute('aria-sort')));
  },
};

/** Words whose letters are laid out on more than one line, in the text of every cell and header. */
const splitWords = (root: Element) => {
  const split: string[] = [];
  for (const el of root.querySelectorAll('.ag-cell, .ag-header-cell')) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (const match of text.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index!); range.setEnd(node, match.index! + match[0].length);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) split.push(match[0]);
      }
    }
  }
  return split;
};

export const NoWordIsEverSplit: Story = {
  tags: ['both-scrollbar-modes'],
  decorators: [frame('min(100%, 320px)')],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.ag-header-cell').length).toBeGreaterThan(1));
    // At 320px: no word is broken across lines in a label or a header, and the label column is at least as wide as its longest word.
    await waitFor(() => expect(splitWords(canvasElement)).toEqual([]), { timeout: 6000 });
    const pinned = canvasElement.querySelector('.ag-header-cell') as HTMLElement;
    const longest = Math.max(...rows.flatMap((r) => r.indicator.split(/\s+/)).map((w) => { const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap'; probe.textContent = w; pinned.appendChild(probe); const width = probe.getBoundingClientRect().width; probe.remove(); return width; }));
    await expect(pinned.getBoundingClientRect().width).toBeGreaterThanOrEqual(longest);
    // When two number columns cannot fit beside the label, one shows and the rest scroll: the page itself does not.
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
    // Nothing is covered by the scrollbar or cut off, at 320 as at 390.
    await expectNothingClipped(canvasElement);
  },
};

export const HeaderUnitSitsOnItsOwnLine: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const header = within(canvasElement).getByText('Change since 1990').closest('.ag-header-cell') as HTMLElement;
    const name = within(header).getByText('Change since 1990');
    const unit = within(header).getByText('per cent');
    await expect(unit.getBoundingClientRect().top).toBeGreaterThanOrEqual(name.getBoundingClientRect().bottom - 1);
    // Quieter than the name: a lighter weight (the sizes meet at the 12px floor).
    await expect(Number(getComputedStyle(unit).fontWeight)).toBeLessThan(Number(getComputedStyle(name).fontWeight));
  },
};

export const NoStripWhenNothingScrolls: Story = {
  tags: ['both-scrollbar-modes'],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    // Columns that fit have no horizontal scrollbar, so no height is kept for one below the rows.
    await waitFor(() => {
      const root = canvasElement.querySelector('.ag-root-wrapper') as HTMLElement;
      const last = Math.max(...[...canvasElement.querySelectorAll('.ag-grid-scrolling-rows .ag-row')].map((r) => r.getBoundingClientRect().bottom));
      expect(root.getBoundingClientRect().bottom - last).toBeLessThanOrEqual(3);
    }, { timeout: 6000 });
  },
};

export const FirstColumnIsPinned: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await expect(canvasElement.querySelector('.ag-cell-last-left-pinned')).not.toBeNull();
  },
};

export const SelectingARowReportsIt: Story = {
  args: { onRowSelected: fn() },
  play: async ({ canvasElement, args }) => {
    await ready(canvasElement);
    await userEvent.click(canvasElement.querySelector('.ag-grid-scrolling-rows .ag-row .ag-cell') as HTMLElement);
    await waitFor(() => expect(args.onRowSelected).toHaveBeenCalledOnce());
    await expect(canvasElement.querySelector('.ag-row-selected')).not.toBeNull();
  },
};

export const EmptyStateSaysWhyAndOffersTheWayOut: Story = {
  args: { rows: [], emptyMessage: 'No indicators match these filters.', emptyAction: { label: 'Clear filters', onClick: fn() } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByText('No indicators match these filters.')).toBeInTheDocument());
    await userEvent.click(canvas.getByRole('button', { name: 'Clear filters' }));
    await expect(args.emptyAction!.onClick).toHaveBeenCalledOnce();
  },
};

export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('.ag-overlay-loading-wrapper, .ag-overlay')).not.toBeNull());
  },
};

export const PhoneWidthFillsAndKeepsTwoNumberColumnsBesideTheLabel: Story = {
  tags: ['both-scrollbar-modes'],
  decorators: [frame('min(100%, 390px)')],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const wrapEl = canvasElement.querySelector('.ag-root-wrapper') as HTMLElement;
    const holder = (wrapEl.closest('[role="region"]') as HTMLElement).getBoundingClientRect();
    // The grid fills its container's width.
    await expect(Math.abs(wrapEl.getBoundingClientRect().right - holder.right)).toBeLessThanOrEqual(2);
    // The label is capped and wraps; at least two number columns are fully visible beside it.
    const view = (canvasElement.querySelector('.ag-grid-viewport') as HTMLElement).getBoundingClientRect();
    const seen = [...canvasElement.querySelectorAll('.ag-header-cell:not(.ag-column-first)')].filter((h) => { const r = h.getBoundingClientRect(); return r.left >= view.left - 1 && r.right <= view.right + 1; });
    await expect(seen.length).toBeGreaterThanOrEqual(2);
    // Wrapped labels use the text step's line height, and nothing overflows its row.
    const lineHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--syn-type-text-sm-line')) * parseFloat(getComputedStyle(document.documentElement).fontSize);
    let wrapped = 0;
    for (const cell of canvasElement.querySelectorAll('.ag-grid-pinned-left-cells .ag-cell')) {
      const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode()!;
      const range = document.createRange(); range.selectNodeContents(text);
      const tops = [...new Set([...range.getClientRects()].map((r) => Math.round(r.top)))].sort((a, b) => a - b);
      if (tops.length > 1) { wrapped += 1; await expect(Math.abs(tops[1] - tops[0] - lineHeight)).toBeLessThanOrEqual(1); }
    }
    await expect(wrapped).toBeGreaterThan(0);
    await expectNothingClipped(canvasElement);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};

export const NarrowScrollsInsideItsRegionAndKeepsTheFirstColumn: Story = {
  tags: ['both-scrollbar-modes'],
  decorators: [frame('min(100%, 390px)')],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
    const viewport = canvasElement.querySelector('.ag-body-horizontal-scroll-viewport') as HTMLElement;
    await waitFor(() => expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth));
    await expect(canvasElement.querySelector('.ag-cell-last-left-pinned')).not.toBeNull();
    // The check above only means something where scrollbars take space, so the test browser must show them.
    await waitFor(() => expect((canvasElement.querySelector('.ag-root > .ag-body-horizontal-scroll') as HTMLElement).offsetHeight).toBeGreaterThan(0), { timeout: 4000 });
    await expectNothingClipped(canvasElement);
  },
};

export const Tidewater: Story = { globals: { theme: 'tidewater' } };
export const Night: Story = { globals: { theme: 'night' } };

export const ATableThatScrollsSaysSoBesideItsCaption: Story = {
  tags: ['both-scrollbar-modes'],
  decorators: [frame('min(100%, 390px)')],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const viewport = canvasElement.querySelector('.ag-body-horizontal-scroll-viewport') as HTMLElement;
    await waitFor(() => expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth));
    const hint = await within(canvasElement).findByText(/scroll sideways/i);
    // Between the caption and the grid, outside the scrolling area, so it stays in view as the columns move.
    const grid = canvasElement.querySelector('.ag-root-wrapper') as HTMLElement;
    await expect(hint.getBoundingClientRect().bottom).toBeLessThanOrEqual(grid.getBoundingClientRect().top + 1);
    await expect(grid.contains(hint)).toBe(false);
  },
};

export const ATableThatFitsDoesNotMentionScrolling: Story = {
  decorators: [frame('min(100%, 62rem)')],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector('.ag-root-wrapper')).not.toBeNull());
    await expect(within(canvasElement).queryByText(/scroll sideways/i)).toBeNull();
  },
};

type Profile = { year: number; co2: number; perCapita: number; yoy: number; intensity: number };
const profile: Profile[] = [1990, 1991, 1992, 1993].map((year, i) => ({ year, co2: 2483.53 + i * 135, perCapita: 2.15 + i * 0.09, yoy: 3.1 - i, intensity: 1.24 - i * 0.02 }));

export const AHeaderThatWrapsIsNotCutOff: Story = {
  tags: ['both-scrollbar-modes'],
  args: {
    rows: profile as unknown as Row[],
    columns: [
      { key: 'year', header: 'Year', numeric: false, format: (v: unknown) => String(v) },
      { key: 'co2', header: 'CO₂ (MtCO₂)' },
      { key: 'perCapita', header: 'CO₂ per Capita (t/person)' },
      { key: 'yoy', header: 'YoY % Change' },
      { key: 'intensity', header: 'GHG Intensity (kg CO₂e/$ GDP)' },
    ] as unknown as DataTableColumn<Row>[],
  },
  decorators: [frame('min(100%, 390px)')],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    // However many lines a header takes, its text stays inside its cell, so the header grows to fit.
    await waitFor(() => {
      const cells = [...canvasElement.querySelectorAll<HTMLElement>('.ag-header-cell')];
      expect(cells.length).toBeGreaterThan(3);
      for (const cell of cells) {
        const text = cell.querySelector('span') as HTMLElement;
        const box = text.getBoundingClientRect();
        const own = cell.getBoundingClientRect();
        expect(box.top).toBeGreaterThanOrEqual(own.top - 1);
        expect(box.bottom).toBeLessThanOrEqual(own.bottom + 1);
      }
    }, { timeout: 4000 });
  },
};

type Reading = { name: string; total: number; change: number; share: number };
const readings: Reading[] = [
  { name: 'First', total: 2483.53, change: -4.47, share: 6.7 },
  { name: 'Second', total: 3351.2, change: 1.5, share: 12 },
  { name: 'Third', total: 700, change: -0.25, share: 2.17 },
];
const cellTexts = (el: HTMLElement, col: string) => [...el.querySelectorAll(`.ag-cell[col-id="${col}"]`)].map((c) => c.textContent);

export const NumbersShareOneNumberOfDecimalsDownAColumn: Story = {
  args: {
    rows: readings as unknown as Row[],
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'total', header: 'Total' },
      { key: 'change', header: 'Change' },
      { key: 'share', header: 'Share', decimals: 1 },
    ] as unknown as DataTableColumn<Row>[],
  },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await waitFor(() => {
      // The most decimals any value in the column has, kept for every value in it.
      expect(cellTexts(canvasElement, 'total')).toEqual(['2,483.53', '3,351.20', '700.00']);
      // A column that says how many decimals it has is written to that many.
      expect(cellTexts(canvasElement, 'share')).toEqual(['6.7', '12.0', '2.2']);
    });
  },
};

export const ANegativeNumberUsesTheTrueMinus: Story = {
  args: {
    rows: readings as unknown as Row[],
    columns: [{ key: 'name', header: 'Name' }, { key: 'change', header: 'Change' }] as unknown as DataTableColumn<Row>[],
  },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await waitFor(() => expect(cellTexts(canvasElement, 'change')).toEqual(['−4.47', '1.50', '−0.25']));
  },
};

/** The height a CSS length takes, resolved from the page's own tokens. */
const lengthOf = (css: string) => {
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;visibility:hidden;height:${css}`;
  document.body.appendChild(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return px;
};

/** Compact density sets the header and every row to the text's line height plus one step of space: shorter than the default, and nothing cut off. */
export const CompactDensityHasShorterRows: Story = {
  // No unit under a name, so no header is taller than one line.
  args: { density: 'compact', columns: columns.slice(0, 5) },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const compact = lengthOf('calc(var(--syn-type-text-sm-line) + var(--syn-space-2))');
    const comfortable = lengthOf('var(--syn-layout-control-height)');
    await expect(compact).toBeLessThan(comfortable);
    const row = canvasElement.querySelector('.ag-grid-scrolling-rows .ag-row') as HTMLElement;
    const header = canvasElement.querySelector('.ag-header-row') as HTMLElement;
    await waitFor(() => {
      expect(row.getBoundingClientRect().height).toBeCloseTo(compact, 0);
      expect(header.getBoundingClientRect().height).toBeCloseTo(compact, 0);
    }, { timeout: 10000 });
    await expectNothingClipped(canvasElement);
  },
};

/** A sticky bar over the table covers its header too: the grid's own layers stay inside it and never rise above the page's sticky layer. */
export const TheHeaderStaysUnderAStickyLayerOverTheTable: Story = {
  render: (args) => (
    <div style={{ position: 'relative' }}>
      <DataTable {...args} />
      <div data-syn-cover style={{ position: 'absolute', inset: '0 0 auto 0', height: '8rem', zIndex: 'var(--syn-layer-sticky)', background: 'var(--syn-color-surface-base)' }} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const header = canvasElement.querySelector('.ag-header') as HTMLElement;
    const cover = canvasElement.querySelector('[data-syn-cover]') as HTMLElement;
    const box = header.getBoundingClientRect();
    await expect(box.bottom).toBeLessThan(cover.getBoundingClientRect().bottom);
    await waitFor(() => expect(cover.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true));
  },
};

type Wide = Record<string, string | number>;
const wideColumns: DataTableColumn<Wide>[] = [
  { key: 'statistic', header: 'Statistic' },
  ...['Country', 'Year', 'Emissions', 'Per person', 'Population', 'Output', 'Total'].map((h) => ({ key: h.toLowerCase().replace(' ', '_'), header: h })),
];
const wideRows: Wide[] = Array.from({ length: 11 }, (_, i) => Object.fromEntries(wideColumns.map((c, j) => [c.key, j === 0 ? `row ${i + 1}` : 1234567890 + i * 1000 + j])));

/**
 * A table that fits its rows and also scrolls sideways is as tall as its header, rows and scrollbar: the height settles and does not keep
 * growing. Some versions of the grid library also put the scrollbar's class on the grid's root while it scrolls sideways, so the story does
 * that too: the scrollbar is the element that holds the scroll, not whichever element carries the class first.
 */
export const AFittedTableThatScrollsSidewaysHasAHeightThatSettles: Story = {
  tags: ['both-scrollbar-modes'],
  decorators: [frame('356px')],
  args: { columns: wideColumns as never, rows: wideRows as never, density: 'compact', maxVisibleRows: 14 },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const viewport = canvasElement.querySelector('.ag-body-horizontal-scroll-viewport') as HTMLElement;
    await waitFor(() => expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth));
    const region = canvasElement.querySelector('[role="region"]') as HTMLElement;
    (canvasElement.querySelector('.ag-root') as HTMLElement).classList.add('ag-body-horizontal-scroll');
    // Nudge the width so the table measures itself again.
    (canvasElement.firstElementChild as HTMLElement).style.width = '350px';
    const row = lengthOf('calc(var(--syn-type-text-sm-line) + var(--syn-space-2))');
    // Header, the rows, the scrollbar and the frame: far less than twice the rows, however long it is left to settle.
    const limit = row * (wideRows.length + 1) + 60;
    await new Promise((r) => setTimeout(r, 2500));
    await expect(region.getBoundingClientRect().height).toBeLessThan(limit);
    await expect(region.getBoundingClientRect().height).toBeGreaterThan(row * wideRows.length);
  },
};

// ---- Download CSV and column filters: both opt-in ----

/** Runs `trigger`, which should download one file, and returns its name and text. Nothing is saved: the download link's click is stopped before the browser acts on it. */
async function captureDownload(trigger: () => Promise<void>) {
  const blobs: Blob[] = [];
  const names: string[] = [];
  const create = URL.createObjectURL;
  URL.createObjectURL = (object: Blob | MediaSource) => { if (object instanceof Blob) blobs.push(object); return create.call(URL, object); };
  const stop = (event: Event) => {
    const link = event.target instanceof HTMLAnchorElement ? event.target : null;
    if (link?.download) { names.push(link.download); event.preventDefault(); event.stopPropagation(); }
  };
  document.addEventListener('click', stop, true);
  try {
    await trigger();
    await waitFor(() => expect(blobs).toHaveLength(1));
    return { name: names[0], text: (await blobs[0].text()).replace(/^\uFEFF/, '') };
  } finally {
    URL.createObjectURL = create;
    document.removeEventListener('click', stop, true);
  }
}

const downloadButton = (canvasElement: HTMLElement) => within(canvasElement).getByRole('button', { name: /^Download CSV/ });
const lines = (text: string) => text.split(/\r?\n/).filter(Boolean);

export const NeitherAButtonNorFiltersUnlessAskedFor: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await expect(within(canvasElement).queryByRole('button', { name: /Download CSV/ })).toBeNull();
    await expect(within(canvasElement).queryAllByRole('button', { name: /^Filter / })).toHaveLength(0);
  },
};

export const ADownloadButtonExportsTheRowsAsTheTableShowsThem: Story = {
  args: { exportFileName: 'indicators' },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const file = await captureDownload(async () => { await userEvent.click(downloadButton(canvasElement)); });
    await expect(file.name).toBe('indicators.csv');
    const [header, first, second] = lines(file.text);
    // The header is each column's name, with its unit, and the cells are written as the table writes them.
    await expect(header).toBe('"Indicator","1990","2000","2010","2024","Change since 1990 (per cent)"');
    await expect(first).toMatch(/^"Total CO₂ emissions \(MtCO₂\)",/);
    await expect(first).toMatch(/"\+9\.0%"$/);
    await expect(second).toMatch(/"−16\.9%"$/);
    await expect(lines(file.text)).toHaveLength(rows.length + 1);
  },
};

export const TheExportFollowsTheSortOrder: Story = {
  args: { exportFileName: 'sorted' },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const header = within(canvasElement).getByText('2024').closest('.ag-header-cell') as HTMLElement;
    await userEvent.click(within(header).getByText('2024'));
    await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'ascending'));
    const file = await captureDownload(async () => { await userEvent.click(downloadButton(canvasElement)); });
    // 2024 ascending: emissions per unit of output (0.27) first, total emissions (449) last.
    await expect(lines(file.text)[1]).toMatch(/^"Emissions per unit of output"/);
    await expect(lines(file.text).at(-1)).toMatch(/^"Total CO₂ emissions/);
  },
};

export const ACellASpreadsheetWouldRunAsAFormulaIsNeutralised: Story = {
  args: {
    exportFileName: 'safe',
    rows: [
      { indicator: '=HYPERLINK("http://example.com","Open")', y1990: 1, y2000: 2, y2010: 3, y2024: 4, change: -1.5 },
      { indicator: '+1+1', y1990: 1, y2000: 2, y2010: 3, y2024: 4, change: 2 },
      { indicator: '@cmd', y1990: 1, y2000: 2, y2010: 3, y2024: 4, change: 2 },
      { indicator: 'An ordinary label', y1990: 1, y2000: 2, y2010: 3, y2024: 4, change: 2 },
    ],
  },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const file = await captureDownload(async () => { await userEvent.click(downloadButton(canvasElement)); });
    await expect(file.text).toContain(`"'=HYPERLINK(`);
    await expect(file.text).toContain(`"'+1+1"`);
    await expect(file.text).toContain(`"'@cmd"`);
    await expect(file.text).toContain('"An ordinary label"');
    // A negative change is written with the true minus, which is no formula, and is left alone.
    await expect(file.text).toContain('"−1.5%"');
  },
};

export const TheDownloadButtonNamesTheTableItExports: Story = {
  args: { exportFileName: 'indicators' },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const button = downloadButton(canvasElement);
    // The visible label is the start of the accessible name.
    await expect(button).toHaveAccessibleName(`Download CSV: ${CAPTION}`);
    await expect(button).toHaveTextContent('Download CSV');
  },
};

const filterButton = (canvasElement: HTMLElement, column: string) => within(canvasElement).getByRole('button', { name: new RegExp(`^Filter ${column}`) });
/** The rows the grid is drawing (it draws only the rows the filters let through). */
const shownRows = (canvasElement: HTMLElement) => new Set([...canvasElement.querySelectorAll('.ag-row')].map((row) => row.getAttribute('row-id'))).size;

export const FilterButtonsAppearOnEveryColumnWhenTheTableAsksForThem: Story = {
  args: { filterable: true },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    for (const column of ['Indicator', '1990', '2000', '2010', '2024', 'Change since 1990']) await expect(filterButton(canvasElement, column)).toBeInTheDocument();
  },
};

export const ATextFilterNarrowsTheRowsAndTheTableReportsIt: Story = {
  args: { filterable: true, onFilterChange: fn() },
  play: async ({ canvasElement, args }) => {
    await ready(canvasElement);
    await waitFor(() => expect(args.onFilterChange).toHaveBeenCalledWith(expect.objectContaining({ active: false, shown: 5, loaded: 5 })));
    await userEvent.click(filterButton(canvasElement, 'Indicator'));
    const input = await within(canvasElement.ownerDocument.body).findByRole('textbox', { name: /filter value/i });
    await userEvent.type(input, 'emissions');
    await waitFor(() => expect(shownRows(canvasElement)).toBe(3));
    await waitFor(() => expect(args.onFilterChange).toHaveBeenLastCalledWith(expect.objectContaining({ active: true, shown: 3, loaded: 5 })));
    // The column is now filtered, in words as well as on the glyph.
    await expect(within(canvasElement).getByRole('button', { name: 'Filter Indicator, filtered' })).toBeInTheDocument();
    // clear() takes every filter away.
    const last = (args.onFilterChange as ReturnType<typeof fn>).mock.lastCall![0] as { clear: () => void };
    last.clear();
    await waitFor(() => expect(shownRows(canvasElement)).toBe(5));
    await waitFor(() => expect(args.onFilterChange).toHaveBeenLastCalledWith(expect.objectContaining({ active: false, shown: 5, loaded: 5 })));
    await expect(within(canvasElement).getByRole('button', { name: 'Filter Indicator' })).toBeInTheDocument();
  },
};

export const ANumberColumnFiltersByNumber: Story = {
  args: { filterable: true, onFilterChange: fn() },
  play: async ({ canvasElement, args }) => {
    await ready(canvasElement);
    await userEvent.click(filterButton(canvasElement, '1990'));
    const input = await within(canvasElement.ownerDocument.body).findByRole('spinbutton', { name: /filter value/i });
    await userEvent.type(input, '7.7');
    await waitFor(() => expect(args.onFilterChange).toHaveBeenLastCalledWith(expect.objectContaining({ active: true, shown: 1, loaded: 5 })));
  },
};

export const AColumnCanOptOutOfFilters: Story = {
  args: { filterable: true, columns: columns.map((c) => (c.key === 'change' ? { ...c, filterable: false } : c)) },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await expect(within(canvasElement).queryByRole('button', { name: /^Filter Change since 1990/ })).toBeNull();
    await expect(filterButton(canvasElement, '2024')).toBeInTheDocument();
  },
};

export const AFilterOpensFromTheKeyboard: Story = {
  args: { filterable: true },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    filterButton(canvasElement, 'Indicator').focus();
    await userEvent.keyboard('{Enter}');
    await expect(await within(canvasElement.ownerDocument.body).findByRole('textbox', { name: /filter value/i })).toBeInTheDocument();
  },
};

export const FiltersAndTheDownloadButtonTogether: Story = {
  globals: { theme: 'night' },
  args: { filterable: true, exportFileName: 'indicators' },
};

export const AHeaderASpreadsheetWouldRunAsAFormulaIsNeutralised: Story = {
  args: { exportFileName: 'headers', columns: [{ key: 'indicator', header: '=1+1' }, { key: 'y1990', header: '@year', numeric: true }] as never },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const file = await captureDownload(async () => { await userEvent.click(downloadButton(canvasElement)); });
    await expect(lines(file.text)[0]).toBe(`"'=1+1","'@year"`);
  },
};

export const AFilterWorksInATableInsideADialog: Story = {
  args: { filterable: true, onFilterChange: fn() },
  render: (args) => (
    <Modal open onClose={() => {}} title="Indicators">
      <DataTable {...args} />
    </Modal>
  ),
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole('dialog');
    await waitFor(() => expect(dialog.querySelector('.ag-row')).not.toBeNull(), { timeout: 10000 });
    await userEvent.click(within(dialog).getByRole('button', { name: /^Filter Indicator/ }));
    // The filter is inside the dialog, so it is not inert with the page behind, and it takes typing.
    const input = await within(dialog).findByRole('textbox', { name: /filter value/i });
    await userEvent.type(input, 'emissions');
    await waitFor(() => expect(args.onFilterChange).toHaveBeenLastCalledWith(expect.objectContaining({ active: true, shown: 3, loaded: 5 })));
  },
};

const closeSpy = fn();

export const EscapeInAFilterClosesTheFilterAndNotTheDialog: Story = {
  args: { filterable: true },
  render: (args) => (
    <Modal open onClose={closeSpy} title="Indicators">
      <DataTable {...args} />
    </Modal>
  ),
  play: async ({ canvasElement }) => {
    closeSpy.mockClear();
    const dialog = await within(canvasElement.ownerDocument.body).findByRole('dialog');
    await waitFor(() => expect(dialog.querySelector('.ag-row')).not.toBeNull(), { timeout: 10000 });
    await userEvent.click(within(dialog).getByRole('button', { name: /^Filter Indicator/ }));
    const input = await within(dialog).findByRole('textbox', { name: /filter value/i });
    await userEvent.type(input, 'emi');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(dialog).queryByRole('textbox', { name: /filter value/i })).toBeNull());
    await expect(closeSpy).not.toHaveBeenCalled();
  },
};

export const EscapeOnTheFilterButtonStillClosesTheDialog: Story = {
  args: { filterable: true },
  render: (args) => (
    <Modal open onClose={closeSpy} title="Indicators">
      <DataTable {...args} />
    </Modal>
  ),
  play: async ({ canvasElement }) => {
    closeSpy.mockClear();
    const dialog = await within(canvasElement.ownerDocument.body).findByRole('dialog');
    await waitFor(() => expect(dialog.querySelector('.ag-row')).not.toBeNull(), { timeout: 10000 });
    within(dialog).getByRole('button', { name: /^Filter Indicator/ }).focus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(closeSpy).toHaveBeenCalled());
  },
};

export const TabMovesFromOneFilterButtonToTheNext: Story = {
  args: { filterable: true },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    filterButton(canvasElement, '1990').focus();
    await userEvent.tab();
    await expect(document.activeElement).toBe(filterButton(canvasElement, '2000'));
    await userEvent.tab({ shift: true });
    await expect(document.activeElement).toBe(filterButton(canvasElement, '1990'));
  },
};

export const FocusReturnsToTheFilterButtonWhenEscapeClosesTheFilter: Story = {
  args: { filterable: true },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await userEvent.click(filterButton(canvasElement, '2010'));
    await within(canvasElement.ownerDocument.body).findByRole('spinbutton', { name: /filter value/i });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(canvasElement).queryByRole('spinbutton', { name: /filter value/i })).toBeNull());
    await expect(document.activeElement).toBe(filterButton(canvasElement, '2010'));
  },
};

export const FilterButtonsAreReachedWithTabFromOutsideTheTable: Story = {
  args: { filterable: true },
  decorators: [(Story) => (<><button type="button">Before the table</button><Story /></>)],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    within(canvasElement).getByRole('button', { name: 'Before the table' }).focus();
    // Tab goes into the table and reaches the first filter button within a few presses, then moves from button to button.
    let presses = 0;
    while (document.activeElement !== filterButton(canvasElement, 'Indicator') && presses < 5) { await userEvent.tab(); presses += 1; }
    await expect(document.activeElement).toBe(filterButton(canvasElement, 'Indicator'));
    await userEvent.tab();
    await expect(document.activeElement).toBe(filterButton(canvasElement, '1990'));
    await userEvent.keyboard('{Enter}');
    await expect(await within(canvasElement.ownerDocument.body).findByRole('spinbutton', { name: /filter value/i })).toBeInTheDocument();
  },
};
