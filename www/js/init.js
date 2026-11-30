(function () {
  'use strict';

  var savedTheme = 'light';
  try {
    savedTheme =
      localStorage.getItem('vms_theme') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  } catch (_) {}
  document.documentElement.setAttribute('data-theme', savedTheme === 'dark' ? 'dark' : 'light');

  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', cur);
    try {
      localStorage.setItem('vms_theme', cur);
    } catch (_) {}
  }

  new window.WMSApp(document.getElementById('app'), {
    showThemeToggle: true,
    onToggleTheme: toggleTheme,
    enableApiSync: false
  });
})();
