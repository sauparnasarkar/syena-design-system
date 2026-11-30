import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { DataTable, type DataTableColumn } from './DataTable';

type Row = { name: string; amount: number; note: string };

const meta: Meta<typeof DataTable<Row>> = { title: 'Data/DataTable column width', component: DataTable };
export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

const ready = (el: HTMLElement) => waitFor(() => expect(el.querySelector('.ag-row')).not.toBeNull(), { timeout: 10000 });
/** Every cell's text fits its cell: nothing is cut off or runs under the next column. */
const nothingClipped = (el: HTMLElement) => {
  for (const cell of el.querySelectorAll<HTMLElement>('.ag-cell')) {
    const text = cell.querySelector<HTMLElement>('span') ?? cell;
    expect(Math.ceil(text.scrollWidth)).toBeLessThanOrEqual(Math.ceil(cell.clientWidth));
  }
};

const columns: DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'amount', header: 'Amount', numeric: true },
  { key: 'note', header: 'Note' },
];

// Thirty long values of narrow letters, and one that is short in characters and wide in pixels: a sample of the longest in characters would not include it.
const narrow = Array.from({ length: 30 }, (_, i) => ({ name: `${'illliiiliilii'.repeat(2)}${String(i).padStart(2, 'l')}`, amount: i, note: 'ok' }));
const rows: Row[] = [...narrow, { name: 'WWWWWWWWWW', amount: 1234567.5, note: 'wide' }];

export const AValueShortInCharactersButWideInPixelsIsNotCutOff: Story = {
  args: { columns, rows, caption: 'Names of very different widths. Illustrative values.', maxVisibleRows: 40 },
  decorators: [(Story) => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><Story /></div>],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const wide = [...canvasElement.querySelectorAll<HTMLElement>('.ag-cell')].find((cell) => cell.textContent === 'WWWWWWWWWW');
    await expect(wide).toBeDefined();
    nothingClipped(canvasElement);
    // The word is not split across lines either: its cell is one line tall.
    await expect(Math.round(wide!.getBoundingClientRect().height)).toBeLessThanOrEqual(Math.round(canvasElement.querySelector<HTMLElement>('.ag-row')!.getBoundingClientRect().height) + 1);
  },
};

const many: Row[] = Array.from({ length: 20_000 }, (_, i) => ({ name: `Fund ${i}`, amount: i * 1000.5, note: i % 7 === 0 ? 'Reported late in the period' : 'ok' }));
export const TheWidthIsMeasuredFromASampleAndNotFromEveryCell: Story = {
  args: { columns, rows: many, caption: 'Twenty thousand rows. Illustrative values.', maxVisibleRows: 10 },
  decorators: [(Story) => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><Story /></div>],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    // Only the cells' own measurements are counted: the grid draws a screenful of rows and each measure is one call; measuring every cell would be over a hundred thousand.
    const before = measured;
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect(measured).toBe(before);
    await expect(measured).toBeLessThan(500);
  },
  beforeEach: () => {
    measured = 0;
    const original = CanvasRenderingContext2D.prototype.measureText;
    CanvasRenderingContext2D.prototype.measureText = function (this: CanvasRenderingContext2D, text: string) { measured += 1; return original.call(this, text); };
    return () => { CanvasRenderingContext2D.prototype.measureText = original; };
  },
};
let measured = 0;

export const NothingIsCutOffInATableOfOrdinaryValues: Story = {
  args: { columns, rows: [{ name: 'Growth Fund of Example', amount: 1250.5, note: 'Reported' }, { name: 'Example Equity ETF', amount: 3200, note: 'Late' }], caption: 'Two rows. Illustrative values.' },
  decorators: [(Story) => <div style={{ padding: 'var(--syn-space-4)', width: 'min(100%, 62rem)' }}><Story /></div>],
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    nothingClipped(canvasElement);
  },
};

// A numeric column whose format writes words: the longest value is not the widest.
type Coded = { code: string; value: number };
const codedColumns: DataTableColumn<Coded>[] = [
  { key: 'code', header: 'Code' },
  { key: 'value', header: 'Value', numeric: true, format: (v, row) => (row.code === 'wide' ? 'WWWWWWWW' : String(v)) },
];
const codedRows: Coded[] = [...Array.from({ length: 30 }, (_, i) => ({ code: `row ${i}`, value: 111111111 + i })), { code: 'wide', value: 1 }];
export const ANumericColumnWrittenAsWordsIsMeasuredFromWhatItWrites: StoryObj<typeof DataTable<Coded>> = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)', width: '13rem' }}>
      <DataTable<Coded> columns={codedColumns} rows={codedRows} caption="Values, one of them written as a word. Illustrative values." maxVisibleRows={40} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const wide = [...canvasElement.querySelectorAll<HTMLElement>('.ag-cell')].find((cell) => cell.textContent === 'WWWWWWWW');
    await expect(wide).toBeDefined();
    nothingClipped(canvasElement);
  },
};

// Twenty distinct values of six emoji families each: drawn narrow, but ranked wide if each character is counted on its own; and a word of Ws that really is wider.
type Shaped = { label: string };
const family = '👩\u200d👩\u200d👧\u200d👦';
const shapedRows: Shaped[] = [...Array.from({ length: 20 }, (_, i) => ({ label: `${family.repeat(6)}${String(i).padStart(2, '0')}` })), { label: 'W'.repeat(20) }];
export const ASequenceDrawnAsOneGlyphDoesNotDisplaceAWiderWord: StoryObj<typeof DataTable<Shaped>> = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)', width: '16rem' }}>
      <DataTable<Shaped> columns={[{ key: 'label', header: 'Label' }]} rows={shapedRows} caption="Values drawn in very different widths. Illustrative values." maxVisibleRows={40} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const wide = [...canvasElement.querySelectorAll<HTMLElement>('.ag-cell')].find((cell) => cell.textContent === 'W'.repeat(20));
    await expect(wide).toBeDefined();
    nothingClipped(canvasElement);
  },
};

// Figures are drawn with every digit as wide as the widest, but the canvas measures proportional digits: a long number of narrow digits (1s) looks narrower there than a
// shorter one of wide digits (8s), and is wider as drawn.
type Figure = { name: string; amount: number };
const figureRows: Figure[] = [
  ...Array.from({ length: 30 }, (_, i) => ({ name: `row ${i}`, amount: 8_888_888_888 + i * 11_111 })),
  { name: 'long', amount: 11_111_111_111_111 },
];
export const ALongNumberOfNarrowDigitsIsMeasuredAsDrawn: StoryObj<typeof DataTable<Figure>> = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)', width: '16rem' }}>
      <DataTable<Figure> columns={[{ key: 'name', header: 'Name' }, { key: 'amount', header: 'Amount', numeric: true }]} rows={figureRows} caption="Figures of ten and fourteen digits. Illustrative values." maxVisibleRows={40} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const long = [...canvasElement.querySelectorAll<HTMLElement>('.ag-cell')].find((cell) => cell.textContent === '11,111,111,111,111');
    await expect(long).toBeDefined();
    nothingClipped(canvasElement);
  },
};

// A figure format that writes digits next to letters: tabular digits kern against letters differently from the widest proportional digit, so the width has to come from
// laying the text out as the cell draws it.
type Mixed = { name: string; value: number };
const mixedRows: Mixed[] = [...Array.from({ length: 6 }, (_, i) => ({ name: `row ${i}`, value: i })), { name: 'long', value: 99 }];
export const FiguresNextToLettersAreMeasuredAsTheCellDrawsThem: StoryObj<typeof DataTable<Mixed>> = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)', width: '24rem' }}>
      <DataTable<Mixed>
        columns={[{ key: 'name', header: 'Name' }, { key: 'value', header: 'Value', numeric: true, format: (v) => '0f'.repeat(v === 99 ? 20 : 5) }]}
        rows={mixedRows}
        caption="Values written as digits and letters. Illustrative values."
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const long = [...canvasElement.querySelectorAll<HTMLElement>('.ag-cell')].find((cell) => cell.textContent === '0f'.repeat(20));
    await expect(long).toBeDefined();
    nothingClipped(canvasElement);
  },
};

// A table inside a scaled panel: a column is sized in layout pixels, and an ancestor's transform must not shrink what is measured.
export const FiguresInAScaledPanelAreMeasuredInLayoutPixels: StoryObj<typeof DataTable<Figure>> = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)' }}>
      <div style={{ width: '14rem', transform: 'scale(0.5)', transformOrigin: 'top left' }}>
        <DataTable<Figure> columns={[{ key: 'name', header: 'Name' }, { key: 'amount', header: 'Amount', numeric: true }]} rows={figureRows} caption="Figures in a panel drawn at half size. Illustrative values." maxVisibleRows={40} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    nothingClipped(canvasElement);
  },
};

// Few distinct values, so every one is measured exactly, whatever shape the estimate would give them: wide capitals, a long run of one letter, and short names.
type Label = { label: string };
const labelRows: Label[] = [
  ...Array.from({ length: 20 }, (_, i) => ({ label: `${'W'.repeat(14)}${String(i).padStart(2, '0')}` })),
  { label: 'f'.repeat(60) },
  { label: 'Short' },
];
export const AColumnOfFewDistinctValuesIsMeasuredExactly: StoryObj<typeof DataTable<Label>> = {
  render: () => (
    <div style={{ padding: 'var(--syn-space-4)', width: '20rem' }}>
      <DataTable<Label> columns={[{ key: 'label', header: 'Label' }]} rows={labelRows} caption="Labels of very different shapes. Illustrative values." maxVisibleRows={40} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await ready(canvasElement);
    const runs = [...canvasElement.querySelectorAll<HTMLElement>('.ag-cell')].find((cell) => cell.textContent === 'f'.repeat(60));
    await expect(runs).toBeDefined();
    nothingClipped(canvasElement);
  },
};
