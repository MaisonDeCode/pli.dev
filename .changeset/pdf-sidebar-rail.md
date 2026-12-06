---
"@pli.dev/pdf-react": minor
---

The PDF sidebar's tabs are now icons in a strip down its left edge, with the open tab beside it, instead of a row across the top that scrolled sideways. Up and Down move along the strip (Left and Right still do). Version history now uses the sidebar's full width; it was squeezed into 40% of it.

If you style or measure the sidebar: `--pli-pdf-sidebar-w` is now the width of the open tab, and the sidebar is that plus `--pli-pdf-rail-w` (44px). `sidebarMax` leaves room for the strip, and the tab names are no longer shown beside the icons (they are tooltips and accessible names).
