(() => {
  const themeKey = "sweet-shop-pos:theme";
  const toggle = document.querySelector("[data-ledger-theme]");
  const icon = toggle.querySelector("use");
  const root = document.documentElement;

  function setTheme(theme) {
    const dark = theme === "dark";
    root.dataset.theme = dark ? "dark" : "light";
    toggle.setAttribute("aria-pressed", String(dark));
    toggle.title = dark ? "Switch to light mode" : "Switch to dark mode";
    icon.setAttribute("href", `ledger-icons.svg#${dark ? "sun" : "moon"}`);
  }

  setTheme(window.localStorage.getItem(themeKey));
  toggle.addEventListener("click", () => {
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    window.localStorage.setItem(themeKey, theme);
    setTheme(theme);
  });
  window.addEventListener("storage", (event) => {
    if (event.key === themeKey) setTheme(event.newValue);
  });
})();
