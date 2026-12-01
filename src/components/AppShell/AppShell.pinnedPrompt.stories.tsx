import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { BackToTop } from '../BackToTop/BackToTop';
import { useEffect, useState } from 'react';
import { withScreen } from '../storyScreen';
import { Footer } from '../Footer/Footer';
import { PromptBar } from '../PromptBar/PromptBar';
import { Rail } from '../Rail/Rail';
import { SourceStrip } from '../SourceStrip/SourceStrip';
import { navFooter, navGroups, placeholderMark } from '../storyFixtures';
import { TopBar } from '../TopBar/TopBar';
import { AppShell } from './AppShell';

const promptOf = (value: string, onChange: (v: string) => void = () => {}) => <PromptBar pinned variant="plain" value={value} onChange={onChange} onSubmit={() => {}} ariaLabel="Ask a question" aboveContent={<button type="button">A suggestion</button>} />;

function Page({ compact, withStrip = true, promptFirst, backToTop, latePrompt, typed = 'typed', editable }: { editable?: boolean; compact?: boolean; withStrip?: boolean; promptFirst?: boolean; backToTop?: boolean; latePrompt?: boolean; typed?: string }) {
  const [shown, setShown] = useState(!latePrompt);
  const [text, setText] = useState(typed);
  useEffect(() => {
    if (!latePrompt) return undefined;
    const timer = setTimeout(() => setShown(true), 50);
    return () => clearTimeout(timer);
  }, [latePrompt]);
  return (
    <AppShell
      compact={compact}
      rail={<Rail logo={placeholderMark} productName="Climate analysis" groups={navGroups} footerItems={navFooter} current="country" onItemClick={(_item, event) => event.preventDefault()} />}
      topBar={<TopBar logo={placeholderMark} title="Ask" summary="Questions about the data" />}
      strip={withStrip ? <SourceStrip summary="Sources: one, two · As of October 2026" compactSummary="Sources" methodNotes={<p>Method notes.</p>} detailsLabel="Methodology" /> : null}
      footer={<Footer copyright="© 2026 Example organisation" links={[{ label: 'Privacy', href: '#privacy' }]} />}
    >
      {promptFirst ? (editable ? promptOf(text, setText) : promptOf(typed)) : null}
      <p style={{ minHeight: '300vh' }}>{'An answer longer than the view, so that the prompt bar is pinned to its bottom edge. '.repeat(120)}</p>
      {promptFirst ? <div style={{ display: 'grid', gap: 'var(--syn-space-6)' }}>{Array.from({ length: 14 }, (_, i) => <button key={i} type="button">{`Control ${i + 1}`}</button>)}</div> : shown ? (editable ? promptOf(text, setText) : promptOf(typed)) : null}
      {backToTop ? <BackToTop targetId="content" /> : null}
    </AppShell>
  );
}

const meta: Meta<typeof AppShell> = { title: 'Shell/AppShell/Pinned prompt bar', component: AppShell, parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj<typeof AppShell>;

const stripBodyOf = (canvasElement: HTMLElement) => within(canvasElement).getByRole('complementary', { name: 'Sources and methodology' }).firstElementChild as HTMLElement;
const barOf = (canvasElement: HTMLElement) => within(canvasElement).getByRole('button', { name: 'Send question' }).closest('[data-syn-sticky="bottom"]') as HTMLElement;

/** What is under a point: the element a click there would reach. */
const topAt = (x: number, y: number) => document.elementFromPoint(x, y);

const checkClear = async (canvasElement: HTMLElement) => {
  const send = within(canvasElement).getByRole('button', { name: 'Send question' });
  // The strip's height reaches the bar a moment after the strip changes, so the bar is given a moment to settle.
  await waitFor(() => expect(barOf(canvasElement).getBoundingClientRect().bottom).toBeLessThanOrEqual(stripBodyOf(canvasElement).getBoundingClientRect().top + 0.5));
  // A click anywhere on Send reaches Send, including its lowest edge.
  const r = send.getBoundingClientRect();
  for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) await expect(send.contains(topAt(r.left + r.width / 2, y))).toBe(true);
};

export const AboveTheStripOnADesktop: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 900);
    await waitFor(() => expect(Math.abs(stripBodyOf(canvasElement).getBoundingClientRect().bottom - window.innerHeight)).toBeLessThanOrEqual(1));
    await checkClear(canvasElement);
    // The bar hides the page behind it: it has a solid background.
    await expect(getComputedStyle(barOf(canvasElement)).backgroundColor).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    // Its text field is fully clear too.
    const field = within(canvasElement).getByRole('textbox', { name: 'Ask a question' });
    const f = field.getBoundingClientRect();
    await expect(f.bottom).toBeLessThanOrEqual(stripBodyOf(canvasElement).getBoundingClientRect().top + 0.5);
    window.scrollTo(0, 0);
  },
};

export const AboveTheTuckedTabOnAPhone: Story = {
  render: () => <Page compact />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 400);
    await waitFor(() => expect(within(canvasElement).queryByRole('button', { name: 'Show sources and methodology' })).not.toBeNull());
    await checkClear(canvasElement);
    window.scrollTo(0, 0);
  },
};

export const AboveTheStripWithItsPanelOpen: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 900);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    await checkClear(canvasElement);
    window.scrollTo(0, 0);
  },
};

export const RestsAboveTheStripAtTheEndOfThePage: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await waitFor(() => expect(Math.abs(window.scrollY + window.innerHeight - document.documentElement.scrollHeight)).toBeLessThanOrEqual(1));
    await checkClear(canvasElement);
    window.scrollTo(0, 0);
  },
};

/** With no strip, the bar still sits on the bottom edge, with a background of its own. */
export const WithNoStripItSitsOnTheBottomEdge: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} withStrip={false} />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 900);
    const bar = barOf(canvasElement);
    await waitFor(() => expect(Math.abs(bar.getBoundingClientRect().bottom - window.innerHeight)).toBeLessThanOrEqual(1));
    await expect(getComputedStyle(bar).backgroundColor).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    window.scrollTo(0, 0);
  },
};

/** The panel open at the end of the page, where the strip rests above the footer: the bar still clears it. */
export const AboveTheOpenPanelAtTheEndOfThePage: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    window.scrollTo(0, document.documentElement.scrollHeight);
    await checkClear(canvasElement);
    window.scrollTo(0, 0);
  },
};

/** Back to top keeps clear of the bar when the panel under it opens and moves it. */
export const BackToTopFollowsTheBarWhenThePanelOpens: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} backToTop />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 2000);
    const button = await within(canvasElement).findByRole('button', { name: 'Back to top' });
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    await waitFor(() => expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(barOf(canvasElement).getBoundingClientRect().top + 0.5));
    window.scrollTo(0, 0);
  },
};

/** A prompt bar scrolled up out of the view (it comes first in the page) does not count as covering the bottom: a control under the strip is still brought clear of it. */
export const AControlUnderTheStripIsRevealedWhileThePromptIsOutOfView: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} promptFirst />,
  play: async ({ canvasElement }) => {
    const controls = within(canvasElement).getAllByRole('button', { name: /^Control \d+$/ });
    window.scrollTo(0, 600);
    controls[controls.length - 1].focus();
    await new Promise((resolve) => setTimeout(resolve, 120));
    await expect(controls[controls.length - 1].getBoundingClientRect().bottom).toBeLessThanOrEqual(stripBodyOf(canvasElement).getBoundingClientRect().top + 0.5);
    window.scrollTo(0, 0);
  },
};

/** The prompt bar arrives after Back to top is already there: opening the panel still lifts the button clear of it. */
export const BackToTopFollowsABarThatArrivesLater: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} backToTop latePrompt />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 2000);
    const button = await within(canvasElement).findByRole('button', { name: 'Back to top' });
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    await waitFor(() => expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(barOf(canvasElement).getBoundingClientRect().top + 0.5));
    window.scrollTo(0, 0);
  },
};

/** A phone turned sideways with the panel open and a prompt of six lines: pinned above the panel the bar would leave no room above it, so it scrolls with the page and its field can be reached. */
export const ATallPromptWithTheOpenPanelOnAShortScreenScrollsInsteadOfBeingPinned: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} typed={Array.from({ length: 6 }, (_, i) => `line ${i + 1}`).join('\n')} />,
  play: ({ canvasElement }) => withScreen({ width: 844, height: 260 }, async () => {
    window.scrollTo(0, 900);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    const send = within(canvasElement).getByRole('button', { name: 'Send question' });
    // Too tall to sit above the panel: the bar leaves the pinned bars and scrolls with the page.
    await waitFor(() => expect(send.closest('[data-syn-sticky="bottom"]')).toBeNull());
    // And its whole field can be brought into view above the strip.
    const field = within(canvasElement).getByRole('textbox', { name: 'Ask a question' });
    field.scrollIntoView({ block: 'start' });
    await waitFor(() => expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(0));
    await expect(field.getBoundingClientRect().height).toBeGreaterThan(100);
    // The whole field is in view and clear of the strip: the open panel leaves it room.
    await expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(stripBodyOf(canvasElement).getBoundingClientRect().top + 0.5);
  }),
};

/** At the end of the page the tall prompt that scrolls with the page is still clear of the strip: its field and Send can be clicked. */
export const ATallPromptAtTheEndOfAShortPageStaysClearOfTheOpenPanel: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} typed={Array.from({ length: 6 }, (_, i) => `line ${i + 1}`).join('\n')} />,
  play: ({ canvasElement }) => withScreen({ width: 844, height: 260 }, async () => {
    window.scrollTo(0, 900);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    // The bar has taken the panel's height into account.
    await waitFor(() => expect(parseFloat(getComputedStyle(within(canvasElement).getByRole('button', { name: 'Send question' }).closest('div[class*=bar]') as HTMLElement).marginBlockEnd)).toBeGreaterThanOrEqual(stripBodyOf(canvasElement).getBoundingClientRect().height - 1));
    window.scrollTo(0, document.documentElement.scrollHeight);
    await waitFor(() => expect(Math.abs(window.scrollY + window.innerHeight - document.documentElement.scrollHeight)).toBeLessThanOrEqual(1));
    const send = within(canvasElement).getByRole('button', { name: 'Send question' });
    const field = within(canvasElement).getByRole('textbox', { name: 'Ask a question' });
    const strip = stripBodyOf(canvasElement).getBoundingClientRect();
    await waitFor(() => expect(Math.max(field.getBoundingClientRect().bottom, send.getBoundingClientRect().bottom)).toBeLessThanOrEqual(strip.top + 0.5));
    const r = send.getBoundingClientRect();
    await expect(send.contains(topAt(r.left + r.width / 2, r.bottom - 2))).toBe(true);
    window.scrollTo(0, 0);
  }),
};

/** Typing until the prompt is too tall to stay pinned does not strand the focused field below the view. */
export const GrowingThePromptKeepsTheFocusedFieldInView: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} editable typed="" />,
  play: ({ canvasElement }) => withScreen({ width: 844, height: 260 }, async () => {
    window.scrollTo(0, 900);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Methodology' }));
    await waitFor(() => expect(within(canvasElement).getByRole('heading', { name: 'Sources' })).toBeVisible());
    const field = within(canvasElement).getByRole('textbox', { name: 'Ask a question' });
    await userEvent.click(field);
    await userEvent.type(field, 'one{Shift>}{Enter}{/Shift}two{Shift>}{Enter}{/Shift}three{Shift>}{Enter}{/Shift}four{Shift>}{Enter}{/Shift}five{Shift>}{Enter}{/Shift}six');
    await expect(field).toHaveFocus();
    await waitFor(() => {
      const box = field.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(-0.5);
      expect(box.bottom).toBeLessThanOrEqual(window.innerHeight + 0.5);
    });
    window.scrollTo(0, 0);
  }),
};
