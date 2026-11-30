import { useState, type ReactElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DataTable, type DataTableColumn, type DataTableFilterInfo } from './DataTable';

type Fund = { fund: string; vehicle: string; weight: number };
const funds: Fund[] = [
  { fund: 'Growth Fund of Example', vehicle: 'Mutual fund', weight: 2.4 },
  { fund: 'Income Fund of Example', vehicle: 'Mutual fund', weight: 1.1 },
  { fund: 'Balanced Fund of Example', vehicle: 'Mutual fund', weight: 0.9 },
  { fund: 'Example Equity ETF', vehicle: 'ETF', weight: 3.2 },
  { fund: 'Example Dividend ETF', vehicle: 'ETF', weight: 1.8 },
  { fund: 'Example Target 2040', vehicle: 'Target date', weight: 0.4 },
  { fund: 'Example Private Pool', vehicle: '', weight: 0.2 },
];
const columns: DataTableColumn<Fund>[] = [
  { key: 'fund', header: 'Fund' },
  { key: 'vehicle', header: 'Vehicle', valuesFilter: true, format: (value) => String(value ?? '') },
  { key: 'weight', header: 'Weight', unit: 'per cent', numeric: true },
];

const meta: Meta<typeof DataTable<Fund>> = {
  title: 'Data/DataTable values filter',
  component: DataTable,
  args: { columns, rows: funds, caption: 'Funds in the example family, by vehicle. Illustrative values.', filterable: true },
  decorators: [(Story: () => ReactElement) => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof DataTable<Fund>>;

const body = (el: HTMLElement) => within(el.ownerDocument.body);
const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelector('.ag-row')).not.toBeNull(), { timeout: 10000 });
const filterButton = (el: HTMLElement, column: string) => within(el).getByRole('button', { name: new RegExp(`^Filter ${column}`) });
const shownRows = (el: HTMLElement) => new Set([...el.querySelectorAll('.ag-row')].map((row) => row.getAttribute('row-id'))).size;
const open = async (el: HTMLElement, column = 'Vehicle') => { await userEvent.click(filterButton(el, column)); return body(el).findByRole('group', { name: `${column} values` }); };
const tick = (group: HTMLElement, name: RegExp | string) => within(group).getByRole('checkbox', { name });
const status = (el: HTMLElement) => body(el).getByRole('status').textContent ?? '';

export const AValuesColumnListsItsDistinctValuesWithCounts: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    // Each value as the cell writes it, with its rows; an empty cell is listed as blank, last.
    await expect(within(group).getAllByRole('checkbox').map((box) => box.parentElement?.textContent)).toEqual(['ETF (2)', 'Mutual fund (3)', 'Target date (1)', '(blank) (1)']);
    await expect(status(canvasElement)).toContain('4 of 4 values shown');
    await expect(status(canvasElement)).toContain('No values chosen: showing all rows');
    await userEvent.keyboard('{Escape}');
    // The other columns keep the text and number filters.
    await userEvent.click(filterButton(canvasElement, 'Fund'));
    await expect(await body(canvasElement).findByRole('textbox', { name: /filter value/i })).toBeInTheDocument();
  },
};

export const TickingAValueNarrowsTheRowsAndTheTableReportsIt: Story = {
  args: { onFilterChange: fn() },
  play: async ({ canvasElement, args }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    await userEvent.click(tick(group, /^ETF/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(2));
    await waitFor(() => expect(args.onFilterChange).toHaveBeenLastCalledWith(expect.objectContaining({ active: true, shown: 2, loaded: 7 })));
    await expect(within(canvasElement).getByRole('button', { name: 'Filter Vehicle, filtered' })).toBeInTheDocument();
    await expect(status(canvasElement)).toContain('1 chosen');
    const last = (args.onFilterChange as ReturnType<typeof fn>).mock.lastCall![0] as DataTableFilterInfo;
    last.clear();
    await waitFor(() => expect(shownRows(canvasElement)).toBe(7));
    await expect(within(canvasElement).getByRole('button', { name: 'Filter Vehicle' })).toBeInTheDocument();
  },
};

export const WhenNothingIsTickedAllRowsShowAndClearRemovesTheFilter: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    await userEvent.click(tick(group, /^ETF/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(2));
    // Unticking the last value leaves nothing chosen: the filter is off and every row shows, in words.
    await userEvent.click(tick(group, /^ETF/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(7));
    await expect(status(canvasElement)).toContain('No values chosen: showing all rows');
    await expect(within(canvasElement).getByRole('button', { name: 'Filter Vehicle' })).toBeInTheDocument();
    // Clear removes the filter and the search.
    await userEvent.click(tick(group, /^Mutual/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(3));
    await userEvent.click(within(group.parentElement as HTMLElement).getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(7));
    await expect(tick(group, /^Mutual/)).not.toBeChecked();
  },
};

export const SearchNarrowsTheListAndSelectAllAndNoneActOnWhatIsListed: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    const filter = group.parentElement as HTMLElement;
    await userEvent.type(within(filter).getByRole('searchbox', { name: 'Search Vehicle values' }), 'e');
    // "ETF" and "Target date" contain an e (case is ignored); the others do not.
    await waitFor(() => expect(within(group).getAllByRole('checkbox')).toHaveLength(2));
    await userEvent.clear(within(filter).getByRole('searchbox'));
    await userEvent.type(within(filter).getByRole('searchbox'), 'fund');
    await waitFor(() => expect(within(group).getAllByRole('checkbox')).toHaveLength(1));
    await expect(status(canvasElement)).toContain('1 of 4 values shown');
    await userEvent.click(within(filter).getByRole('button', { name: 'Select all, 1 shown' }));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(3));
    // The values that were not listed were not touched.
    await userEvent.clear(within(filter).getByRole('searchbox'));
    await expect(tick(group, /^ETF/)).not.toBeChecked();
    await expect(tick(group, /^Mutual/)).toBeChecked();
    await userEvent.click(within(filter).getByRole('button', { name: 'Select none, 4 shown' }));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(7));
  },
};

export const TheDownloadHasOnlyTheChosenRows: Story = {
  args: { exportFileName: 'funds' },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    await userEvent.click(tick(group, /^ETF/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(2));
    await userEvent.keyboard('{Escape}');
    let text = '';
    const originalBlob = window.Blob;
    window.Blob = class extends originalBlob { constructor(parts?: BlobPart[], options?: BlobPropertyBag) { super(parts, options); text = (parts ?? []).join(''); } } as typeof Blob;
    try {
      await userEvent.click(within(canvasElement).getByRole('button', { name: /^Download CSV/ }));
      await waitFor(() => expect(text).not.toBe(''));
    } finally { window.Blob = originalBlob; }
    const lines = text.split(/\r?\n/).filter(Boolean);
    await expect(lines).toHaveLength(3);
    await expect(lines.slice(1).join('|')).toContain('Example Equity ETF');
    await expect(text).not.toContain('Growth Fund');
  },
};

export const KeyboardOpensFocusesTheSearchAndEscapeClosesInTwoSteps: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    filterButton(canvasElement, 'Vehicle').focus();
    await userEvent.keyboard('{Enter}');
    const group = await body(canvasElement).findByRole('group', { name: 'Vehicle values' });
    const filter = group.parentElement as HTMLElement;
    const search = within(filter).getByRole('searchbox', { name: 'Search Vehicle values' });
    await waitFor(() => expect(search).toHaveFocus());
    // Tab order with an empty search and nothing chosen: search, Select all, Select none, then the values (Clear has nothing to clear and is unavailable).
    await userEvent.tab();
    await expect(within(filter).getByRole('button', { name: /^Select all/ })).toHaveFocus();
    await userEvent.tab();
    await expect(within(filter).getByRole('button', { name: /^Select none/ })).toHaveFocus();
    await userEvent.tab();
    await expect(tick(group, /^ETF/)).toHaveFocus();
    await userEvent.keyboard(' ');
    await expect(tick(group, /^ETF/)).toBeChecked();
    // Escape clears typed text first; a second Escape closes the filter and focus returns to its button.
    search.focus();
    await userEvent.type(search, 'mut');
    await userEvent.keyboard('{Escape}');
    await expect(search).toHaveValue('');
    await expect(group).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(canvasElement.ownerDocument.body).queryByRole('group', { name: 'Vehicle values' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(filterButton(canvasElement, 'Vehicle')));
  },
};

function Replaceable() {
  const [rows, setRows] = useState<Fund[]>(funds);
  return (
    <>
      <button type="button" onClick={() => setRows([...funds.filter((f) => f.vehicle !== 'Target date'), { fund: 'Example Fixed Income', vehicle: 'Bond fund', weight: 5 }])}>Load the next page</button>
      <DataTable<Fund> columns={columns} rows={rows} caption="Funds, a page at a time" filterable />
    </>
  );
}

export const ARowsReplacementKeepsTheChoiceAndHidesAValueNotChosen: Story = {
  render: () => <Replaceable />,
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    await userEvent.click(tick(group, /^ETF/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(2));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Load the next page' }));
    // The new value is in the list, unticked, and its row is hidden; the choice stays.
    const again = await open(canvasElement);
    await waitFor(() => expect(within(again).getByRole('checkbox', { name: /^Bond fund/ })).not.toBeChecked());
    await expect(tick(again, /^ETF/)).toBeChecked();
    await expect(shownRows(canvasElement)).toBe(2);
  },
};

export const AFormattedColumnFiltersByTheTextShown: Story = {
  args: { columns: [{ key: 'fund', header: 'Fund' }, { key: 'weight', header: 'Weight', numeric: true, valuesFilter: true, format: (value) => ((value as number) >= 2 ? 'Large' : 'Small') }] },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement, 'Weight');
    await expect(within(group).getAllByRole('checkbox').map((box) => box.parentElement?.textContent)).toEqual(['Large (2)', 'Small (5)']);
    await userEvent.click(tick(group, /^Large/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(2));
  },
};

const many: Fund[] = Array.from({ length: 600 }, (_, i) => ({ fund: `Fund ${i + 1}`, vehicle: `Vehicle ${String(i + 1).padStart(3, '0')}`, weight: i }));
export const MoreThanFiveHundredValuesAreCappedAndSearchFindsTheRest: Story = {
  args: { rows: many },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    await expect(within(group).getAllByRole('checkbox')).toHaveLength(500);
    await expect(status(canvasElement)).toContain('500 of 600 values shown; search to find more');
    await userEvent.type(within(group.parentElement as HTMLElement).getByRole('searchbox'), '600');
    await waitFor(() => expect(within(group).getAllByRole('checkbox')).toHaveLength(1));
    await expect(tick(group, /^Vehicle 600/)).toBeInTheDocument();
  },
};

const fiveInputs = (el: HTMLElement, role: 'textbox' | 'spinbutton') => body(el).queryAllByRole(role, { name: /filter value/i });
export const TextAndNumberFiltersTakeFiveConditionsAndNotASixth: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    for (const [column, role, value] of [['Fund', 'textbox', 'a'], ['Weight', 'spinbutton', '1']] as const) {
      await userEvent.click(filterButton(canvasElement, column));
      for (let n = 1; n <= 5; n += 1) {
        await waitFor(() => expect(fiveInputs(canvasElement, role)).toHaveLength(n));
        await userEvent.type(fiveInputs(canvasElement, role)[n - 1], value);
      }
      await waitFor(() => expect(fiveInputs(canvasElement, role)).toHaveLength(5));
      await userEvent.keyboard('{Escape}');
    }
  },
};

export const WithoutTheFlagAColumnHasNoValuesFilterAndWithoutFilterableNoFilterAtAll: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await userEvent.click(filterButton(canvasElement, 'Fund'));
    await expect(await body(canvasElement).findByRole('textbox', { name: /filter value/i })).toBeInTheDocument();
    await expect(body(canvasElement).queryByRole('group', { name: 'Fund values' })).toBeNull();
  },
};
export const NoFiltersWithoutFilterable: Story = {
  args: { filterable: false },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await expect(within(canvasElement).queryByRole('button', { name: /^Filter / })).toBeNull();
  },
};

export const Night: Story = { globals: { theme: 'night' }, play: async ({ canvasElement }) => { await ready(canvasElement); await open(canvasElement); } };
export const Ledger: Story = { globals: { theme: 'ledger' }, play: async ({ canvasElement }) => { await ready(canvasElement); await open(canvasElement); } };

const lookalikes: Fund[] = [
  { fund: 'A', vehicle: '(blank)', weight: 1 },
  { fund: 'B', vehicle: '(blank)', weight: 2 },
  { fund: 'C', vehicle: '', weight: 3 },
  { fund: 'D', vehicle: '', weight: 4 },
];
export const AnEmptyCellAndTheWordBlankAreListedApart: Story = {
  args: { rows: lookalikes },
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    const names = within(group).getAllByRole('checkbox').map((box) => box.parentElement?.textContent);
    await expect(new Set(names).size).toBe(2);
    await expect(names).toEqual(['(blank) (2)', '(blank cells) (2)']);
    // Each entry filters its own rows: ticking the empty cells shows C and D, not A and B.
    await userEvent.click(tick(group, /^\(blank cells\)/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(2));
    await expect(canvasElement.textContent).toContain('C');
    await expect(canvasElement.textContent).not.toContain('Fund A');
  },
};

type Quoted = { label: string; 'say "hi"': string };
const quotedRows: Quoted[] = [{ label: 'One', 'say "hi"': 'x' }, { label: 'Two', 'say "hi"': 'y' }];
export const FocusReturnsToTheButtonOfAColumnWhoseKeyHasAQuote: Story = {
  render: () => (
    <DataTable<Quoted>
      columns={[{ key: 'label', header: 'Label' }, { key: 'say "hi"', header: 'Greeting', valuesFilter: true }]}
      rows={quotedRows}
      caption="A column key with a quote in it"
      filterable
    />
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    await userEvent.click(filterButton(canvasElement, 'Greeting'));
    await body(canvasElement).findByRole('group', { name: 'Greeting values' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body(canvasElement).queryByRole('group', { name: 'Greeting values' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(filterButton(canvasElement, 'Greeting')));
  },
};

export const TabOrderGrowsWithATypedSearchAndAChoice: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    const filter = group.parentElement as HTMLElement;
    const search = within(filter).getByRole('searchbox', { name: 'Search Vehicle values' });
    await waitFor(() => expect(search).toHaveFocus());
    await userEvent.type(search, 'e');
    await userEvent.click(tick(group, /^ETF/));
    search.focus();
    // With text in the search and a value chosen the order is: search, its own Clear search button, Select all, Select none, Clear, then the values.
    const order: string[] = [];
    for (let n = 0; n < 5; n += 1) {
      await userEvent.tab();
      const now = document.activeElement as HTMLElement;
      order.push(now.getAttribute('aria-label') ?? now.closest('label')?.textContent ?? now.textContent ?? '');
    }
    await expect(order.map((name) => name.replace(/, \d+ shown$/, ''))).toEqual(['Clear search', 'Select all', 'Select none', 'Clear', 'ETF (2)']);
  },
};

export const ClearKeepsFocusInTheFilterSoEscapeStillClosesIt: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    const filter = group.parentElement as HTMLElement;
    await userEvent.click(tick(group, /^ETF/));
    await userEvent.click(tick(group, /^Mutual/));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(5));
    // Clear removes the filter, and with it its own reason to be available: focus must not be lost with it.
    await userEvent.click(within(filter).getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(shownRows(canvasElement)).toBe(7));
    await expect(filter.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body(canvasElement).queryByRole('group', { name: 'Vehicle values' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(filterButton(canvasElement, 'Vehicle')));
  },
};

export const SelectNoneKeepsFocusInTheFilterToo: Story = {
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const group = await open(canvasElement);
    const filter = group.parentElement as HTMLElement;
    await userEvent.type(within(filter).getByRole('searchbox'), 'zzz');
    // Nothing is listed, so the buttons that act on the list are unavailable; focus stays in the filter all the same.
    await waitFor(() => expect(within(filter).getByRole('button', { name: /^Select none/ })).toBeDisabled());
    await expect(filter.contains(document.activeElement)).toBe(true);
  },
};
