(function () {
  'use strict';

  var savedTheme = 'light';
  try {
    savedTheme =
      localStorage.getItem('vms_theme') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  } catch (_) {}

  function applyTheme(theme) {
    var mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    try {
      localStorage.setItem('vms_theme', mode);
    } catch (_) {}
    if (window.VMSAndroid && typeof window.VMSAndroid.setSystemBarTheme === 'function') {
      try {
        window.VMSAndroid.setSystemBarTheme(mode === 'dark');
      } catch (_) {}
    }
  }

  applyTheme(savedTheme);

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  }

  var appInstance = new window.WMSApp(document.getElementById('app'), {
    showThemeToggle: true,
    onToggleTheme: toggleTheme,
    enableApiSync: false
  });

  // Pont de réception du scanner natif Android CameraX + Google ML Kit
  window.__onNativeBarcodeScanned = function (code, format) {
    if (appInstance && typeof appInstance.onNativeScanResult === 'function') {
      appInstance.onNativeScanResult(code, format);
    }
  };
})();
