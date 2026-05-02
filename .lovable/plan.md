## Goal
On the Home page's "Browse by Category" section, remove the inline `View more (N more)` pagination button. Repurpose the top-right `View all` button so that clicking it expands and shows **all** categories in place (instead of navigating to `/shops`).

## File to change
- `src/pages/Home.tsx`

## Changes

1. **Top-right "View all" button (lines ~674–679)**
   - Stop navigating to `/shops`.
   - Toggle a "show all categories" state. Label switches between `View all` (when collapsed) and `Show less` (when expanded).
   - Keep the same compact styling and chevron.

2. **Visible categories logic (lines ~266–270)**
   - When the toggle is on, render the full `sortedCategories` list.
   - When off, keep the current first-page behavior (`CATS_PER_PAGE`).
   - Drop the `catPage` paging state since "View more" is being removed; replace with a single `showAllCats` boolean.

3. **Inline "View more (N more)" button (lines ~718–727)**
   - Remove this block entirely.

4. **Reset behavior**
   - When user collapses (`Show less`), scroll the section back into view using the existing `categorySectionRef` so the user isn't stranded far down the page.

5. **Hide the "View all"/"Show less" toggle** when `sortedCategories.length <= CATS_PER_PAGE` (nothing to expand).

## Out of scope / preserved
- The "View All N Shops" CTA button below the section (lines ~732–743) is unrelated and stays as-is.
- `categorySectionRef` and the existing scroll-into-view usage at line 413 are preserved.
- Category card styling, counts, and navigation on individual category click are unchanged.
- No DB or schema changes; no SQL patch needed.

## QA checklist
- With few categories (≤ `CATS_PER_PAGE`): no toggle button visible, no inline "View more".
- With many categories: top-right shows `View all`; clicking expands full grid; label flips to `Show less`; clicking again collapses and scrolls back to section top.
- Inactive categories continue to be excluded (existing `sortedCategories` filter is untouched).
- Mobile viewport (997px and below): grid still renders 3 columns, button remains tappable.