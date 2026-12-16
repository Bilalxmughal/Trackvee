# Shared UI Patterns

## Design tokens

- Primary: `#dc2626`; hover surface: `#fff5f5`.
- Border: `#e5e7eb`; surface: `#fafafa`; body: `#111`.
- Secondary: `#6b7280`; muted: `#9ca3af`.
- Moving/success: `#16a34a`; idle/warning: `#f59e0b`; parked/offline: `#6b7280`/`#9ca3af`.
- Portal is light-only. Admin supports its established light/dark behavior.
- Status uses flat colored text or left border, not decorative pills.
- Product UI icons use Phosphor: `@phosphor-icons/react` in Admin/Portal and `phosphor-react-native` in Mobile. Use the Regular weight by default, keep each screen's established icon placement and size, and import Mobile icons directly from individual icon modules to avoid bundling the full catalog. Product UI never uses emoji.

## Full-screen modals

- Backdrop: fixed inset 0, z-index 9998, `rgba(0,0,0,0.7)`.
- Container: white, radius 12, `width: min(1200px, 97vw)`, `height: min(800px, 96vh)`, flex column, overflow hidden.
- Header: functional icon, 15px bold title, close button.
- Close via explicit close control; do not add outside-click closing unless the existing flow uses it.

## Settings navigation

- Keep the Settings side menu mounted while switching its sections. Use local selected-section state to replace only the right content pane; do not navigate between section URLs on menu clicks, which remounts the page and visibly shifts the layout.
- Deep links may initialize the selected section, but normal menu selection stays within the Settings page.

## Vehicle selection

Use existing `VehicleMultiSelect`/`VehicleGroupSelect`. Required behavior: search, groups, individual selection, group toggle, Select All/Deselect All, partial-state dash, defensive `?? []` guards.

Vehicle lists show plate first and Make/Model second. Display fallback is `[make, model].filter(Boolean).join(' ') || name`.

## Checkbox styling

Custom 15x15 checkbox, 3px radius, red checked state and white SVG checkmark. List rows remain transparent; hover uses the established light/dark surface. Do not highlight the entire checked row.

## Dates

Display date/time as `01-Jan-2026 10:00 AM` across tables, panels, exports where human-readable display is expected.

## Admin table pagination

- Use `TablePagination` below admin list tables: `Showing X–Y of Z`, a Rows selector (25/50/75/100), and Prev/page numbers/Next.
- Use `useTablePagination` for already-loaded filtered arrays. Reset to page 1 when filters change, and keep exports based on the full filtered set rather than the current page.
- For API-paginated tables, keep the server's total and limit/offset contract; use the same footer controls to request the selected page and page size.
- Show the footer after loading completes even when the result is empty (`Showing 0–0 of 0`).

## Admin data-table gutters

- Top-level admin data-list tables use the shared `tbl-wrap page-table` wrapper for 24px horizontal gutters, matching page cards and filter controls.
- Tables already contained in padded cards, detail panels, modals, or page sections retain their existing parent spacing; do not add a second gutter.

## Admin CSV import/export

- Use `ImportExportActions` for page-level import/export buttons and add page-specific primary actions as children.
- Use `ExportButton` when a page has a single export action; it renders through the same shared action component.
- Use `CsvImportModal` for CSV upload, sample download, and the standard submit/cancel actions. Put page-specific paste fields, previews, and results in its children, and preserve each page's existing parsing and validation flow.
- Do not hand-style import/export controls per page. Keep permission checks on the page and pass only allowed actions to the shared component.

## Source references

- Portal vehicle selector: `apps/portal/src/components/VehicleMultiSelect.tsx`.
- Admin group selector: `apps/admin/src/components/VehicleGroupSelect.tsx`.
- Shared admin modal: `apps/admin/src/components/Modal.tsx`.
- Shared admin import/export controls: `apps/admin/src/components/ImportExportActions.tsx`, `ExportButton.tsx`, and `CsvImportModal.tsx`.
