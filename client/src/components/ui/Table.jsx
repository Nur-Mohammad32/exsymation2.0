import { useState } from "react";

import Icon from "./icons.jsx";
import { ghostButtonClass, inputClass } from "./classes.js";
import { EmptyNote } from "./index.jsx";

const compare = (a, b) =>
  typeof a === "number" && typeof b === "number"
    ? a - b
    : String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true });

export function SearchInput({ label, value, onChange, placeholder }) {
  return (
    <div className="relative w-full sm:w-72">
      <Icon name="search" className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder || label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} pl-10`}
      />
    </div>
  );
}

// The one table of the app. On a phone every row becomes a card with labelled values.
// columns: { key, title, render, sort (row => value), align, hideTitle }
// searchText (row => string) adds a search box; more than `pageSize` rows are paged.
export default function DataTable({
  label,
  columns,
  rows,
  rowKey,
  empty = "Nothing to show yet.",
  searchText,
  searchLabel = "Search",
  toolbar,
  defaultSort,
  pageSize = 10,
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(defaultSort ? { key: defaultSort, down: false } : null);
  const [page, setPage] = useState(0);

  const needle = query.trim().toLowerCase();
  let shown = needle ? rows.filter((row) => searchText(row).toLowerCase().includes(needle)) : rows;
  const sorted = sort && columns.find((column) => column.key === sort.key);
  if (sorted) {
    shown = [...shown].sort((a, b) => compare(sorted.sort(a), sorted.sort(b)) * (sort.down ? -1 : 1));
  }
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, pages - 1);
  const first = current * pageSize;
  const visible = shown.slice(first, first + pageSize);

  function sortBy(key) {
    setSort((now) => ({ key, down: now?.key === key && !now.down }));
    setPage(0);
  }

  return (
    <div>
      {(searchText || toolbar) && (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          {searchText && (
            <SearchInput
              label={searchLabel}
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPage(0);
              }}
            />
          )}
          {toolbar}
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyNote>{needle ? `Nothing matches “${query.trim()}”.` : empty}</EmptyNote>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table role="table" aria-label={label} className="block w-full text-left text-sm md:table">
            <thead role="rowgroup" className="hidden md:table-header-group">
              <tr role="row" className="border-b border-line bg-sunken text-muted">
                {columns.map((column) => {
                  const active = sort?.key === column.key;
                  return (
                    <th
                      key={column.key}
                      role="columnheader"
                      scope="col"
                      aria-sort={active ? (sort.down ? "descending" : "ascending") : undefined}
                      className={`px-4 py-3 font-semibold ${column.align === "right" ? "text-right" : ""}`}
                    >
                      {column.hideTitle ? (
                        <span className="sr-only">{column.title}</span>
                      ) : column.sort ? (
                        <button
                          type="button"
                          onClick={() => sortBy(column.key)}
                          title={`Sort by ${column.title.toLowerCase()}`}
                          className="inline-flex items-center gap-1 rounded font-semibold hover:text-ink"
                        >
                          {column.title}
                          <Icon name={active ? (sort.down ? "down" : "up") : "sort"} className="h-4 w-4" />
                        </button>
                      ) : (
                        column.title
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody role="rowgroup" className="block md:table-row-group">
              {visible.map((row) => (
                <tr
                  key={rowKey(row)}
                  role="row"
                  className="block border-b border-line px-4 py-3 last:border-0 md:table-row md:px-0 md:py-0 md:hover:bg-sunken/60"
                >
                  {columns.map((column, index) => (
                    <td
                      key={column.key}
                      role="cell"
                      className={`block py-1 align-middle md:table-cell md:px-4 md:py-3 ${
                        column.align === "right" ? "md:text-right" : ""
                      }`}
                    >
                      {index > 0 && !column.hideTitle && (
                        <span aria-hidden="true" className="mb-0.5 block text-xs font-semibold text-muted md:hidden">
                          {column.title}
                        </span>
                      )}
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > pageSize && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p role="status">
            Showing {first + 1}–{first + visible.length} of {shown.length}
          </p>
          <div role="group" aria-label="Pages" className="flex items-center gap-3">
            <button
              type="button"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              className={ghostButtonClass}
            >
              Previous
            </button>
            <span>
              Page {current + 1} of {pages}
            </span>
            <button
              type="button"
              disabled={current === pages - 1}
              onClick={() => setPage(current + 1)}
              className={ghostButtonClass}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
