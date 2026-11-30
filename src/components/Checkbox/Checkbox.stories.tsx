import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { coarseStyle, hoverStyle } from '../storyHover';
import { Checkbox, type CheckboxProps } from './Checkbox';

const meta: Meta<typeof Checkbox> = { title: 'Controls/Checkbox', component: Checkbox };
export default meta;
type Story = StoryObj<typeof Checkbox>;

function Demo(props: Partial<CheckboxProps>) {
  const [on, setOn] = useState(props.checked ?? false);
  return <div style={{ padding: 'var(--syn-space-5)' }}><Checkbox label="Include Growth Fund" {...props} checked={on} onChange={setOn} /></div>;
}

export const SpaceAndClickTick: Story = {
  render: () => <Demo />,
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByRole('checkbox', { name: 'Include Growth Fund' });
    await expect(box).not.toBeChecked();
    await userEvent.click(box);
    await expect(box).toBeChecked();
    // A check mark is drawn when ticked: state is not colour alone.
    await expect(box.parentElement?.querySelector('svg')).not.toBeNull();
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    await expect(box).toHaveFocus();
    await userEvent.keyboard(' ');
    await expect(box).not.toBeChecked();
    await expect(box.parentElement?.querySelector('svg')).toBeNull();
  },
};

export const TheLabelIsPartOfTheTarget: Story = {
  render: () => <Demo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText('Include Growth Fund'));
    await expect(canvas.getByRole('checkbox')).toBeChecked();
  },
};

export const TheDescriptionIsReadWithTheBox: Story = {
  render: () => <Demo description="14 rows" />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('checkbox')).toHaveAccessibleDescription('14 rows');
  },
};

function Group() {
  const [chosen, setChosen] = useState<string[]>(['a']);
  const all = ['a', 'b', 'c'];
  return (
    <div role="group" aria-label="Funds" style={{ display: 'grid', gap: 'var(--syn-space-2)', padding: 'var(--syn-space-5)' }}>
      <Checkbox
        label="All funds"
        checked={chosen.length === all.length}
        indeterminate={chosen.length > 0 && chosen.length < all.length}
        onChange={(on) => setChosen(on ? all : [])}
      />
      {all.map((id) => (
        <Checkbox key={id} label={`Fund ${id}`} checked={chosen.includes(id)} onChange={(on) => setChosen(on ? [...chosen, id] : chosen.filter((c) => c !== id))} />
      ))}
    </div>
  );
}

export const MixedIsAnnouncedAndTickingItChoosesEverything: Story = {
  render: () => <Group />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const all = canvas.getByRole('checkbox', { name: 'All funds' }) as HTMLInputElement;
    // The element is in the mixed state, which is what a screen reader announces, and it draws a bar, not a check mark.
    await expect(all.indeterminate).toBe(true);
    await expect(all.parentElement?.querySelector('svg')).toBeNull();
    await expect(all.parentElement?.querySelector('[class*="dash"]')).not.toBeNull();
    await userEvent.click(all);
    await expect(all.indeterminate).toBe(false);
    await expect(all).toBeChecked();
    await expect(canvas.getByRole('checkbox', { name: 'Fund c' })).toBeChecked();
    await userEvent.click(all);
    await expect(all).not.toBeChecked();
    await expect(canvas.getByRole('checkbox', { name: 'Fund a' })).not.toBeChecked();
  },
};

export const DisabledCannotBeTicked: Story = {
  render: () => <Demo disabled />,
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByRole('checkbox');
    await expect(box).toBeDisabled();
    await userEvent.click(box);
    await expect(box).not.toBeChecked();
  },
};

export const KeyboardFocusShowsTheRingOnTheBox: Story = {
  render: () => <Demo />,
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    const box = within(canvasElement).getByRole('checkbox').nextElementSibling as HTMLElement;
    await expect(getComputedStyle(box).outlineStyle).toBe('solid');
  },
};

export const HoverShadesTheBox: Story = {
  render: () => <Demo />,
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByRole('checkbox').nextElementSibling as HTMLElement;
    await expect(hoverStyle(box)?.getPropertyValue('background')).toContain('--syn-color-surface-sunken');
  },
};

export const OnATouchDeviceTheRowIsAsTallAsATouchControl: Story = {
  render: () => <Demo />,
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole('checkbox').parentElement as HTMLElement;
    await expect(coarseStyle(row)?.getPropertyValue('min-height')).toContain('--syn-layout-control-height-touch');
  },
};

const Gallery = () => (
  <div style={{ display: 'grid', gap: 'var(--syn-space-3)', padding: 'var(--syn-space-5)' }}>
    <Demo label="Off" />
    <Demo checked label="On" />
    <Group />
    <Demo disabled label="Disabled off" />
    <Demo disabled checked label="Disabled on" />
    <Demo label="With a description" description="Says more about the choice" />
  </div>
);
export const AllStates: Story = { render: () => <Gallery /> };
export const AllStatesTidewater: Story = { render: () => <Gallery />, globals: { theme: 'tidewater' } };
export const AllStatesLedger: Story = { render: () => <Gallery />, globals: { theme: 'ledger' } };
