import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { navFooter, navGroups, placeholderMark } from '../storyFixtures';
import { Rail } from '../Rail/Rail';
import { TopBar } from '../TopBar/TopBar';

const imageMark = { name: 'Example product', src: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="%23356"/></svg>' };

const meta: Meta<typeof Rail> = {
  title: 'Shell/Product mark',
  component: Rail,
  parameters: { layout: 'fullscreen' },
  args: { groups: navGroups, footerItems: navFooter, current: 'forecasts' },
  decorators: [(Story) => <div style={{ display: 'flex', minHeight: '24rem' }}><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof Rail>;

const markIn = (el: HTMLElement) => el.querySelector<HTMLElement>('[class*="mark"]')!;

/** Where the product's name is written beside the mark, the mark is decorative: an image has an empty alt, and nothing says the name twice. */
export const AnImageMarkBesideTheProductNameHasAnEmptyAlt: Story = {
  args: { logo: imageMark, productName: 'Climate analysis' },
  play: async ({ canvasElement }) => {
    const img = markIn(canvasElement) as HTMLImageElement;
    await expect(img.tagName).toBe('IMG');
    await expect(img.getAttribute('alt')).toBe('');
    await expect(within(canvasElement).queryByRole('img', { name: 'Example product' })).toBeNull();
    await expect(within(canvasElement).getByText('Climate analysis')).toBeVisible();
  },
};

export const ANodeMarkBesideTheProductNameIsHiddenFromAssistiveTechnology: Story = {
  args: { logo: placeholderMark, productName: 'Climate analysis' },
  play: async ({ canvasElement }) => {
    const mark = markIn(canvasElement);
    await expect(mark.getAttribute('aria-hidden')).toBe('true');
    await expect(mark.getAttribute('role')).toBeNull();
    await expect(within(canvasElement).queryByRole('img', { name: 'Example product' })).toBeNull();
  },
};

/** A collapsed rail with a link home: the link is named by the product, so the mark inside it is decorative too. */
export const InACollapsedRailTheLinkHomeCarriesTheNameAndTheMarkIsDecorative: Story = {
  args: { logo: imageMark, productName: 'Climate analysis', brandHref: '#home', defaultCollapsed: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Example product' })).toBeInTheDocument();
    await expect((markIn(canvasElement) as HTMLImageElement).getAttribute('alt')).toBe('');
  },
};

/** A collapsed rail with no link: nothing else names the product, so the mark keeps its name. */
export const InACollapsedRailWithNoLinkTheMarkKeepsItsName: Story = {
  args: { logo: imageMark, productName: 'Climate analysis', defaultCollapsed: true },
  play: async ({ canvasElement }) => {
    await expect((markIn(canvasElement) as HTMLImageElement).getAttribute('alt')).toBe('Example product');
  },
};

/** The top bar writes the product name hidden from assistive technology, so there the mark carries the name. */
export const InTheTopBarTheMarkKeepsItsNameWhereTheWrittenNameIsHidden: Story = {
  render: () => <TopBar logo={imageMark} productName="Climate analysis" title="Country profile" />,
  play: async ({ canvasElement }) => {
    await expect((markIn(canvasElement) as HTMLImageElement).getAttribute('alt')).toBe('Example product');
  },
};
