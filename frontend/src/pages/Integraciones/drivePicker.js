let loadingPicker;

function loadPicker() {
  if (window.google?.picker) return Promise.resolve(window.google.picker);
  if (loadingPicker) return loadingPicker;

  loadingPicker = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const failed = () => {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error('No se pudo abrir el selector de Google Drive.'));
    };
    const timer = window.setTimeout(failed, 15000);
    const loadModule = () => {
      if (!window.gapi?.load) return failed();
      window.gapi.load('picker', {
        callback: () => {
          window.clearTimeout(timer);
          if (window.google?.picker) resolve(window.google.picker);
          else failed();
        },
        onerror: failed,
      });
    };
    if (window.gapi?.load) loadModule();
    else {
      script.src = 'https://apis.google.com/js/api.js';
      script.async = true;
      script.onload = loadModule;
      script.onerror = failed;
      document.head.appendChild(script);
    }
  }).catch((error) => {
    loadingPicker = undefined;
    throw error;
  });
  return loadingPicker;
}

export async function buildFolderPicker({ accessToken, apiKey, projectNumber }, onSelection) {
  const picker = await loadPicker();
  const view = new picker.DocsView(picker.ViewId.FOLDERS)
    .setIncludeFolders(true).setSelectFolderEnabled(true).setMode(picker.DocsViewMode.LIST);
  return new picker.PickerBuilder()
    .setAppId(projectNumber)
    .setDeveloperKey(apiKey)
    .setOAuthToken(accessToken)
    .setOrigin(window.location.origin)
    .setLocale('es')
    .addView(view)
    .setCallback((data) => {
      if (data.action === picker.Action.PICKED) onSelection(data.docs?.[0]?.id);
      if (data.action === picker.Action.CANCEL) onSelection();
    })
    .build();
}
