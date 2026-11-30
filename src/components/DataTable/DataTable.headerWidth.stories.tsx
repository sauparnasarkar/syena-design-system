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

const meta: Meta<typeof DataTable<Row>> = {
  title: 'Data/DataTable header width',
  component: DataTable,
  args: { columns, rows },
};
export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelectorAll('.ag-row').length).toBeGreaterThan(2), { timeout: 10000 });
/** The height of each header drawn, by column: a table that scrolls sideways draws only the columns in view, which may differ between the two. */
const headerHeights = (el: HTMLElement) => new Map([...el.querySelectorAll<HTMLElement>('.ag-header-cell')].map((cell) => [cell.getAttribute('col-id') ?? '', Math.round(cell.getBoundingClientRect().height)]));

/** The same table twice, once with filters and once without, at one width. */
const Pair = ({ width }: { width: string }) => (
  <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)', width }}>
    <section aria-label="Plain"><DataTable<Row> columns={columns} rows={rows} caption="Without filters" /></section>
    <section aria-label="Filtered"><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></section>
  </div>
);

const noTallerWithFilters = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await ready(canvas.getByRole('region', { name: 'Plain' }));
  await ready(canvas.getByRole('region', { name: 'Filtered' }));
  await waitFor(() => {
    const plain = headerHeights(canvas.getByRole('region', { name: 'Plain' }));
    const filtered = headerHeights(canvas.getByRole('region', { name: 'Filtered' }));
    const shared = [...plain.keys()].filter((id) => filtered.has(id));
    expect(shared.length).toBeGreaterThan(1);
    // Filter buttons take their own room: no header wraps to another line because of them.
    shared.forEach((id) => expect(filtered.get(id)!).toBeLessThanOrEqual(plain.get(id)!));
  });
};

export const FilterButtonsDoNotMakeAHeaderWrapFurtherAtDesktopWidth: Story = { render: () => <Pair width="min(100%, 62rem)" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };
export const FilterButtonsDoNotMakeAHeaderWrapFurtherAtAMediumWidth: Story = { render: () => <Pair width="44rem" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };
export const FilterButtonsDoNotMakeAHeaderWrapFurtherAtPhoneWidth: Story = { render: () => <Pair width="24rem" />, play: async ({ canvasElement }) => noTallerWithFilters(canvasElement) };

export const NoHeaderTextIsCoveredByAFilterButton: Story = {
  render: () => <div style={{ padding: 'var(--syn-space-4)', width: '44rem' }}><DataTable<Row> columns={columns} rows={rows} caption="With filters" filterable /></div>,
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    for (const cell of canvasElement.querySelectorAll<HTMLElement>('.ag-header-cell')) {
      const button = cell.querySelector('button');
      const text = cell.querySelector<HTMLElement>('[class*="headerText"]');
      if (!button || !text) continue;
      // Each word of the header ends before the button begins.
      const range = document.createRange();
      range.selectNodeContents(text);
      await expect(Math.ceil(range.getBoundingClientRect().right)).toBeLessThanOrEqual(Math.ceil(button.getBoundingClientRect().left));
    }
  },
};
