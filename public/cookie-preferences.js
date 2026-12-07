"use strict";

(() => {
  const key = "eko.cookie.preference.v1";
  const banner = document.querySelector("#cookie-banner");
  const preferences = document.querySelector("#cookie-preferences");
  const title = document.querySelector("#cookie-title");
  const main = document.querySelector("#main");
  let editing = false;

  function readPreference() {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function setBanner(open) {
    banner.hidden = !open;
    preferences.setAttribute("aria-expanded", String(open));
  }

  preferences.hidden = false;
  setBanner(!["all", "essential"].includes(readPreference()));

  // Reserve room for the banner so footer controls can scroll clear of it.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty(
      "--cookie-banner-height",
      `${banner.offsetHeight}px`,
    );
  }).observe(banner);

  preferences.addEventListener("click", () => {
    editing = true;
    setBanner(true);
    title.focus();
  });

  banner.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !editing) return;
    setBanner(false);
    preferences.focus();
    editing = false;
  });

  banner.querySelectorAll("[data-consent]").forEach((button) => {
    button.addEventListener("click", () => {
      try {
        localStorage.setItem(key, button.dataset.consent);
      } catch {
        // A blocked browser can still dismiss the banner for this page.
      }
      setBanner(false);
      (editing ? preferences : main).focus({ preventScroll: true });
      editing = false;
    });
  });
})();
