import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Button } from '../Button/Button';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { CardHeader } from './CardHeader';

const meta: Meta<typeof CardHeader> = { title: 'Surfaces/CardHeader', component: CardHeader, args: { title: 'Emissions by sector', supportText: 'Share of the total, 2024' }, decorators: [(Story) => <div style={{ padding: 'var(--syn-space-5)', width: 'min(100%, var(--syn-layout-module-min))' }}><Story /></div>] };
export default meta;
type Story = StoryObj<typeof CardHeader>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('heading', { level: 3, name: 'Emissions by sector' })).toBeInTheDocument();
  },
};

export const HeadingLevelFollowsTheOutline: Story = {
  args: { headingLevel: 2 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('heading', { level: 2 })).toBeInTheDocument();
  },
};

export const WithActionsAndDivider: Story = {
  args: { divider: true, actions: <><Button size="small" variant="ghost" icon="table" aria-label="View as table" /><Button size="small" variant="ghost" icon="download" aria-label="Download" /></> },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole('button')).toHaveLength(2);
  },
};

export const LongTitleWraps: Story = { args: { title: 'A very long title that has to wrap inside a narrow card without pushing the actions out', actions: <Button size="small" variant="ghost" icon="download" aria-label="Download" /> } };
const periods = ['6M', 'YTD', '1Y', '5Y', 'All'].map((p) => ({ value: p, label: p }));
const measures = [{ value: 'share', label: 'Share (%)' }, { value: 'value', label: 'Value ($)' }];
/** Two controls kept in a wrapping row of the caller's own, as a page writes them. */
const twoControls = (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--syn-space-2)' }}>
    <SegmentedControl size="small" ariaLabel="Period" items={periods} value="1Y" onChange={() => {}} />
    <SegmentedControl size="small" ariaLabel="Measure" items={measures} value="share" onChange={() => {}} />
  </div>
);
const boxes = (canvasElement: HTMLElement) => {
  const header = within(canvasElement).getByRole('heading').closest('div')!.parentElement!;
  return { header: header.getBoundingClientRect(), controls: within(header).getAllByRole('radiogroup').map((g) => g.getBoundingClientRect()) };
};

/** Controls that are wider than a narrow card wrap onto further lines and stay inside it. */
export const ActionsWrapInANarrowCard: Story = {
  args: { actions: twoControls },
  decorators: [(Story) => <div style={{ width: 'calc(var(--syn-space-8) * 4)' }}><Story /></div>],
  play: async ({ canvasElement }) => {
    const { header, controls } = boxes(canvasElement);
    for (const control of controls) {
      await expect(control.left).toBeGreaterThanOrEqual(header.left - 0.5);
      await expect(control.right).toBeLessThanOrEqual(header.right + 0.5);
    }
    await expect(controls[1].top).toBeGreaterThanOrEqual(controls[0].bottom);
  },
};

/** Where the controls fit, they stay on one line at the end of the header. */
export const ActionsStayOnOneLineWhereTheyFit: Story = {
  args: { actions: twoControls },
  decorators: [(Story) => <div style={{ width: 'calc(var(--syn-space-8) * 9)' }}><Story /></div>],
  play: async ({ canvasElement }) => {
    const { header, controls } = boxes(canvasElement);
    await expect(controls[1].top).toBe(controls[0].top);
    await expect(Math.abs(controls[1].right - header.right)).toBeLessThan(1);
  },
};

export const Tidewater: Story = { globals: { theme: 'tidewater' } };
