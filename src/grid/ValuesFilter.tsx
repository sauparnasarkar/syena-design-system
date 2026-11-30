import { useGridFilter, type CustomFilterProps } from 'ag-grid-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/Button/Button';
import { Checkbox } from '../components/Checkbox/Checkbox';
import { SearchInput } from '../components/SearchInput/SearchInput';
import styles from './ValuesFilter.module.css';

/** The most values the list draws at once; a search reaches the rest. */
export const VALUES_FILTER_CAP = 500;
const BLANK = '(blank)';

/** The values the reader chose, as the cells write them. No model is no filter. */
export interface ValuesFilterModel { values: string[] }
export interface ValuesFilterParams<Row> {
  /** The text a row's cell shows: what is listed and what is matched. */
  cellText: (row: Row) => string;
  /** The column's name. */
  label: string;
}
type Props<Row> = CustomFilterProps<Row, unknown, ValuesFilterModel> & ValuesFilterParams<Row>;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** A checklist of a column's distinct values, with a search, for a column of repeated words. */
export function ValuesFilter<Row extends object>({ model, onModelChange, api, cellText, label }: Props<Row>) {
  const root = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  // The list is read from every loaded row, whatever the filters let through, so a value never leaves the list because it was unticked.
  const [rowsVersion, setRowsVersion] = useState(0);
  useEffect(() => {
    const bump = () => setRowsVersion((v) => v + 1);
    api.addEventListener('rowDataUpdated', bump);
    return () => { if (!api.isDestroyed()) api.removeEventListener('rowDataUpdated', bump); };
  }, [api]);
  const distinct = useMemo(() => {
    const counts = new Map<string, number>();
    api.forEachNode((node) => { if (node.data) { const text = cellText(node.data); counts.set(text, (counts.get(text) ?? 0) + 1); } });
    // An empty cell is listed as "(blank)", unless a cell really says that: then the empty one is named so that no two entries read alike.
    let blankName = BLANK;
    while (counts.has(blankName)) blankName = `(${blankName.slice(1, -1)} cells)`;
    return [...counts.entries()]
      .map(([value, rows]) => ({ value, rows, name: value === '' ? blankName : value }))
      .sort((a, b) => (a.value === '' ? 1 : b.value === '' ? -1 : collator.compare(a.name, b.name)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, cellText, rowsVersion]);
  const chosen = useMemo(() => new Set(model?.values ?? []), [model]);
  const matches = distinct.filter((d) => d.name.toLowerCase().includes(search.trim().toLowerCase()));
  const listed = matches.slice(0, VALUES_FILTER_CAP);

  useGridFilter({
    doesFilterPass: ({ data }) => !model || model.values.includes(cellText(data as Row)),
    afterGuiAttached: () => root.current?.querySelector('input')?.focus(),
  });

  // Clear is unavailable once it has cleared, so focus goes back to the search: left on a button that has just been disabled it would be lost to the page, and
  // Escape would no longer reach the filter.
  const focusSearch = () => root.current?.querySelector('input')?.focus();
  const choose = (next: Set<string>) => onModelChange(next.size === 0 ? null : { values: [...next] });
  const toggle = (value: string, on: boolean) => { const next = new Set(chosen); if (on) next.add(value); else next.delete(value); choose(next); };
  const status = [
    matches.length > listed.length ? `${listed.length} of ${matches.length} values shown; search to find more` : `${matches.length} of ${distinct.length} values shown`,
    chosen.size === 0 ? 'No values chosen: showing all rows' : `${chosen.size} chosen`,
  ].join('. ');

  return (
    <div ref={root} className={styles.filter}>
      <SearchInput size="small" label={`Search ${label} values`} value={search} onChange={setSearch} />
      <div className={styles.actions}>
        <Button size="small" variant="secondary" aria-label={`Select all, ${listed.length} shown`} disabled={listed.length === 0} onClick={() => choose(new Set([...chosen, ...listed.map((d) => d.value)]))}>Select all</Button>
        <Button size="small" variant="secondary" aria-label={`Select none, ${listed.length} shown`} disabled={listed.length === 0} onClick={() => choose(new Set([...chosen].filter((v) => !listed.some((d) => d.value === v))))}>Select none</Button>
        <Button size="small" variant="ghost" disabled={!model && search === ''} onClick={() => { setSearch(''); onModelChange(null); focusSearch(); }}>Clear</Button>
      </div>
      <p role="status" className={styles.status}>{status}</p>
      <div role="group" aria-label={`${label} values`} className={styles.list}>
        {listed.map((d) => (
          <Checkbox key={d.value} label={`${d.name} (${d.rows})`} checked={chosen.has(d.value)} onChange={(on) => toggle(d.value, on)} />
        ))}
      </div>
    </div>
  );
}
