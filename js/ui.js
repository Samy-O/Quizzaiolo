// Small helpers to build the page.

/**
 * Creates an element. `on…` props are listeners, true/false props are boolean attributes, the rest are
 * attributes. Children that are null or false are skipped; strings are added as text, never as HTML.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (value === true) element.setAttribute(name, "");
    else if (value !== false && value != null) element.setAttribute(name, value);
  }
  element.append(...children.flat().filter((child) => child != null && child !== false));
  return element;
}

export const icon = (name, props = {}) => h("wa-icon", { name, ...props });

/** A button with only an icon. `label` is read out and shown as a tooltip. */
export const iconButton = (name, label, onclick, props = {}) =>
  h("wa-button", { appearance: "plain", size: "s", title: label, onclick, ...props }, icon(name, { label }));

/**
 * Opens a dialog with a form. `onsubmit` gets the submit event; returning false keeps the dialog open.
 * Returns a function that closes it.
 */
export function formDialog({ label, body, actions, onsubmit, onclose }) {
  const form = h(
    "form",
    {
      class: "wa-stack wa-gap-m",
      onsubmit: async (event) => {
        event.preventDefault();
        if ((await onsubmit(event)) !== false) close();
      },
    },
    body,
    h(
      "div",
      { class: "dialog-actions wa-cluster wa-gap-xs" },
      h("wa-button", { appearance: "plain", onclick: () => close() }, "Cancel"),
      actions,
    ),
  );
  const dialog = h("wa-dialog", { label }, form);
  dialog.addEventListener("wa-after-hide", (event) => {
    if (event.target !== dialog) return;
    dialog.remove();
    onclose?.();
  });
  const close = () => {
    dialog.open = false;
  };
  document.body.append(dialog);
  customElements.whenDefined("wa-dialog").then(() => {
    dialog.open = true;
  });
  return close;
}

export const confirmDialog = (label, message, action, onconfirm) =>
  formDialog({
    label,
    body: h("p", {}, message),
    actions: h("wa-button", { type: "submit", variant: "danger" }, action),
    onsubmit: onconfirm,
  });
