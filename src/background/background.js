const extensionApi = globalThis.browser || globalThis.chrome;

extensionApi?.runtime?.onInstalled.addListener(() => {
  console.log('Extension installed');
});

extensionApi?.runtime?.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Background received message:', message);
  return false;
});
