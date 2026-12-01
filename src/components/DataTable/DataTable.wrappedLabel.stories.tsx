import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { DataTable, type DataTableColumn } from './DataTable';
import type { GridDensity } from '../../grid/params';

type Row = { country: string; emissions: number; share: number };
const rows: Row[] = [
  { country: 'Afghanistan', emissions: 12.4, share: 0.03 },
  { country: 'Saint Vincent and the Grenadines', emissions: 0.9, share: 0 },
  { country: 'Chad', emissions: 1.1, share: 0.01 },
];
const columns: DataTableColumn<Row>[] = [
  { key: 'country', header: 'Country' },
  { key: 'emissions', header: 'Emissions', unit: 'MtCO₂', numeric: true },
  { key: 'share', header: 'Share', unit: 'per cent', numeric: true },
];

const meta: Meta<typeof DataTable<Row>> = { title: 'Data/DataTable wrapped label', component: DataTable };
export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelectorAll('.ag-row').length).toBeGreaterThan(2), { timeout: 10000 });
/** The row that holds a label: its height, and the vertical middle of the label's text and of the text of the cell beside it. */
const rowOf = (el: HTMLElement, label: string) => {
  const cell = [...el.querySelectorAll<HTMLElement>('.ag-cell[col-id="country"]')].find((c) => c.textContent === label)!;
  const row = cell.closest('.ag-row') as HTMLElement;
  const middle = (node: HTMLElement) => { const range = document.createRange(); range.selectNodeContents(node); const r = range.getBoundingClientRect(); return (r.top + r.bottom) / 2 - row.getBoundingClientRect().top; };
  const beside = row.querySelector<HTMLElement>('.ag-cell[col-id="emissions"]')!;
  return { height: Math.round(row.getBoundingClientRect().height), label: middle(cell), beside: middle(beside) };
};

const Pair = ({ density }: { density: GridDensity }) => (
  <div style={{ display: 'grid', gap: 'var(--syn-space-5)', padding: 'var(--syn-space-4)' }}>
    <section aria-label="Wide" style={{ width: '48rem' }}><DataTable<Row> columns={columns} rows={rows} caption="Room for every label on one line" density={density} /></section>
    <section aria-label="Narrow" style={{ width: '17rem' }}><DataTable<Row> columns={columns} rows={rows} caption="A first column narrower than its longest label" density={density} /></section>
  </div>
);

const checks = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const wide = () => canvas.getByRole('region', { name: 'Wide' });
  const narrow = () => canvas.getByRole('region', { name: 'Narrow' });
  await ready(wide());
  await ready(narrow());
  await waitFor(() => {
    // The narrow table wraps its long label: that row is taller than the others.
    expect(rowOf(narrow(), 'Saint Vincent and the Grenadines').height).toBeGreaterThan(rowOf(narrow(), 'Chad').height);
    // A label that fits on one line fills its row exactly as it does where nothing wraps: the same row height, and its text level with the text of the cell beside it.
    const alone = rowOf(wide(), 'Afghanistan');
    const wrapped = rowOf(narrow(), 'Afghanistan');
    expect(wrapped.height).toBe(alone.height);
    expect(Math.abs(wrapped.label - wrapped.beside)).toBeLessThanOrEqual(1);
    expect(rowOf(narrow(), 'Chad').height).toBe(alone.height);
  });
};

export const AOneLineLabelInAFirstColumnThatWrapsFillsItsRowLikeTheCellsBesideIt: Story = {
  render: () => <Pair density="comfortable" />,
  play: async ({ canvasElement }) => checks(canvasElement),
};

export const InACompactTableToo: Story = {
  render: () => <Pair density="compact" />,
  play: async ({ canvasElement }) => checks(canvasElement),
};
