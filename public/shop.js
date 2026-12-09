"use strict";

(() => {
  const $ = (selector) => document.querySelector(selector);
  const form = $("#product-form");
  const panel = $("#order-panel");
  const content = $("#panel-content");
  const bag = new Map();
  const sizes = ["S", "M", "L", "XL"];
  const key = "eko.demo.orders.v1";
  const price = 2000;
  const money = (cents) => "$" + (cents / 100).toFixed(2);
  const validQuantity = (n) => Number.isInteger(n) && n >= 1 && n <= 99;
  const total = (items) =>
    items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  let saving = false;
  let lastTrigger;

  if (new URLSearchParams(location.search).get("view") === "product") {
    document.body.classList.add("product-first");
    $("#main").prepend($(".topbar"), $("#shirt"), $("#demo-bag"));
    $("#shirt .eyebrow").textContent = "EKO / The collection";
  }

  function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(label, handler, className = "text-action") {
    const el = element("button", label, className);
    el.type = "button";
    el.addEventListener("click", handler);
    return el;
  }
  function bagLines() {
    return Array.from(bag, ([size, quantity]) => ({
      size,
      quantity,
      unitPrice: price,
    }));
  }
  function lineList(items, editable = false) {
    const list = element("ul", undefined, "order-lines");
    for (const { size, quantity, unitPrice } of items) {
      const row = element("li", undefined, "order-line");
      const image = element("img");
      image.src = "assets/eko-shirt-editorial.webp";
      image.alt = "";
      const details = element("div");
      details.append(
        element("strong", "The white shirt"),
        element(
          "p",
          `Size ${size} · Qty ${quantity} · ${money(unitPrice * quantity)}`,
        ),
      );
      if (editable) {
        const controls = element("div", undefined, "line-actions");
        for (const [label, next, action] of [
          ["−", quantity - 1, "Decrease"],
          ["+", quantity + 1, "Increase"],
          ["Remove", 0, "Remove"],
        ]) {
          const control = button(
            label,
            () => {
              if (next) bag.set(size, next);
              else bag.delete(size);
              renderBag(
                next
                  ? `Size ${size} updated to ${next}.`
                  : `Removed size ${size}.`,
              );
              const preferred = Array.from(
                $("#bag-items").querySelectorAll("button"),
              ).find((b) => b.ariaLabel === control.ariaLabel && !b.disabled);
              (
                preferred ||
                $("#bag-items button:enabled") ||
                $("#quantity")
              ).focus();
            },
            "line-button",
          );
          control.ariaLabel = `${action} size ${size}`;
          control.disabled = (label === "−" && quantity === 1) || next > 99;
          controls.append(control);
        }
        details.append(controls);
      }
      row.append(image, details);
      list.append(row);
    }
    return list;
  }
  function renderBag(message) {
    const items = bagLines();
    $("#bag-items").replaceChildren(...lineList(items, true).children);
    $("#bag-count").textContent = items.reduce(
      (n, item) => n + item.quantity,
      0,
    );
    $("#bag-status").textContent = message;
    $("#total").textContent = money(total(items));
    $("#clear-bag").disabled = $("#review").disabled = !items.length;
  }
  const radios = form.querySelectorAll('[name="size"]');
  function sizeError(show) {
    $("#size-error").hidden = !show;
    radios.forEach((input) => {
      if (show) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "size-error");
      } else {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
      }
    });
  }
  form.addEventListener("change", () => {
    if (form.querySelector(":checked")) sizeError(false);
  });
  $("#quantity").addEventListener("input", () => {
    $("#quantity-error").hidden = true;
    $("#quantity").removeAttribute("aria-invalid");
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const size = form.querySelector(":checked")?.value;
    if (!sizes.includes(size)) {
      sizeError(true);
      radios[0].focus();
      return;
    }
    const qty = $("#quantity").valueAsNumber;
    const next = qty + (bag.get(size) || 0);
    if (!validQuantity(qty) || !validQuantity(next)) {
      $("#quantity-error").hidden = false;
      $("#quantity").setAttribute("aria-invalid", "true");
      $("#quantity").focus();
      return;
    }
    $("#quantity-error").hidden = true;
    $("#quantity").removeAttribute("aria-invalid");
    bag.set(size, next);
    renderBag(`Added ${qty} in size ${size} to your demo bag.`);
  });
  $("#clear-bag").addEventListener("click", () => {
    bag.clear();
    renderBag("Your demo bag is empty.");
    $("#quantity").focus();
  });
  function readOrders() {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const orders = JSON.parse(raw);
    if (
      !Array.isArray(orders) ||
      !orders.every(
        (o) =>
          o &&
          typeof o.reference === "string" &&
          Array.isArray(o.items) &&
          o.items.length &&
          o.items.every(
            (i) =>
              i &&
              sizes.includes(i.size) &&
              validQuantity(i.quantity) &&
              i.unitPrice === price,
          ) &&
          total(o.items) === o.total,
      )
    )
      throw new Error("Invalid receipts");
    return orders;
  }
  function withHistoryLock(action) {
    return navigator.locks
      ? navigator.locks.request(key, action)
      : Promise.resolve().then(action);
  }
  function show(title) {
    if (!panel.open) lastTrigger = document.activeElement;
    content.replaceChildren();
    $("#panel-error").textContent = "";
    $("#panel-title").textContent = title;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    $("#panel-title").focus();
  }
  function receipt(order) {
    const section = element("div");
    const fullReference = element("details");
    fullReference.append(
      element("summary", `Order reference ${order.reference.slice(0, 12)}`),
      element("p", order.reference, "receipt-ref"),
    );
    section.append(
      fullReference,
      lineList(order.items),
      element("strong", `Total · ${money(order.total)}`),
    );
    return section;
  }
  async function confirmOrder(event) {
    if (saving || !bag.size || !panel.open) return;
    saving = true;
    const confirm = event.currentTarget;
    confirm.disabled = true;
    try {
      const items = bagLines();
      const order = {
        reference: "EKO-" + crypto.randomUUID(),
        items,
        total: total(items),
      };
      await withHistoryLock(() =>
        localStorage.setItem(key, JSON.stringify([...readOrders(), order])),
      );
      bag.clear();
      renderBag("Your order was saved. Your demo bag is empty.");
      show("Order confirmed.");
      content.append(
        element(
          "p",
          "Strength isn't always seen. Sometimes, it's simply carried.",
        ),
        receipt(order),
        button("Demo order history", historyView),
      );
    } catch {
      $("#panel-error").textContent =
        "Couldn’t save this order. Your bag is ready to retry. Check browser storage or open history to reset damaged receipts.";
      confirm.disabled = false;
    } finally {
      saving = false;
    }
  }
  function historyView() {
    show("Demo order history");
    let orders;
    try {
      orders = readOrders();
      if (!orders.length)
        content.append(element("p", "No saved demo orders in this browser."));
      orders.reverse().forEach((o) => content.append(receipt(o)));
    } catch {
      $("#panel-error").textContent =
        "Couldn’t read saved receipts. Check browser storage or clear damaged history.";
    }
    if (!orders || orders.length)
      content.append(
        button("Clear order history", () => {
          show("Clear saved receipts?");
          content.append(
            element("p", "This removes all EKO demo orders from this browser."),
            button("Keep receipts", historyView),
            button(
              "Confirm clear",
              async () => {
                try {
                  await withHistoryLock(() => localStorage.removeItem(key));
                  historyView();
                } catch {
                  $("#panel-error").textContent =
                    "Couldn’t clear history. Check browser storage and try again.";
                }
              },
              "checkout-primary",
            ),
          );
        }),
      );
  }
  $("#review").addEventListener("click", () => {
    if (!bag.size) return;
    show("Review your order.");
    const items = bagLines();
    content.append(
      lineList(items),
      element(
        "p",
        "Demo sizing only. Garment measurements are unavailable for this concept shirt.",
      ),
      element("p", "Demo tax and shipping · $0.00"),
      element("p", `Total · ${money(total(items))}`),
      button("Confirm demo order", confirmOrder, "checkout-primary"),
      button("Edit bag", () => panel.close()),
    );
  });
  $("#close-panel").addEventListener("click", () => panel.close());
  panel.addEventListener("close", () =>
    (lastTrigger?.disabled ? $("[data-history]") : lastTrigger)?.focus(),
  );
  document
    .querySelectorAll("[data-history]")
    .forEach((el) => el.addEventListener("click", historyView));
})();
