import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Link } from './Link';

const meta: Meta<typeof Link> = { title: 'Controls/Link', component: Link, args: { href: '#methodology', children: 'Read the methodology' }, decorators: [(Story) => <p style={{ padding: 'var(--syn-space-5)' }}>See <Story /> for details.</p>] };
export default meta;
type Story = StoryObj<typeof Link>;

export const Internal: Story = {
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'Read the methodology' });
    await expect(link).toHaveAttribute('href', '#methodology');
    await expect(link.getAttribute('rel')).toBeNull();
    await expect(getComputedStyle(link).textDecorationLine).toBe('underline');
  },
};

export const External: Story = {
  args: { href: 'https://example.org/data', target: '_blank', children: 'Open the dataset' },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'Open the dataset (opens in a new tab)' });
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  },
};

export const KeepsCallerRel: Story = {
  args: { href: 'https://example.org', target: '_blank', rel: 'author', children: 'Author page' },
  play: async ({ canvasElement }) => {
    const rel = within(canvasElement).getByRole('link').getAttribute('rel')!.split(' ');
    await expect(rel).toEqual(expect.arrayContaining(['noopener', 'noreferrer', 'author']));
  },
};

/** The hidden "(opens in a new tab)" text adds nothing to the page's scrollable width, even for a link far past the window's edge in a scrolling box that is not positioned. */
export const ExternalInUnpositionedScrollBox: Story = {
  args: { href: 'https://example.org/data', target: '_blank', children: 'Open the dataset' },
  decorators: [
    (Story) => (
      <div style={{ width: 160, overflowX: 'auto', border: '1px solid currentColor' }}>
        <div style={{ paddingInlineStart: 'calc(100vw + 200px)' }}><Story /></div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'Open the dataset (opens in a new tab)' });
    const root = canvasElement.ownerDocument.documentElement;
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    // The link is left unpositioned, so it cannot paint over a sticky element earlier in the page.
    await expect(getComputedStyle(link).position).toBe('static');
  },
};

/** The same, inside a transformed ancestor, which is the containing block of a fixed box and so used to let the text out of the scroll box. */
export const ExternalInTransformedScrollBox: Story = {
  args: { href: 'https://example.org/data', target: '_blank', children: 'Open the dataset' },
  decorators: [
    (Story) => (
      <div style={{ transform: 'translateZ(0)' }}>
        <div style={{ width: 160, overflowX: 'auto', border: '1px solid currentColor' }}>
          <div style={{ paddingInlineStart: 'calc(100vw + 200px)' }}><Story /></div>
        </div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  },
};

/** The hidden text takes up no room: at every width the paragraph breaks into the same lines and has the same height with it as without it. */
export const ExternalTakesUpNoRoom: Story = {
  args: { href: 'https://example.org/data', target: '_blank', children: 'Open the dataset with a long name so that it wraps' },
  decorators: [(Story) => <p style={{ margin: 0, width: 200 }}>See <Story /> for details.</p>],
  play: async ({ canvasElement }) => {
    const para = canvasElement.querySelector('p') as HTMLElement;
    const hidden = para.querySelector('a span:last-child') as HTMLElement;
    const measure = () => `${Math.round(para.getBoundingClientRect().height * 100)}|${[...para.querySelectorAll('a')[0].getClientRects()].map((r) => `${Math.round(r.left)}-${Math.round(r.right)}`).join(',')}`;
    for (let width = 120; width <= 420; width += 1) {
      para.style.width = `${width}px`;
      const withText = measure();
      hidden.style.display = 'none';
      const without = measure();
      hidden.style.display = '';
      await expect(withText, `at ${width}px`).toBe(without);
    }
  },
};

export const Tidewater: Story = { globals: { theme: 'tidewater' } };
