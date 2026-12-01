import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { BackToTop } from '../BackToTop/BackToTop';
import { useEffect, useState } from 'react';
import { cdp } from 'vitest/browser';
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

/**
 * The limit, as a test. On a phone turned sideways with the on-screen keyboard up, little of the view is left (844 by 190 here, the 390-high screen less a keyboard). A six-line prompt with the source panel open cannot show
 * in full there; what must hold is that it can still be used: typing works, the line being typed is in view, and the panel's close control is on screen and closes it.
 */
export const OnAShortScreenWithTheKeyboardUpTheFieldStaysUsable: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} editable typed="" />,
  play: ({ canvasElement }) => withScreen({ width: 844, height: 190 }, async () => {
    window.scrollTo(0, 900);
    const field = within(canvasElement).getByRole('textbox', { name: 'Ask a question' });
    const strip = () => stripBodyOf(canvasElement).getBoundingClientRect();
    // Typing: six lines, the field has focus throughout and its lowest edge (where the line being typed is) stays in view, clear of the strip.
    await userEvent.click(field);
    for (const word of ['one', 'two', 'three', 'four', 'five', 'six']) {
      await userEvent.type(field, word);
      if (word !== 'six') await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
      await expect(field).toHaveFocus();
      await waitFor(() => { const box = field.getBoundingClientRect(); expect(box.bottom).toBeLessThanOrEqual(strip().top + 0.5); expect(box.bottom).toBeGreaterThan(0); });
    }
    await expect(field).toHaveValue('one\ntwo\nthree\nfour\nfive\nsix');
    // With the panel open the field may be covered, but the close control is on screen, and closing the panel brings the whole field back.
    const toggle = within(canvasElement).getByRole('button', { name: 'Methodology' });
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
    const t = toggle.getBoundingClientRect();
    await expect(t.top).toBeGreaterThanOrEqual(0);
    await expect(t.bottom).toBeLessThanOrEqual(window.innerHeight + 0.5);
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
    await waitFor(() => { const box = field.getBoundingClientRect(); expect(box.top).toBeGreaterThanOrEqual(-0.5); expect(box.bottom).toBeLessThanOrEqual(strip().top + 0.5); });
    window.scrollTo(0, 0);
  }),
};

/** Whatever the height, the panel's close control stays on screen with the panel open, so a covered field is always one press from being clear. */
export const TheCloseControlStaysOnScreenWhateverTheHeight: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} typed={Array.from({ length: 6 }, (_, i) => `line ${i + 1}`).join('\n')} />,
  play: async ({ canvasElement }) => {
    for (const height of [260, 190, 140]) {
      await withScreen({ width: 844, height }, async () => {
        window.scrollTo(0, 900);
        const toggle = within(canvasElement).getByRole('button', { name: 'Methodology' });
        if (toggle.getAttribute('aria-expanded') !== 'true') await userEvent.click(toggle);
        await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
        const t = toggle.getBoundingClientRect();
        await expect(t.top).toBeGreaterThanOrEqual(0);
        await expect(t.bottom).toBeLessThanOrEqual(window.innerHeight + 0.5);
        await expect(document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2)).toBe(toggle);
        await userEvent.click(toggle);
        await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
        window.scrollTo(0, 0);
      });
    }
  },
};

/** A grid or a chart changes styles all over the page while it is scrolled or hovered: that must not make Back to top measure the pinned bars. */
export const BackToTopIgnoresStyleChangesElsewhereInThePage: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} backToTop />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 2000);
    await within(canvasElement).findByRole('button', { name: 'Back to top' });
    const bar = barOf(canvasElement);
    const measure = bar.getBoundingClientRect.bind(bar);
    let calls = 0;
    bar.getBoundingClientRect = () => { calls += 1; return measure(); };
    const other = document.createElement('div');
    canvasElement.appendChild(other);
    for (let i = 0; i < 20; i += 1) {
      other.style.transform = `translateX(${i}px)`;
      other.appendChild(document.createElement('span'));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    other.remove();
    bar.getBoundingClientRect = measure;
    await expect(calls).toBe(0);
    window.scrollTo(0, 0);
  },
};

const Toggled = () => {
  const [pinned, setPinned] = useState(false);
  return (
    <AppShell
      compact={false}
      rail={<Rail logo={placeholderMark} productName="Climate analysis" groups={navGroups} footerItems={navFooter} current="country" onItemClick={(_item, event) => event.preventDefault()} />}
      topBar={<TopBar logo={placeholderMark} title="Ask" summary="Questions about the data" />}
      strip={<SourceStrip summary="Sources: one, two" methodNotes={<p>Method notes.</p>} />}
      footer={<Footer copyright="© 2026 Example organisation" links={[{ label: 'Privacy', href: '#privacy' }]} />}
    >
      <button type="button" style={{ position: 'fixed', top: 0, insetInlineStart: 0, zIndex: 99 }} onClick={() => setPinned(true)}>Pin the prompt bar</button>
      <p style={{ minHeight: '300vh' }}>{'An answer longer than the view. '.repeat(200)}</p>
      <PromptBar pinned={pinned} variant="plain" value="typed" onChange={() => {}} onSubmit={() => {}} ariaLabel="Ask a question" />
      <BackToTop targetId="content" />
    </AppShell>
  );
};

/** A prompt bar that becomes pinned after Back to top is there gains its marker without a node being added: the button still rises clear of it. */
export const BackToTopRisesWhenAnExistingBarBecomesPinned: Story = {
  tags: ['desktop-only'],
  render: () => <Toggled />,
  play: async ({ canvasElement }) => {
    window.scrollTo(0, 2000);
    const button = await within(canvasElement).findByRole('button', { name: 'Back to top' }, { timeout: 3000 });
    // Pinned with no scroll to prompt a measurement: the bar was in the page, far below; now it is stuck over the view.
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Pin the prompt bar' }));
    await waitFor(() => expect(barOf(canvasElement).hasAttribute('data-syn-sticky')).toBe(true));
    await waitFor(() => expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(barOf(canvasElement).getBoundingClientRect().top + 0.5));
    window.scrollTo(0, 0);
  },
};

const Avoiding = () => {
  const [height, setHeight] = useState(40);
  const [added, setAdded] = useState(false);
  return (
    <div>
      <button type="button" style={{ position: 'fixed', top: 0, insetInlineStart: 0, zIndex: 99 }} onClick={() => setHeight(120)}>Grow the notice</button>
      <button type="button" style={{ position: 'fixed', top: 0, insetInlineStart: 140, zIndex: 99 }} onClick={() => setAdded(true)}>Add the notice</button>
      <p style={{ minHeight: '300vh' }}>{'Content. '.repeat(400)}</p>
      {added ? <div id="notice" style={{ height }}>A notice</div> : null}
      <BackToTop targetId="top" avoidSelector="#notice" />
    </div>
  );
};

/** The element Back to top is told to avoid is not a pinned bar: when it is added, or changes height, the button follows without a scroll. */
export const BackToTopFollowsTheElementItAvoids: Story = {
  tags: ['desktop-only'],
  render: () => <Avoiding />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    window.scrollTo(0, 2000);
    const button = await c.findByRole('button', { name: 'Back to top' }, { timeout: 3000 });
    const gap = () => window.innerHeight - button.getBoundingClientRect().bottom;
    const before = gap();
    await userEvent.click(c.getByRole('button', { name: 'Add the notice' }));
    await waitFor(() => expect(gap()).toBeGreaterThanOrEqual(before + 40 - 1));
    await userEvent.click(c.getByRole('button', { name: 'Grow the notice' }));
    await waitFor(() => expect(gap()).toBeGreaterThanOrEqual(before + 120 - 1));
    window.scrollTo(0, 0);
  },
};

const Padded = () => {
  const [padding, setPadding] = useState(0);
  return (
    <div>
      <button type="button" style={{ position: 'fixed', top: 0, insetInlineStart: 0, zIndex: 99 }} onClick={() => setPadding(48)}>Pad the notice</button>
      <p style={{ minHeight: '300vh' }}>{'Content. '.repeat(400)}</p>
      <div id="notice" style={{ boxSizing: 'content-box', height: 20, paddingBlock: padding, border: '0 solid' }}>A notice of one line</div>
      <BackToTop targetId="top" avoidSelector="#notice" />
    </div>
  );
};

/** The avoided element's visible height includes its padding and border: a change to either, with its content unchanged, still moves the button. */
export const BackToTopFollowsThePaddingOfTheElementItAvoids: Story = {
  tags: ['desktop-only'],
  render: () => <Padded />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    window.scrollTo(0, 2000);
    const button = await c.findByRole('button', { name: 'Back to top' }, { timeout: 3000 });
    const gap = () => window.innerHeight - button.getBoundingClientRect().bottom;
    const before = gap();
    await userEvent.click(c.getByRole('button', { name: 'Pad the notice' }));
    await waitFor(() => expect(gap()).toBeGreaterThanOrEqual(before + 96 - 1));
    window.scrollTo(0, 0);
  },
};

/** The strip's height includes the home-bar inset it pads by: when the inset grows with nothing else changing, the bar above it rises with it. */
export const TheBarFollowsAChangeOfTheHomeBarInset: Story = {
  tags: ['desktop-only'],
  render: () => <Page compact={false} />,
  play: ({ canvasElement }) => withScreen({ width: 844, height: 600, insets: { bottom: 0 } }, async () => {
    window.scrollTo(0, 900);
    await waitFor(() => expect(Math.abs(stripBodyOf(canvasElement).getBoundingClientRect().bottom - window.innerHeight)).toBeLessThanOrEqual(1));
    const before = stripBodyOf(canvasElement).getBoundingClientRect().height;
    await cdp().send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 0, right: 0, bottom: 34 } });
    await waitFor(() => expect(stripBodyOf(canvasElement).getBoundingClientRect().height).toBeGreaterThanOrEqual(before + 33));
    await checkClear(canvasElement);
    window.scrollTo(0, 0);
  }),
};
