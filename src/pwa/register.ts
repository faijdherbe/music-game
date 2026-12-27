/** Makes the app start without a connection. Everything keeps working where this is not possible. */
export const registerWorker = async (workers: ServiceWorkerContainer | undefined = navigator.serviceWorker): Promise<void> => {
  try {
    await workers?.register('./sw.js', {updateViaCache: 'none'})
  } catch (error) {
    console.warn('The app is not available offline.', error)
  }
}
