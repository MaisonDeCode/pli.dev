/** Whether an element is inside a field the browser lets people write in (`contenteditable`), such as the two text editors. */
export const isEditable = (el: HTMLElement): boolean => el.isContentEditable || !!el.closest('[contenteditable]:not([contenteditable="false"])');
