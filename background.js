// Permissions requises: "downloads", "storage"
chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  if (req.action === 'downloadFromUrl') {
    chrome.downloads.download(
      {
        url: req.url,
        filename: req.filename || `chatgpt-${Date.now()}.aac`,
        saveAs: true,
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true, downloadId });
        }
      }
    );
    return true;
  }
});
