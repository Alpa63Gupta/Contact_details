(() => {
  const key = "sweet-shop-pos:theme";
  const apply = (theme) => {
    document.documentElement.dataset.suiteTheme = theme === "dark" ? "dark" : "light";
  };
  apply(window.localStorage.getItem(key));
  window.addEventListener("storage", (event) => {
    if (event.key === key) apply(event.newValue);
  });
})();
