/** Back to the top of the page. Signed-in pages scroll inside AppShell's <main>, not the window. */
export function scrollPageTop() {
  document.getElementById("main-content")?.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
}
