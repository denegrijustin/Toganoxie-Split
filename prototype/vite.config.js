export default { build: { target: 'es2023', chunkSizeWarningLimit: 1500 }, worker: { format: 'es' }, optimizeDeps: { exclude: ['maplibre-gl'] } };
