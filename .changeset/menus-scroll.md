---
"@pli.dev/react": patch
---

Menus scroll when they are taller than the window. Before, a long menu such as Insert (or a long list inside a submenu, like the template Field list) ran off the top or bottom of the screen with no way to reach the items past the edge. The menu bar menus, toolbar dropdowns and submenus now stop at the edge of the window and scroll. Submenus are placed against the window, so a menu that scrolls no longer cuts them off. This is shared by every editor's menus.
